/**
 * GameFacade — unified application entry point.
 *
 * UI components interact with the game exclusively through this facade.
 * They never hold mutable references to GameContext, PlayerData, or services.
 *
 * The facade provides:
 *   1. snapshot() — immutable, point-in-time state for rendering
 *   2. commands — mutate game state (recruit, merge, changeWorkMode, etc.)
 *   3. onUiEvent() — subscribe to categorized UI event stream
 *   4. lifecycle — pause/resume/destroy coordination
 */

import { GameContext, type GameContextOptions } from '../core/game-context';
import { GameLoopService } from '../services/game-loop-service';
import { RewardService, type RewardState } from '../services/reward/reward-service';
import { PlatformLifecycle } from '../services/platform/platform-lifecycle';
import { type PlatformService, createPlatformService, type PlatformKind } from '../services/platform/platform-service';
import { type RewardProvider, MockRewardProvider } from '../services/reward-provider';
import { type GameEvents } from '../core/game-events';
import { PHASE2_REFRESH_EVENTS } from '../core/game-events';
import { GameSnapshot, createSnapshot, snapshotEqual } from './game-snapshot';
import { type UiEventCategory, type UiEvent, resolveCategory } from './ui-event-types';
import { type RewardType, type RewardResult } from '../services/reward-provider';
import type { WorkMode } from '../model/save-data';
import { DebugProtection, type DebugProtectionOptions } from '../services/debug-protection';
import { type RecruitmentResult } from '../services/recruitment-service';
import type { CareerEventConfig, TalentConfig, SectConfig, PromotionOption } from '../model/config-types';
import type { KpiView } from '../services/kpi-service';
import type { AchievementConfig, AchievementStatus } from '../services/achievement-service';
import type { DailyTaskProgress } from '../services/daily-task-service';
import type { TutorialStep } from '../services/tutorial-service';
import type { IdleSettlementResult } from '../services/idle-service';
import type { PromotionCheck } from '../services/promotion-service';
import type { CultivationClickResult } from '../services/cultivation-service';
import {
  NextGoalAdvisorService,
  type NextGoalAdviceResult,
} from '../services/next-goal-advisor-service';
import {
  BattleDiagnosisService,
  type BattleDiagnosisInput,
  type BattleDiagnosisResult,
} from '../services/battle-diagnosis-service';
import type { TaskStartResult, TaskClaimResult, TaskConfig } from '../services/task-service';
import type { IdleEfficiencyBreakdown } from '../services/idle-efficiency-service';
import type { LeaderboardMetric, LeaderboardMetricMeta, LeaderboardView } from '../services/leaderboard-service';
import type { RealmState, BreakthroughResult } from '../services/realm-service';
import type { TalentTreeState, TalentUnlockResult } from '../services/talent-tree-service';
import type { ShopBuyResult, ShopGoodView } from '../services/shop-service';
import type { FriendsView } from '../services/friends-service';
import type { AdPlacement, RewardedAdResult } from '../services/rewarded-ad-service';
import type { CraftResult } from '../services/craft-service';
import { RecruitmentService } from '../services/recruitment-service';
import { MergeService, type MergeResult } from '../services/merge-service';
import type { BoardPosition } from '../game/merge/merge-types';
import type { AutoPolicy } from '../model/save-data';
import type { WelcomeAction } from '../v3/auto-policy-service';
import { selectOfflineWelcomeLine } from '../v3/offline-welcome-content';
import { selectNextPresentation, type PresentationCandidate } from '../v2/v2-event-service';
import { allEquipmentDefs, AFFIX_MAP, SET_MAP, RARITY_CN, V57_SETS, type LootEquipmentDef } from '../v57/loot-service';
import { WEEK_CONTENT } from '../v57/week-service';
import { messengerEventById } from '../v5/messenger-content';
import { EVOLUTIONS } from '../v57/battle-merge';
import { projectCharacterAttributes } from '../v59/character-attributes';
import { createRuntimeDataSnapshot, recordTodayLife, type RuntimeDataSnapshot, type TodayLifeKind } from './runtime-data-snapshot';
import type { HomeSnapshot } from '../v59f/home-service';

export interface GameFacadeOptions extends GameContextOptions {
  readonly platformKind?: PlatformKind;
  readonly rewardProvider?: RewardProvider;
  readonly autoSaveIntervalSeconds?: number;
  readonly tickIntervalSeconds?: number;
  readonly debugProtection?: DebugProtectionOptions;
  /** Cooldown in milliseconds for work mode switching. Default 5000. Set 0 to disable. */
  readonly modeSwitchCooldownMs?: number;
}

export type UiEventListener = (event: UiEvent) => void;

export interface MoveResult {
  readonly success: boolean;
  readonly message?: string;
}

export class GameFacade {
  public readonly context: GameContext;
  public readonly gameLoop: GameLoopService;
  public readonly rewardService: RewardService;
  public readonly platform: PlatformService;
  public readonly lifecycle: PlatformLifecycle;
  public readonly debugProtection: DebugProtection;

  private readonly uiListeners = new Map<UiEventCategory, Set<UiEventListener>>();
  private lastSnapshot: GameSnapshot | null = null;
  private disposed = false;
  /** Timestamp (ms) when work mode was last changed. */
  private lastModeChangeTime = 0;
  /** Cooldown in milliseconds for work mode switching. */
  private readonly modeSwitchCooldownMs: number;
  private readonly recruitmentService: RecruitmentService;
  private readonly mergeService: MergeService | null;

  public constructor(options: GameFacadeOptions = {}) {
    this.platform = createPlatformService(options.platformKind ?? 'mock');
    // PC V1 does not render the board. Keep the real board domain available
    // when explicitly injected, while preserving the board-less default used
    // by the designed UI path.
    const contextOptions = { ...options, board: options.board !== undefined ? options.board : null };
    this.context = new GameContext(contextOptions);
    this.recruitmentService = new RecruitmentService(this.context);
    this.mergeService = this.context.board ? new MergeService(this.context) : null;
    this.gameLoop = new GameLoopService(this.context, {
      autoSaveIntervalSeconds: options.autoSaveIntervalSeconds,
      tickIntervalSeconds: options.tickIntervalSeconds,
    });
    this.rewardService = new RewardService(
      options.rewardProvider ?? new MockRewardProvider(),
      (category, source, detail) => this.emitUiEvent(category, source, detail),
    );
    this.lifecycle = new PlatformLifecycle(this.platform);
    this.debugProtection = new DebugProtection(options.debugProtection);
    this.modeSwitchCooldownMs = options.modeSwitchCooldownMs ?? 5000;

    // Bridge domain events to UI event stream
    this.bridgeDomainEvents();

    // Wire lifecycle to game loop
    this.lifecycle.onHide(() => {
      this.gameLoop.stop();
      // Hide-time save must not break Cocos event dispatch on storage failure (R3 F04)
      try {
        this.context.saveService.save(this.context.player);
      } catch (e) {
        console.error('[Lifecycle] save on hide failed:', e);
      }
    });
    this.lifecycle.onShow(() => {
      if (!this.disposed) {
        this.gameLoop.start();
      }
    });
    this.lifecycle.onSaveState(() => {
      try {
        this.context.saveService.save(this.context.player);
      } catch (e) {
        console.error('[Lifecycle] save-state failed:', e);
      }
    });
  }

  // ── Snapshot ──────────────────────────────────────────────────────────────

  /** Get an immutable snapshot of current game state. */
  public snapshot(): GameSnapshot {
    const p = this.context.player;
    const snap = createSnapshot({
      salary: p.salary,
      cultivationExp: p.cultivationExp,
      careerLevel: p.careerLevel,
      mind: p.mind,
      maxMind: p.maxMind,
      performance: p.performance,
      workMode: p.workMode,
      workSeconds: p.workSeconds,
      fishingSeconds: p.fishingSeconds,
      officeLevel: p.officeLevel,
      sectId: p.sectId,
      talentId: p.talentId,
      maxWorkerLevel: p.maxWorkerLevel,
      promotionFailCount: p.promotionFailCount,
      unlockedAchievementIds: Object.freeze([...p.unlockedAchievementIds]),
      claimedAchievementIds: Object.freeze([...p.claimedAchievementIds]),
      dailySignIn: p.dailySignIn ? Object.freeze({ ...p.dailySignIn }) : null,
      dailyTasks: Object.freeze([...p.dailyTasks.map(t => Object.freeze({ ...t }))]),
      dailyTaskDay: p.dailyTaskDay,
      tutorialStep: p.tutorialStep,
      tutorialCompleted: p.tutorialCompleted,
      lastSaveTime: p.lastSaveTime,
      workerCount: this.context.board ? this.context.board.occupiedCount : 0,
      mindStatus: p.mind <= 0 ? 'BREAKDOWN' : 'NORMAL',
      spiritStones: p.spiritStones,
      lastCultivateTime: p.lastCultivateTime,
      activeTasks: Object.freeze([...p.activeTasks.map(t => Object.freeze({ ...t }))]),
      salaryEfficiency: this.context.idleEfficiency.getSalaryEfficiency(),
      performanceEfficiency: this.context.idleEfficiency.getPerformanceEfficiency(),
      mindRecoveryEfficiency: this.context.idleEfficiency.getMindRecoveryEfficiency(),
      cultivationEfficiency: this.context.idleEfficiency.getCultivationEfficiency(),
      isWorkIncomeStopped: this.context.idleEfficiency.isWorkIncomeStopped(),
      isFishingMode: this.context.idleEfficiency.isFishingMode(),
    });
    this.lastSnapshot = snap;
    return snap;
  }

  /** Whether the state has changed since the last snapshot(). */
  public hasChanged(): boolean {
    const current = this.snapshot();
    return this.lastSnapshot ? !snapshotEqual(this.lastSnapshot, current) : true;
  }

  // ── Query API (UI projection) ────────────────────────────────────────────
  //
  // UI components MUST use these methods instead of accessing facade.context
  // directly. This keeps the UI layer decoupled from GameContext internals.
  // ──────────────────────────────────────────────────────────────────────────

  /** Current career level info. */
  public queryCareer() { return this.context.career.current(); }

  /** Career config at an absolute level (1-based) — used by the promotion stage preview. */
  public queryCareerAt(level: number) { return this.context.career.get(level); }

  // ── Gameplay V2 查询/命令桥（DOM Overlay 用） ──────────────────────────────

  /** 今日局势视图（GameDayService）。 */
  public queryDailySituation() { return this.context.gameDay.getSituation(); }
  /** 今日游戏日状态。 */
  public queryGameDay() { return this.context.gameDay.current(); }
  /** 距下班毫秒。 */
  public queryTimeUntilOffWork() { return this.context.clockV2.getTimeUntilOffWorkMs(); }
  /** Work Today 首页的只读时间/工时投影。 */
  public queryWorkToday() { return this.context.workToday.snapshot(); }
  /** Single immutable source for all player-visible home runtime facts. */
  public queryRuntimeData(): RuntimeDataSnapshot { return createRuntimeDataSnapshot(this.context); }
  /** Record a real, persisted daily life action; UI never synthesizes these counts. */
  public recordTodayLife(kind: TodayLifeKind): { ok: boolean; reason?: string } { return recordTodayLife(this.context, kind); }

  /** V5.9-A: creation/backfill state and resumable draft. */
  public queryCharacterCreation() { return this.context.characterCreation.query(); }
  public characterCreationSelectIndustry(id: string) { return this.context.characterCreation.selectIndustry(id); }
  public characterCreationSelectDirection(id: string) { return this.context.characterCreation.selectDirection(id); }
  public characterCreationSelectProfession(id: string) { return this.context.characterCreation.selectProfession(id); }
  public characterCreationSetIdentity(nickname: string, avatarId: string) { return this.context.characterCreation.setIdentity(nickname, avatarId); }
  public characterCreationSetBackground(id: string) { return this.context.characterCreation.setBackground(id); }
  public characterCreationSelectCandidate(id: string) { return this.context.characterCreation.selectCandidate(id); }
  public characterCreationReroll() { return this.context.characterCreation.reroll(); }
  public characterCreationAllocate(stat: import('../v59/character-rules').StatKey, delta: number) {
    return this.context.characterCreation.allocate(stat, delta);
  }
  public characterCreationResetAllocation() { return this.context.characterCreation.resetAllocation(); }
  public characterCreationAdvance() { return this.context.characterCreation.advance(); }
  public characterCreationBack() { return this.context.characterCreation.back(); }
  public characterCreationFinalize() { return this.context.characterCreation.finalize(); }
  public characterCreationCompleteBackfill() { return this.context.characterCreation.completeBackfill(); }
  public queryCharacterOnboarding() { return this.context.characterCreation.queryOnboarding(); }
  public characterCreationAdvanceOnboarding() { return this.context.characterCreation.advanceOnboarding(); }
  public characterCreationSkipOnboarding() { return this.context.characterCreation.skipOnboarding(); }
  public characterCreationStartGame() { return this.context.characterCreation.startOnboardingGame(); }
  /** Read-only formal character data for the character panel. */
  public queryCharacterProfile() {
    const player = this.context.player;
    const effective = projectCharacterAttributes(player);
    return {
      setupStatus: player.characterSetupStatus ?? 'CREATION_REQUIRED',
      name: player.characterName ?? '',
      avatarId: player.characterAvatarId ?? 'avatar-1',
      industry: player.characterIndustry,
      direction: player.characterDirection,
      professionId: player.profession,
      background: player.characterBackground,
      destinyId: player.destinyId,
      innate: player.innateAttributes ? { ...player.innateAttributes } : undefined,
      earned: player.earnedAttributeDelta ? { ...player.earnedAttributeDelta } : undefined,
      effective: effective ? { ...effective } : undefined,
      unspentPotential: player.unspentPotential ?? 0,
    };
  }

  // ── V5 飞剑传书（WorkplaceMessenger） ──

  /** 首页/顶栏未读徽标。 */
  public queryMessengerBadge() { return this.context.messenger.badge(); }
  /** 消息中心会话列表。 */
  public queryConversations() { return this.context.messenger.conversationsView(); }
  /** 某会话消息列表（含待回复选项）。 */
  public queryMessages(conversationId: string) { return this.context.messenger.messagesView(conversationId); }
  /** 打开会话（标记已读）。 */
  public markConversationRead(conversationId: string) { this.context.messenger.markConversationRead(conversationId); }
  /** 回复消息（效果落地走 StoryDirector.applyEffects）。 */
  public replyToMessage(messageId: string, replyId: string) {
    const result = this.context.messenger.reply(messageId, replyId);
    if (result.ok && result.effects) {
      this.context.storyDirector.applyEffects(result.effects, this.context.clockV2.now());
      this.context.saveService.save(this.context.player);
    }
    return result;
  }
  /** typing 状态（「正在输入……」）。 */
  public queryTyping() { return this.context.messenger.typing(); }
  /** 今日计划 vs 实际（§26/§27）。 */
  public queryDailyPlanReality() { return this.context.storyDirector.planReality(); }
  /** 待回复的消息数（有决策权的消息）。 */
  public queryPendingReplyCount() { return this.context.messenger.pendingReplies().length; }
  // ── V5.5 职业系统 ──
  /** 职业选择视图（新档「选择你的牛马道途」，§12）。 */
  public queryProfessions() { return this.context.profession.views(); }
  /** 当前职业 ID（旧档默认 JAVA_BACKEND）。 */
  public queryProfession() { return this.context.profession.currentId(); }
  public queryProfessionDef() { return this.context.profession.def(); }
  public isProfessionSelected() { return this.context.profession.isSelected(); }
  public chooseProfession(id: string) { const r = this.context.profession.choose(id); if (r.success) this.save(); return r; }
  public rechooseProfessionOnce(id: string) { const r = this.context.profession.rechooseOnce(id); if (r.success) this.save(); return r; }
  public queryProfessionLevel() { return { level: this.context.profession.level(), exp: this.context.profession.exp(), toNext: this.context.profession.expToNext() }; }
  // ── V5.6 Workday Director ──
  public queryTodayCapacity() { return this.context.dailyPlanner.capacity(); }
  public queryPlanVsReality() { return this.context.dailyPlanner.planVsReality(); }
  public queryGoals() { return this.context.goalDirector.goals(); }
  public queryNowGoal() { return this.context.goalDirector.nowGoal(); }
  public queryTaskRuntime(taskId: string) {
    const task = this.context.player.activeTasks.find((t) => t.taskId === taskId);
    if (!task) return null;
    return {
      stage: task.runtimeStage ?? 'ACTIVE',
      progress: this.context.taskRuntimeDirector.progress(task, this.context.clockV2.now()),
      remainingMinutes: Math.round(this.context.taskRuntimeDirector.remainingSeconds(task, this.context.clockV2.now()) / 60),
      blockedReason: task.blockedReason,
      interruptionCount: task.interruptionCount ?? 0,
      foreground: task.foreground !== false,
    };
  }
  public pauseTask(taskId: string) { this.context.taskRuntimeDirector.pauseTask(taskId, '玩家手动暂停'); this.save(); }
  public resumeTask(taskId: string) { this.context.taskRuntimeDirector.resumeTask(taskId); this.save(); }
  public switchTask(taskId: string) { const r = this.context.taskRuntimeDirector.switchTask(taskId); this.save(); return r; }
  public resolveTaskRuntimeEvent(messageId: string, replyId: string) {
    const message = this.context.player.messages.find((m) => m.id === messageId);
    if (message?.replyEventId && this.context.taskRuntimeDirector.hasPendingEventForEvent(message.replyEventId)) {
      return this.context.taskRuntimeDirector.resolveByMessageReplyEvent(message.replyEventId, replyId);
    }
    return this.replyToMessage(messageId, replyId);
  }
  public queryPendingProjectDecisions() {
    const project = this.context.projectService.current();
    if (!project) return [];
    const victory = this.context.battle.finished()?.status === 'VICTORY';
    return this.context.projectService.decisions(victory).map((d) => ({ id: d.id, label: d.label, note: d.note }));
  }
  public resolveProjectDecision(decisionId: string) { return this.context.projectService.resolveDecision(decisionId); }
  public queryProject() { return this.context.projectService.current(); }
  public queryFatigue() { return this.context.player.fatigue ?? 0; }

  // ── V5.7 Depth & Retention API ──

  /** 疲劳视图（分档/效率乘数/强制休息）。 */
  public queryFatigueView() { return this.context.fatigue.view(); }
  /** 调休/休息：恢复疲劳并解除强制休息。 */
  public takeRest(hours: number) {
    this.context.fatigue.takeRest(hours);
    this.save();
    return this.queryFatigueView();
  }
  /** 职业深度视图（等级/称号/Build/技能/共鸣/perk）。 */
  public queryProfessionDepth() { return this.context.professionContent.depthView(); }
  /** 道法共鸣列表（职业页/战斗页共用）。 */
  public querySynergies() { return this.context.battle.synergyViews(); }
  /** 已选技能进化（baseSkillId → evolution option id）。 */
  public querySkillEvolutions() { return { ...(this.context.player.skillEvolutions ?? {}) }; }
  /** 进化选项定义（战斗三选一 UI 显示进化候选名/描述用）。 */
  public queryEvolutionOption(optionId: string) {
    for (const evo of EVOLUTIONS) {
      const hit = evo.options.find((o) => o.id === optionId);
      if (hit) return { id: hit.id, name: hit.name, desc: hit.desc, baseSkillId: evo.baseSkillId };
    }
    return null;
  }
  /** 装备库（含词缀/套装/品质中文名）。 */
  public queryEquipmentLibrary(filter?: { profession?: string; set?: string; rarity?: string }) {
    const owned = new Set(this.context.player.ownedEquipment ?? []);
    return allEquipmentDefs()
      .filter((d) => !filter?.rarity || d.rarity === filter.rarity)
      .map((d) => {
        const def = d as LootEquipmentDef;
        const set = def.set ? SET_MAP.get(def.set) : undefined;
        return {
          id: d.id, name: d.name, rarity: d.rarity, slot: d.slot, description: d.description,
          owned: owned.has(d.id), profession: def.profession, tag: def.tag, bossDrop: def.bossDrop,
          setName: set?.name, affixes: (def.affixes ?? []).map((a) => AFFIX_MAP.get(a)?.name ?? a),
          rarityCn: RARITY_CN[d.rarity] ?? d.rarity,
        };
      });
  }
  /** 装备对比视图（绿升红降 + 流派推荐）。 */
  public queryEquipmentCompare(newId: string) { return this.context.loot.compareView(newId); }
  /** 分解装备（返还灵石）。 */
  public dismantleLoot(equipmentId: string) {
    const result = this.context.loot.dismantle(equipmentId);
    if (result.success) this.save();
    return result;
  }
  /** 套装视图（激活档位）。 */
  public querySets() {
    const counts = this.context.loot.activeSetCounts();
    return V57_SETS.map((s) => ({
      id: s.id, name: s.name, profession: s.profession,
      members: s.members.map((m) => ({ id: m, owned: (this.context.player.ownedEquipment ?? []).includes(m) })),
      activeCount: counts.get(s.id) ?? 0,
      bonuses: s.bonuses.map((b) => ({ count: b.count, desc: b.desc, active: (counts.get(s.id) ?? 0) >= b.count })),
    }));
  }
  /** NPC 卡（关系阶段 + 最近记忆，不显示内部数值 §118）。 */
  public queryNpcCard(npcId: string) { return this.context.npcMemory.card(npcId as never); }
  /** 今日情境（V5.7 DailySituation）。 */
  public queryTodaySituation() { return this.context.week.situationView(); }
  /** 公司宗门。 */
  public queryCompanyProfile() { return this.context.week.companyProfile(); }
  /** 周目标。 */
  public queryWeeklyGoals() { return this.context.week.goals(); }
  public claimWeeklyReward() {
    const result = this.context.week.claimWeeklyReward();
    if (result.success) this.save();
    return result;
  }
  /** 周结算视图（牛马周报）。 */
  public queryWeeklySettlement() { return this.context.week.weeklySettlement(); }
  /** 明日钩子（§97）。 */
  public queryTomorrowHook() { return this.context.week.tomorrowHook(); }
  /** 项目历史。 */
  public queryProjectHistory() { return this.context.projectHistory.history(); }
  /** 战绩（Career Record）。 */
  public queryCareerRecords() { return this.context.projectHistory.careerRecords(); }
  /** 复盘重刷历史 Boss（不改变历史结局，掉落走当前掉率 §110）。 */
  public replayBoss(historyId: string, buildId: string) {
    const record = this.context.projectHistory.history().find((h) => h.id === historyId);
    if (!record || record.bossIds.length === 0) throw new Error('该项目没有可复盘的 Boss');
    const bossId = record.bossIds[0];
    const run = this.startBattleRun('PROJECT', buildId, null, null, { replayBossId: bossId, replayOf: record.name });
    this.save();
    return run;
  }
  /** Boss 保底进度。 */
  public queryBossPity() { return { ...(this.context.player.bossPity ?? {}) }; }
  /** 图鉴页签（怪物/Boss/装备/事件/成就，未发现 ???）。 */
  public queryCodex(tab: 'MONSTER' | 'BOSS' | 'EQUIPMENT' | 'EVENT' | 'ACHIEVEMENT') { return this.context.codex.view(tab); }
  /** 已触发的隐藏事件。 */
  public querySecretEvents() { return this.context.week.discoveredSecrets(); }
  /** 周剧情主题。 */
  public queryWeekTheme() {
    const day = this.context.gameDay.dayIndex();
    const dow = ((day - 1) % 7) + 1;
    const theme = (WEEK_CONTENT.firstWeekStory as Record<string, { theme: string }>)[String(dow)]?.theme;
    return { dayIndex: day, dayOfWeek: dow, theme: day <= 7 ? (theme ?? '') : `第 ${Math.floor((day - 1) / 7) + 1} 周` };
  }

  // ── V5.8 爽感打磨 × 晋升玩法进化 × 公司宗门 × Meta ──

  /** Burnout 视图。 */
  public queryBurnout() { return this.context.burnout.view(); }
  /** 请半天假（Burnout 事件选项 A）。 */
  public takeHalfDayOff() {
    const result = this.context.burnout.takeHalfDayOff();
    this.save();
    return result;
  }
  /** 当前公司 runtime 属性。 */
  public queryCompany() { return this.context.company.profile(); }
  public queryCompanies() { return this.context.company.profiles(); }
  /** 待处理 Offer。 */
  public queryOffer() { return this.context.offer.pending(); }
  public decideOffer(decision: 'ACCEPTED' | 'DECLINED' | 'NEGOTIATED' | 'LATER') {
    const result = this.context.offer.decide(decision);
    if (result.ok) this.save();
    return result;
  }
  public queryOfferHistory() { return this.context.offer.history(); }
  /** 团队（L7+）。 */
  public queryTeam() { return this.context.team.views(); }
  public isManager() { return this.context.team.isManager(); }
  public assignTeamTask(memberName: string) {
    const result = this.context.team.assignTask(memberName);
    if (result.ok) this.save();
    return result;
  }
  public mentorMember(memberName: string) {
    const result = this.context.team.mentor(memberName);
    if (result.ok) this.save();
    return result;
  }
  public recordManagerChoice(kind: 'EXPLOIT' | 'PROTECT', label: string) {
    this.context.team.recordManagerChoice(kind, label);
    this.save();
  }
  /** 元成长。 */
  public queryCareerJourney() { return this.context.meta.journey(); }
  public queryBuildPresets() { return this.context.meta.buildPresets(); }
  public saveBuildPreset(slot: 0 | 1 | 2, name: string) {
    const result = this.context.meta.saveBuildPreset(slot, name);
    if (result.ok) this.save();
    return result;
  }
  public applyBuildPreset(slot: 0 | 1 | 2) {
    const result = this.context.meta.applyBuildPreset(slot);
    if (result.ok) this.save();
    return result;
  }
  public queryMonthlyReport() { return this.context.meta.latestMonthlyReport(); }
  public queryMilestones() { return this.context.meta.milestoneList(); }
  /** 战斗结算统计（§14.5）。 */
  public queryBattleSummary() {
    const run = this.context.battle.finished();
    if (!run) return null;
    // P1c 战斗可解释化：解释本局伤害/生存差异的真实来源。
    const profDef = this.context.profession?.def();
    const build = this.context.battle.buildOptions().find((b) => b.id === run.buildId) ?? null;
    // 词条明细：已装备装备上每个流派词条 → 命中的 run 技能数（真实联动可观测）
    const tagAffixSummary: { name: string; hitSkills: number }[] = [];
    try {
      const equippedIds = Object.values(this.context.player.equippedEquipment ?? {}).filter((v): v is string => !!v);
      const seen = new Set<string>();
      for (const eqId of equippedIds) {
        const def = allEquipmentDefs().find((d) => d.id === eqId) as LootEquipmentDef | undefined;
        for (const affixId of def?.affixes ?? []) {
          const affix = AFFIX_MAP.get(affixId);
          const tagMul = affix?.effects.skillTagMul;
          if (!affix || !tagMul || seen.has(affix.id)) continue;
          seen.add(affix.id);
          tagAffixSummary.push({ name: affix.name, hitSkills: this.context.loot.skillCountWithTag(tagMul[0]) });
        }
      }
    } catch { /* 摘要增强失败不阻塞结算 */ }
    return {
      runId: run.runId,
      status: run.status,
      waves: `${run.wave}/${run.waveTotal}`,
      kills: run.kills,
      level: run.level,
      bossDrops: run.bossDrops ?? [],
      synergies: run.synergies ?? [],
      evolvedSkills: run.evolvedSkills ?? [],
      loot: run.loot,
      // ── V5.8 P1c：可解释性 ──
      buildName: build?.name ?? run.buildId,
      professionName: profDef?.title ?? null,
      affixSummary: tagAffixSummary,
    };
  }
  /** 待进入的事故副本（消息链生成的线上禁地，§31）。 */
  public queryPendingIncidentDungeon(): { readonly incidentType: string } | null {
    const pending = (this.context.player as unknown as { pendingIncidentDungeon?: string }).pendingIncidentDungeon;
    return pending ? { incidentType: pending } : null;
  }
  /** 进入事故副本：用现有战斗系统开一局 INCIDENT run，清除待办入口。 */
  public startIncidentDungeon(incidentType: string) {
    const builds = this.queryBattleBuildOptions();
    const map: Record<string, string> = {
      OOM_BOSS: 'build_redis', SLOW_SQL_BOSS: 'build_db', CACHE_STAMPEDE_BOSS: 'build_redis',
      GATEWAY_502_BOSS: 'build_java', DEADLOCK_BOSS: 'build_db', PROD_DOWN_BOSS: 'build_java',
      S1_WEEKEND_BOSS: 'build_fish', RELEASE_NIGHT_BOSS: 'build_java',
    };
    const buildId = map[incidentType] ?? builds[0]?.id;
    if (!buildId) throw new Error('没有可用的 Build');
    const run = this.startBattleRun('INCIDENT', buildId);
    delete (this.context.player as unknown as { pendingIncidentDungeon?: string }).pendingIncidentDungeon;
    this.save();
    return run;
  }
  /** 当前显式加班会话（副本），供 UI 显示而非直接改状态。 */
  public queryOvertime() { return this.context.overtime.current(); }
  /** 今日加班决策状态；会话结束后仍保留 COMPLETED，防止 UI 重复发起询问。 */
  public queryOvertimeStatus() {
    const day = this.context.gameDay.current();
    return {
      source: day?.overtimeSource ?? null,
      status: day?.overtimeStatus ?? 'NONE',
      free: day?.overtimeFree ?? false,
    };
  }
  public offerOvertime(source: 'VOLUNTARY' | 'REQUESTED' | 'FORCED' | 'EMERGENCY' | 'WEEKEND' | 'COMPENSATED', free: boolean, seconds: number) {
    return this.context.overtime.offer(source, free, seconds);
  }
  public acceptOvertime(mode: WorkMode) { return this.context.overtime.accept(mode); }
  public startVoluntaryOvertime(seconds: number, paid: boolean) { return this.context.overtime.startVoluntary(seconds, paid); }
  public finishOvertime() { this.context.overtime.finish(); }
  /** Decline a pending overtime request without recording work, fatigue, or rewards. */
  public declineOvertime(): { success: boolean; reason?: string } {
    const session = this.context.overtime.current();
    if (!session || session.status !== 'OFFERED') return { success: false, reason: '没有可拒绝的加班' };
    this.context.overtime.finish();
    this.context.saveService.save(this.context.player);
    return { success: true };
  }
  /** 当前游戏时间信息。 */
  public queryGameClock() {
    const d = this.context.clockV2.getGameDate();
    return { ...d, isWeekend: this.context.clockV2.isWeekend(), isWorkingHours: this.context.clockV2.isWorkingHours() };
  }
  /** V5.9-F-Z：读一个持久化旗标（eventFlags；轻量引导等一次性 UI 状态）。 */
  public queryPlayerFlag(key: string): boolean {
    return this.context.player.eventFlags?.[key] === true;
  }
  /** V10 QA P2：读全部旗标（ui-battle-card 首战引导按 flags 对象读取；
   *  此前渲染器调用本方法但 facade 从未实现——引导永远无法关闭）。 */
  public queryPlayerFlags(): Record<string, boolean> {
    return { ...(this.context.player.eventFlags ?? {}) };
  }
  /** V5.9-F-Z：写一个持久化旗标并回写存档。 */
  public markPlayerFlag(key: string, value: boolean): void {
    this.context.player.eventFlags = { ...(this.context.player.eventFlags ?? {}), [key]: value };
    try { this.save(); } catch { /* flag write must not crash UI */ }
  }
  /** 心魔值与激活心魔。 */
  public queryInnerDemon() {
    return { value: this.context.player.innerDemon, active: [...this.context.player.activeDemons] };
  }
  /** V2 事件：当前事件/选项/选择。 */
  public queryV2CurrentEvent() { return this.context.v2Events.currentEvent(); }
  public queryV2CurrentChoices() { return this.context.v2Events.currentChoices(); }
  public resolveV2Event(choiceId: string | null) { return this.context.v2Events.choose(choiceId); }
  /** UI-only arbitration over projections supplied by their canonical owners. */
  public queryNextPresentation<T extends PresentationCandidate>(canonicalOwnerProjections: readonly T[]): T | null {
    return selectNextPresentation(canonicalOwnerProjections);
  }
  /** V2 物品系统。 */
  public queryMaterialCount(id: string) { return this.context.v2Items.materialCount(id); }
  /** V5.5 §26：材料/装备中文名（禁止内部 ID 直接展示）。 */
  public queryMaterialName(id: string): string | null {
    try { return this.context.v2Items.materialName(id); } catch { return null; }
  }
  /** V5.5 §20：主动释放战斗技能（挂现有 BattleService，CD 在 UI 层）。 */
  public castBattleSkill(skillId: string) {
    const run = this.queryBattle();
    if (!run) throw new Error('没有进行中的战斗');
    if (!run.skills.includes(skillId)) throw new Error('尚未领悟该技能');
    this.context.battle.castSkill(skillId);
    this.save();
  }

  // ── V5.9-O.2 回合制卡牌战斗命令（权威校验在引擎内；持久化在服务内） ──────

  /** 卡牌战斗完整视图（手牌/牌堆/能量/敌人意图/状态/奖励）。 */
  public queryBattleCard() { return this.context.battle.battleCardView(); }
  /** 内容表诊断（EXE 环境自检）。 */
  public queryContentStats() { return this.context.battle.contentStats(); }
  /** 卡牌数据库诊断。 */
  public queryDatabaseDebug() {
    return (this.context.battle as unknown as { cards: { databaseDebug(): unknown } }).cards.databaseDebug();
  }
  /** 打出一张手牌（targetUid 仅 ENEMY 目标需要；actionId 用于幂等去重）。 */
  public playBattleCard(cardUid: string, targetUid: string | null, actionId?: string) {
    return this.context.battle.playBattleCard(cardUid, targetUid ?? null, actionId);
  }
  /** 结束玩家回合（同步结算敌人回合；actionId 用于幂等去重）。 */
  public endBattleTurn(actionId?: string) {
    return this.context.battle.endBattleTurn(actionId);
  }
  /** 领取胜利卡牌奖励（null=放弃；幂等）。 */
  public claimBattleCardReward(cardId: string | null) {
    return this.context.battle.claimBattleCardReward(cardId);
  }
  /** V10.2 奖励替换（Transform）：重掷胜利奖励候选（每场一次，消耗灵石）。 */
  public transformBattleCardReward() {
    return this.context.battle.transformBattleCardReward();
  }
  /** 卡组视图（战斗外）。 */
  public queryCardDeck() { return this.context.battle.cardDeckView(); }
  /** 卡牌图鉴（全部定义）。 */
  public queryCardCatalog() { return this.context.battle.cardCatalog(); }
  /** 升级卡牌（消耗灵石）。返回新等级。 */
  public upgradeBattleCard(defId: string) { return this.context.battle.upgradeCollectionCard(defId); }
  /** V10.1 卡组管理：净化视图（可移除张数/下一次费用）。 */
  public queryCardRemovalView() { return this.context.battle.cardRemovalView(); }
  /** V10.1 卡组管理：净化（移除）一张卡牌（消耗灵石）。 */
  public removeBattleCard(defId: string) { return this.context.battle.removeCollectionCard(defId); }
  /** V10.2 卡组预设视图（槽位/排除集/激活状态）。 */
  public queryCardDeckPresets() { return this.context.battle.cardDeckPresetsView(); }
  /** V10.2 保存卡组预设到槽位（覆盖该槽位）。 */
  public saveCardDeckPreset(slot: string, excludedIds: string[]) { return this.context.battle.saveCardDeckPreset(slot, excludedIds); }
  /** V10.2 启用/停用卡组预设（null=停用）。 */
  public activateCardDeckPreset(slot: string | null) { return this.context.battle.activateCardDeckPreset(slot); }
  public queryAllMaterials() { return ({ ...this.context.player.materials }); }
  public queryOwnedTechniques() { return [...this.context.player.ownedTechniques]; }

  /** V10.2 功法目录（名称/流派/稀有度/成长），功法页渲染单源。 */
  public queryTechniqueCatalog() { return this.context.v2Items.techniqueCatalog(); }

  /** V10.2 当前流派共鸣（全部已装备功法同流派时非空），功法页横幅展示。 */
  public queryRouteResonance() { return this.context.v2Items.routeResonance(); }
  public queryTechniqueLevels() { return ({ ...this.context.player.techniqueLevels }); }
  public queryEquippedTechniques() { return [...this.context.player.equippedTechniques]; }
  public queryOwnedEquipment() { return [...this.context.player.ownedEquipment]; }
  public queryEquippedEquipment() {
    // P1b 合法性自愈：读取时清理"已装备但未持有/未知"的槽位（损坏存档不静默变空对象——
    // 清理是显式行为并广播事件），随后回写存档。
    try {
      const cleared = this.context.v2Items.sanitizeEquipped();
      if (cleared.length > 0) {
        console.warn('[Facade] equipped slots cleared (not owned):', cleared.join(','));
        this.context.saveService.save(this.context.player);
      }
    } catch { /* 自愈失败不影响读取 */ }
    return ({ ...this.context.player.equippedEquipment });
  }
  public v2Craft(recipeId: string) { return this.context.v2Items.craft(recipeId); }
  public v2UseConsumable(id: string) { return this.context.v2Items.useConsumable(id); }
  public v2EquipTechnique(slot: 0 | 1 | 2, id: string | null) { return this.context.v2Items.equipTechnique(slot, id); }
  public v2UpgradeTechnique(id: string) { return this.context.v2Items.upgradeTechnique(id); }
  public v2EquipItem(slot: 'DESK' | 'BADGE' | 'ACCESSORY', id: string | null) { return this.context.v2Items.equipItem(slot, id); }
  public v2TodayShop() { return this.context.v2Items.todayShop(); }
  public v2Buy(itemId: string, price: number) { return this.context.v2Items.buy(itemId, price); }
  /** V2 NPC 关系。 */
  public queryNpcViews() { return this.context.npc.views(); }

  /**
   * V10.1 NPC 关系增益总览（§47 六项数值效果，人际页可视化）。
   * 让「好感度到底有什么用」对玩家可见——NPC 对职场绩效的影响必须有实际呈现。
   */
  public queryNpcBuffs() {
    const npc = this.context.npc;
    return [
      { npcId: 'BOSS' as const, label: '晋升答辩成功率', value: npc.promotionChanceBonus(), unit: '%', kind: 'bonus' as const },
      { npcId: 'HR' as const, label: '晋升窗口洞察', value: npc.hrPromotionInsight(), unit: '%', kind: 'bonus' as const },
      { npcId: 'TESTER' as const, label: 'Bug 事件权重', value: npc.bugEventWeightMul(), unit: '×', kind: 'mult' as const },
      { npcId: 'VETERAN' as const, label: '负面事件伤害', value: npc.negativeEventMul(), unit: '×', kind: 'mult' as const },
      { npcId: 'JUNIOR' as const, label: '材料情报掉落', value: npc.materialMul(), unit: '×', kind: 'mult' as const },
      { npcId: 'PRODUCT' as const, label: '需求事件道心损耗', value: npc.productMindLossMul(), unit: '×', kind: 'mult' as const },
    ];
  }
  /** V2 晋升答辩。 */
  public queryPromotionCheckV2() { return this.context.promotionV2.check(); }
  public startPromotionDefense() { return this.context.promotionV2.startDefense(); }
  public submitPromotionDefense(answers: string[]) { return this.context.promotionV2.submitDefense(answers); }
  /** V2 日结算。 */
  public queryCanSettleDay() { return this.context.daySettlement.canSettle(); }
  public settleDay() { return this.context.daySettlement.settle(); }
  /** V10.2 日报历史（含 aiSummary，日报页回看）。 */
  public queryDailyHistory() { return [...this.context.player.dailyHistory]; }
  /** 周末活动。 */
  public queryWeekendOptions() { return this.context.weekend.options(); }
  public queryWeekendChosen() { return this.context.weekend.hasChosen(); }
  public chooseWeekend(id: 'SECLUDED_CULTIVATE' | 'SLEEP_MADLY' | 'FRIENDS_GATHER' | 'VOLUNTARY_OVERTIME') { return this.context.weekend.choose(id); }
  /** DEV 时间控制（Release 由 UI 隐藏）。 */
  public devAdvanceTime(deltaMs: number) { this.context.clockV2.advanceDevTime(deltaMs); this.context.saveService.save(this.context.player); }
  public devJumpToHour(hour: number, minute?: number) { this.context.clockV2.jumpToHour(hour, minute ?? 0, true); this.context.saveService.save(this.context.player); }
  public devForceEvent(eventId: string) { return this.context.v2Events.forceTrigger(eventId); }
  /** DEV/演出辅助：按 id 直接投递信使事件（第一周剧情步 fw57_* 等注册池事件）。 */
  public devDeliverMessengerEvent(eventId: string) {
    const event = messengerEventById(eventId);
    if (!event) return { ok: false, reason: '事件不存在' };
    const ok = this.context.messenger.deliverEvent(event, this.context.clockV2.now(), `dev:${eventId}:${Date.now()}`);
    this.save();
    return { ok };
  }
  public devSetMind(v: number) { this.context.player.mind = Math.max(0, Math.min(this.context.player.maxMind, Math.floor(v))); this.context.saveService.save(this.context.player); }
  public devSetDemon(v: number) { this.context.innerDemon.add(v - this.context.player.innerDemon); this.context.saveService.save(this.context.player); }
  public devGrantMaterial(id: string, n: number) { this.context.v2Items.addMaterial(id, n); this.context.saveService.save(this.context.player); }

  // ── Gameplay V4 职场地狱桥（DOM Overlay 用） ──────────────────────────────

  /** 玩家持有的证据列表。 */
  public queryEvidence() { return this.context.evidence.all(); }
  /** 责任案件（OPEN/DISPUTED 在前，最近结案在后）。 */
  public queryResponsibilityCases() {
    const open = this.context.responsibility.openCases();
    const closed = this.context.responsibility.all().filter((c) => c.status !== 'OPEN' && c.status !== 'DISPUTED').slice(-6);
    return [...open, ...closed];
  }
  public acceptBlameCase(caseId: string) { return this.context.responsibility.acceptBlame(caseId); }
  public clearCaseWithEvidence(caseId: string) { return this.context.responsibility.clearWithEvidence(caseId); }
  /** 活跃事故 + 最近事故历史。 */
  public queryIncidentState() {
    const canonicalActive = this.context.incidents.active();
    const active = this.context.incidents.presentableActive();
    const hiddenActiveId = canonicalActive && !active ? canonicalActive.id : null;
    const recent = this.context.incidents.all().filter((incident) => incident.id !== hiddenActiveId).slice(-6);
    return { active, recent, risk: this.context.incidents.currentRisk() };
  }
  public mitigateIncident(incidentId: string, minutes: number) { return this.context.incidents.mitigate(incidentId, Math.max(0, Math.floor(minutes)) * 60); }
  public recoverIncident(incidentId: string, summary?: string) { return this.context.incidents.recover(incidentId, summary); }
  public completeIncidentPostmortem(incidentId: string, rootCause: string, summary?: string) { return this.context.incidents.completePostmortem(incidentId, rootCause, summary); }
  /** 领域技术债与还债。 */
  public queryTechDebt() {
    return { levels: this.context.techDebt.all(), average: this.context.techDebt.average() };
  }
  public repayTechDebt(domain: string, minutes: number) {
    const reduced = this.context.techDebt.repay(domain, minutes);
    this.context.saveService.save(this.context.player);
    return { domain, reduced };
  }
  /** 指派任务（首页待办/假 P0）。 */
  public queryAssignedTasks() {
    const open = this.context.assignedTasks.open();
    return { top: this.context.assignedTasks.topForHome(4), openCount: open.length, all: open };
  }
  public completeAssignedTask(taskId: string) {
    const result = this.context.assignedTasks.complete(taskId);
    // V5.9-F-Z：指派任务完成 → 工作目标 + 成长目标（有修为时）进度。
    if (result && (result.salary > 0 || result.cultivation > 0)) {
      try {
        this.context.home.noteTaskClaimed();
        if (result.cultivation > 0) this.context.home.noteGrowth();
      } catch { /* goal tracking must not block */ }
    }
    return result;
  }
  public refuseAssignedTask(taskId: string) { return this.context.assignedTasks.refuse(taskId); }
  /** Deterministic welcome-back payload; may apply the configured safe auto policy once. */
  public prepareWelcomeBack() { return this.context.autoPolicy.prepareWelcome(); }
  /** Unified PC welcome summary over the existing offline simulation and canonical decision session. */
  public prepareWelcomeBackSummary() {
    // Snapshot before welcome automation/session routing saves, then preserve that
    // checkpoint until the existing offline settlement transaction claims it.
    const offlineCheckpoint = this.context.player.lastSaveTime;
    const settlementId = `offline-${Math.max(0, offlineCheckpoint).toString(36)}`;
    const simulation = this.context.offline.previewSimulation(settlementId);
    const welcome = this.context.autoPolicy.prepareWelcome();
    const decisions = this.context.autoPolicy.prepareOfflineDecisionSession();
    if (this.context.player.lastSaveTime !== offlineCheckpoint) {
      this.context.player.lastSaveTime = offlineCheckpoint;
      this.context.saveService.saveAt(this.context.player, offlineCheckpoint);
    }
    return {
      settlementId: welcome.settlementId,
      welcomeLine: selectOfflineWelcomeLine(welcome.settlementId),
      simulation,
      autoCompletedTaskIds: [...welcome.autoCompletedTaskIds],
      decisions,
      autoBattleOffline: this.context.autoBattle.settleOffline(
        Math.max(0, Math.floor((Date.now() - offlineCheckpoint) / 1000)),
        settlementId,
      ),
    };
  }
  /** Creates or resumes the ID-only canonical pending-event decision session. */
  public prepareOfflineDecisions() { return this.context.autoPolicy.prepareOfflineDecisionSession(); }
  /** Read-only pending-decision projection used while modal priority is being arbitrated. */
  public queryOfflineDecisions() {
    const canonicalSession = this.context.player.offlineDecisionSession;
    if (!canonicalSession) return { session: null, current: null, items: [], overflowSummary: null };
    const session = {
      settlementId: canonicalSession.settlementId,
      pendingEventIds: [...canonicalSession.pendingEventIds],
      cursor: canonicalSession.cursor,
      resolvedEventIds: [...canonicalSession.resolvedEventIds],
      status: canonicalSession.status,
    };
    const byId = new Map(this.context.player.pendingEvents.map((event) => [event.uid, event]));
    const items = session.pendingEventIds
      .slice(session.cursor)
      .map((id) => byId.get(id))
      .filter((event): event is NonNullable<typeof event> => event !== undefined)
      .map((event) => ({ id: event.uid, eventId: event.eventId, occurredAt: event.occurredAt, priority: event.priority }));
    return { session, current: items[0] ?? null, items, overflowSummary: null };
  }
  /** Accepts exactly the current canonical decision and advances its durable cursor. */
  public performOfflineDecision(pendingEventId: string) { return this.context.autoPolicy.performOfflineDecision(pendingEventId); }
  public setAutoPolicy(policy: AutoPolicy) { return this.context.autoPolicy.setPolicy(policy); }
  public performWelcomeAction(itemId: string, action: WelcomeAction) { return this.context.autoPolicy.performWelcomeAction(itemId, action); }
  /** 牛马档案（终身统计）。 */
  public queryLifetimeStats() {
    const p = this.context.player;
    return {
      ...p.lifetimeStats,
      workSeconds: p.workSeconds,
      fishingSeconds: p.fishingSeconds,
      overtimeStats: { ...p.overtimeStats },
    };
  }

  // ── V4 项目战斗竖切 ──────────────────────────────────────────────────────

  /** 当前战斗（含日志/掉落/三选一）。 */
  public queryBattle() { return this.context.battle.current(); }
  public queryBattleBuildOptions() { return this.context.battle.buildOptions(); }
  /** 技能定义（名称/描述/进化），供三选一 UI 展示。 */
  public queryBattleSkillDefs() { return this.context.battle.skillDefs(); }
  public startBattleRun(source: 'PROJECT' | 'INCIDENT', buildId: string, linkedTaskId: string | null = null, linkedIncidentId: string | null = null, options: { replayBossId?: string; replayOf?: string } = {}) {
    const run = this.context.battle.start(source, buildId, linkedTaskId, linkedIncidentId, options);
    this.context.saveService.save(this.context.player);
    return run;
  }
  public chooseBattleSkill(skillId: string | null) {
    const run = this.context.battle.chooseSkill(skillId);
    this.context.saveService.save(this.context.player);
    return run;
  }
  public abandonBattleRun() { this.context.battle.abandon(); this.context.saveService.save(this.context.player); }
  /** 清除已结束战斗的结算（UI 弹窗关闭后）。 */
  public clearFinishedBattle() { this.context.battle.dismissFinished(); this.context.saveService.save(this.context.player); }
  /** 已结束未查看的战斗结算（UI 弹一次后由 UI 清除查看标记）。 */
  public queryFinishedBattle() { return this.context.battle.finished(); }

  /** Current sect info. */
  public querySect() { return this.context.sect.current(); }

  /** Talent config by ID. */
  public queryTalent(id: string | null) {
    return id ? this.context.configService.talent.talents.find(t => t.id === id) : undefined;
  }

  /** All available sects. */
  public querySects() { return this.context.configService.sect.sects; }

  /** Change/choose sect. First choice is free, subsequent changes have 24h cooldown. */
  public changeSect(sectId: string): { success: boolean; reason?: string } {
    const current = this.context.player.sectId;
    if (current === sectId) return { success: false, reason: '已经是该宗门' };

    // First choice — use choose()
    if (current === null || current === undefined) {
      try {
        this.context.sect.choose(sectId as import('../model/config-types').SectId);
        this.context.events.emit('sectChanged', { sectId });
        return { success: true };
      } catch (e: unknown) {
        return { success: false, reason: e instanceof Error ? e.message : '加入宗门失败' };
      }
    }

    // Subsequent switch — check cooldown (game-clock based: consistent with 16× play scale and DEV jumps)
    const lastSwitch = this.context.player.lastSectSwitchTime ?? 0;
    const cooldownMs = 24 * 60 * 60 * 1000; // 24 game hours
    const nowGame = this.context.clockV2.now();
    const remaining = cooldownMs - (nowGame - lastSwitch);
    if (remaining > 0) {
      return { success: false, reason: `宗门切换冷却中(${Math.ceil(remaining / 3600000)}小时)` };
    }

    // Switch sect
    this.context.player.sectId = sectId;
    this.context.player.lastSectSwitchTime = nowGame;
    this.context.saveService.save(this.context.player);
    this.context.events.emit('sectChanged', { sectId });
    return { success: true };
  }

  /** Board info: capacity, isFull, cells, etc. @deprecated No merge board in PC V1. */
  public queryBoard() {
    if (!this.context.board) return null;
    const board = this.context.board;
    return {
      rows: board.rows,
      columns: board.columns,
      capacity: board.capacity,
      isFull: board.isFull,
      occupiedCount: board.occupiedCount,
      maxWorkerLevel: board.maxWorkerLevel,
      cells: board.cells,
    };
  }

  /** KPI view for current career level. */
  public queryKpi(): KpiView { return this.context.kpi.getView(); }

  /** Promotion eligibility check. */
  public queryPromotionCheck(): PromotionCheck { return this.context.promotion.canPromote(); }

  /** Promotion probability. */
  public queryPromotionProbability(): number { return this.context.promotion.getProbability(); }

  /** Whether promotion needs retry. */
  public queryPromotionNeedsRetry(): boolean { return this.context.promotion.needsRetry(); }

  /** Promotion options from config. */
  public queryPromotionOptions(): readonly PromotionOption[] { return this.context.configService.promotion.options; }

  /** Office name for current level. */
  public queryOfficeName(): string { return this.context.office.getOfficeName(); }

  /** Current pending career event, if any. */
  public queryCurrentEvent(): CareerEventConfig | undefined { return this.context.careerEvents.current(); }

  /** Achievement configs. */
  public queryAchievementConfigs(): readonly AchievementConfig[] { return this.context.achievements.getConfigs(); }

  /** Achievement status by ID. */
  public queryAchievementStatus(id: string): AchievementStatus { return this.context.achievements.getStatus(id); }

  /** Daily task progress. */
  public queryDailyTaskProgress(): DailyTaskProgress[] { return this.context.dailyTasks.getProgress(); }

  /** Offline reward preview. */
  public queryOfflinePreview(settlementId: string): IdleSettlementResult { return this.context.offline.preview(settlementId); }

  /** Whether an offline settlement has been claimed. */
  public queryOfflineIsSettled(settlementId: string): boolean { return this.context.offline.isSettled(settlementId); }

  /** Tutorial current state. */
  public queryTutorial() {
    const tutorial = this.context.tutorial;
    return {
      currentStep: tutorial.currentStep(),
      isCompleted: tutorial.isCompleted(),
      steps: tutorial.getSteps(),
      stepIndex: tutorial.currentStepIndex(),
    };
  }

  // ── Cultivation API ──────────────────────────────────────────────────────

  /** Click cultivation: grants cultivation exp with cooldown and mind efficiency. */
  public cultivate(): CultivationClickResult {
    const result = this.context.cultivation.cultivate();
    // V5.9-F-Z：真实成长 → 今日目标进度（冷却命中返回 0 修为不计）。
    try { if (result.cultivationExp > 0) this.context.home.noteGrowth(); } catch { /* goal tracking must not block */ }
    return result;
  }

  /** Get remaining cooldown seconds for cultivation click. */
  public queryCultivationCooldown(): number {
    return this.context.cultivation.getCooldownRemaining();
  }

  /** Get mind efficiency multiplier (0.2 to 1.0). */
  public queryMindEfficiency(): number {
    return this.context.cultivation.getMindEfficiency();
  }

  // ── Task API ─────────────────────────────────────────────────────────────

  /** Get all available task configs. */
  public queryTaskConfigs(): readonly TaskConfig[] {
    return this.context.tasks.getConfigs();
  }

  /** Get task configs filtered by type. */
  public queryTaskConfigsByType(type: 'DAILY' | 'WORK' | 'CULTIVATION' | 'EVENT'): readonly TaskConfig[] {
    return this.context.tasks.getConfigsByType(type);
  }

  /** Get all active tasks. */
  public queryActiveTasks() {
    return this.context.tasks.getActiveTasks();
  }

  /** Get remaining seconds for a task. */
  public queryTaskRemaining(taskId: string): number {
    return this.context.tasks.getRemainingSeconds(taskId);
  }

  /** Start a task by config ID. */
  public startTask(configId: string): TaskStartResult {
    return this.context.tasks.startTask(configId);
  }

  /** Claim a completed task's rewards. */
  public claimTask(taskId: string): TaskClaimResult {
    const result = this.context.tasks.claimTask(taskId);
    // V5.9-F-Z：任务完成 → 今日工作目标进度 + 成长目标（修为>0 时）。
    if (result.success) {
      try {
        this.context.home.noteTaskClaimed();
        if ((result.cultivationExp ?? 0) > 0) this.context.home.noteGrowth();
      } catch { /* goal tracking must not block */ }
    }
    return result;
  }

  /** Tick tasks (called by game loop). Returns IDs of newly completed tasks. */
  public tickTasks() {
    return this.context.tasks.tick();
  }

  // ── V5.9-F-Z 主页面可玩性 API ───────────────────────────────────────────

  /** 主页面聚合快照（今日工作/三目标/建议行动/生活行为，UI 唯一数据源）。 */
  public queryHomeSnapshot(): HomeSnapshot {
    return this.context.home.snapshot();
  }
  public queryHomeTodayWork() { return this.context.home.todayWork(); }
  public queryHomeGoals() { return this.context.home.goals(); }
  public queryHomeNextAction() { return this.context.home.nextAction(); }
  public queryHomeLifeOptions() { return this.context.home.lifeOptions(); }
  /** 领取今日目标奖励（统一效果通道，防重复）。 */
  public claimHomeGoal(kind: 'WORK' | 'GROWTH' | 'LIFE') { return this.context.home.claimGoal(kind); }
  /** 执行生活消费（真实扣款+效果，余额不足/次数用尽如实拒绝）。 */
  public consumeHomeLife(kind: string) { return this.context.home.consumeLife(kind); }

  // ── Profession Action API（V5.9-N.11 职业专属每日行动） ─────────────────
  /** 查询当前职业的专属每日行动（次数/成本/描述）。 */
  public queryProfessionAction() { return this.context.professionAction.query(); }
  /** 执行当前职业的专属每日行动（消耗游戏时间与道心，写权威状态，每日限次）。 */
  public performProfessionAction() { return this.context.professionAction.perform(); }

  // ── V6.3 Auto Battle API（咸鱼式自动推关） ────────────────────────────────

  /** 查询自动推关视图（敌人/小队/关卡/通天塔/宝箱）。 */
  public queryAutoBattle() { return this.context.autoBattle.view(); }

  /** 点击攻击（玩家手动点击，可暴击）。 */
  public tapAttack() { return this.context.autoBattle.tapAttack(); }

  /** 切换自动战斗开关。 */
  public toggleAutoBattle() { return this.context.autoBattle.toggleAuto(); }

  /** 招募小队成员（消耗灵石）。 */
  public hireSquadMember(profession: 'JAVA_BACKEND' | 'FRONTEND' | 'QA' | 'DEVOPS') {
    return this.context.autoBattle.hireMember(profession);
  }

  /** 升级点击伤害（消耗灵石）。 */
  public upgradeClickDamage() { return this.context.autoBattle.upgradeClick(); }

  /** 跳过已通关关卡。 */
  public skipAutoBattleStage() { return this.context.autoBattle.skipStage(); }

  /** 开宝箱。 */
  public openAutoBattleChest() { return this.context.autoBattle.openChest(); }

  /** 进入996通天塔。 */
  public enterTower() { return this.context.autoBattle.enterTower(); }

  /** 退出996通天塔。 */
  public exitTower() { return this.context.autoBattle.exitTower(); }

  /** 卡牌Boss战斗胜利（v59o衔接回调用）。 */
  public autoBattleBossDefeated() { return this.context.autoBattle.bossDefeated(); }

  /** 卡牌Boss战斗失败（v59o衔接回调用）。 */
  public autoBattleBossFailed() { return this.context.autoBattle.bossFailed(); }

  // ── V6.4 长期养成接口 ──

  /** V6.4 释放主动技能。 */
  public useActiveSkill(skillId: 'code_sword' | 'bug_bomb' | 'req_crusher' | 'emergency_rollback') {
    return this.context.autoBattle.useActiveSkill(skillId);
  }

  /** V6.4 切换战斗倍速（1↔2）。 */
  public toggleBattleSpeed() { return this.context.autoBattle.toggleSpeed(); }

  /** V6.4 员工升星。 */
  public starUpMember(memberId: string) { return this.context.autoBattle.starUp(memberId); }

  /** V6.4 装备视图。 */
  public queryEquipView() { return this.context.autoBattle.equipView(); }

  /** V6.4 装备穿戴。 */
  public equipItem(instanceId: string) { return this.context.autoBattle.equipItem(instanceId); }

  /** V6.4 装备卸下。 */
  public unequipItem(slot: 'WEAPON' | 'ARMOR' | 'ACCESSORY' | 'RELIC') { return this.context.autoBattle.unequipItem(slot); }

  /** V6.4 装备强化。 */
  public enhanceEquip(instanceId: string) { return this.context.autoBattle.enhanceEquip(instanceId); }

  /** V10.1 一键推荐装备：逐槽位穿上背包综合评分最高的装备。 */
  public equipRecommended() { return this.context.autoBattle.equipRecommended(); }

  /** V6.4 每日目标视图。 */
  public queryDailyGoals(dayIndex?: number) {
    return this.context.autoBattle.dailyGoalsView(dayIndex ?? this.context.player.gameDay?.dayIndex ?? 1);
  }

  /** V6.4 领取每日目标奖励。 */
  public claimDailyGoal(goalId: string) { return this.context.autoBattle.claimDailyGoal(goalId); }

  /** V6.4 七日目标视图。 */
  public querySevenDayGoals() { return this.context.autoBattle.sevenDayView(); }

  /** V6.4 领取七日目标奖励。 */
  public claimSevenDayGoal(day: number) { return this.context.autoBattle.claimSevenDay(day); }

  /** V6.4 成就视图。 */
  public queryV64Achievements() { return this.context.autoBattle.achievementsView(); }

  /** V6.4 检查并领取成就。 */
  public checkV64Achievements() { return this.context.autoBattle.checkV64Achievements(); }

  /** V6.4 失败建议。 */
  public queryDefeatAdvice() { return this.context.autoBattle.defeatAdvice(); }

  /** V6.4 战力分。 */
  public queryPowerScore() { return this.context.autoBattle.computePowerScore(); }

  /** 离线自动推关结算。 */
  public settleAutoBattleOffline(elapsedSeconds: number, settlementId?: string) { return this.context.autoBattle.settleOffline(elapsedSeconds, settlementId); }

  // ── Idle Efficiency API ──────────────────────────────────────────────────

  /** Get the current idle efficiency breakdown. */
  public queryIdleEfficiency(): IdleEfficiencyBreakdown {
    return this.context.idleEfficiency.getBreakdown();
  }

  /** Get the current salary efficiency multiplier. */
  public querySalaryEfficiency(): number {
    return this.context.idleEfficiency.getSalaryEfficiency();
  }

  /** Get the current mind recovery efficiency multiplier. */
  public queryMindRecoveryEfficiency(): number {
    return this.context.idleEfficiency.getMindRecoveryEfficiency();
  }

  /** Whether work income is stopped (mind = 0). */
  public queryIsWorkIncomeStopped(): boolean {
    return this.context.idleEfficiency.isWorkIncomeStopped();
  }

  // ── Leaderboard API ──────────────────────────────────────────────────────

  /** Get a leaderboard view (career/cultivation/wealth/achievement；默认 career，旧调用兼容）。 */
  public queryLeaderboard(metric?: LeaderboardMetric): LeaderboardView {
    return metric
      ? this.context.leaderboard.getLeaderboard(metric)
      : this.context.leaderboard.getLeaderboard();
  }

  /** Get available leaderboard metrics (UI 切换用)。 */
  public queryLeaderboardMetrics(): readonly LeaderboardMetricMeta[] {
    return this.context.leaderboard.getMetrics();
  }

  /** Get top N leaderboard entries. */
  public queryLeaderboardTopN(n: number, metric?: LeaderboardMetric) {
    return metric
      ? this.context.leaderboard.getTopN(n, metric)
      : this.context.leaderboard.getTopN(n);
  }

  /** Get leaderboard entries around the player. */
  public queryLeaderboardAroundPlayer(radius = 5, metric?: LeaderboardMetric) {
    return metric
      ? this.context.leaderboard.getAroundPlayer(radius, metric)
      : this.context.leaderboard.getAroundPlayer(radius);
  }

  // ── Realm API（V12-R1 独立境界系统）───────────────────────────────────────

  /** 查询境界状态（派生：层/渡劫待突破/进度/门信息）。 */
  public queryRealmState(): RealmState {
    return this.context.realm.getState();
  }

  /** 渡劫突破（消耗灵石+掷骰，事务化）。 */
  public breakthroughRealm(): BreakthroughResult {
    return this.context.realm.breakthrough();
  }

  // ── Craft Queue API（V12-R3 炼丹队列）────────────────────────────────────

  /** 开始炼制（扣材料+登记完成时间戳；durationSeconds=0 的配方走即时快路径）。 */
  public startCraft(recipeId: string) {
    return this.context.craft.startCraft(recipeId);
  }

  /** 领取炼制成品（到期才可领；同事务清队列键防重复）。 */
  public claimCraft(recipeId: string) {
    return this.context.craft.claimCraft(recipeId);
  }

  /** 炼制队列视图。 */
  public queryCraftQueue() {
    return this.context.craft.getQueue();
  }

  // ── Shop API（V31-T7 统一商店）────────────────────────────────────────────

  /** 商店视图（解锁/限购/可购判定）。 */
  public queryShop(): readonly ShopGoodView[] {
    return this.context.shop.getView();
  }

  /** 购买（扣货币+发货统一通道，事务化+每日限购）。 */
  public buyShopGoods(goodsId: string): ShopBuyResult {
    return this.context.shop.buy(goodsId);
  }

  // ── Talent Tree API（V12-R2 五路线天赋）───────────────────────────────────

  /** 查询天赋树全状态（点数/五路线/节点等级/可升级判定）。 */
  public queryTalentTree(): TalentTreeState {
    return this.context.talentTree.getState();
  }

  /** 升级/解锁天赋节点（花点+重施 buff，事务化）。 */
  public upgradeTalentNode(nodeId: string): TalentUnlockResult {
    return this.context.talentTree.upgradeNode(nodeId);
  }

  /** 重置整条天赋路线（移除 buff + 返还 50% 点数）。 */
  public resetTalentRoute(route: string): TalentUnlockResult {
    return this.context.talentTree.resetRoute(route);
  }

  // ── Friends API ──────────────────────────────────────────────────────────

  /** Get the current friends view. */
  public queryFriends(): FriendsView {
    return this.context.friends.getFriends();
  }

  /** Send a gift to a friend. */
  public sendFriendGift(friendId: string): boolean {
    return this.context.friends.sendGift(friendId);
  }

  /** Claim a gift from a friend. Returns reward amount. */
  public claimFriendGift(friendId: string): number {
    return this.context.friends.claimGift(friendId);
  }

  /** Claim all pending friend gifts. Returns total reward. */
  public claimAllFriendGifts(): number {
    return this.context.friends.claimAllGifts();
  }

  // ── Rewarded Ad API ──────────────────────────────────────────────────────

  /** Whether a rewarded ad can be shown for the given placement. */
  public canShowRewardedAd(placement: AdPlacement): boolean {
    return this.context.rewardedAd.canShow(placement);
  }

  /** Get remaining cooldown seconds for a rewarded ad placement. */
  public queryRewardedAdCooldown(placement: AdPlacement): number {
    return this.context.rewardedAd.getCooldownRemaining(placement);
  }

  /** Show a rewarded ad (async mock). Returns false if ad cannot be shown. */
  public showRewardedAd(
    placement: AdPlacement,
    rewardType: RewardType,
    onComplete: (result: RewardedAdResult) => void,
  ): boolean {
    return this.context.rewardedAd.show(placement, rewardType, onComplete);
  }

  /** Show a rewarded ad synchronously (for testing). */
  public showRewardedAdSync(placement: AdPlacement, rewardType: RewardType): RewardedAdResult {
    return this.context.rewardedAd.showSync(placement, rewardType);
  }

  /** Cancel the current ad watch. */
  public cancelRewardedAd(): void {
    this.context.rewardedAd.cancel();
  }

  /** Whether an ad is currently being watched. */
  public isRewardedAdWatching(): boolean {
    return this.context.rewardedAd.isWatching();
  }

  // ── Craft API (PC V1) ────────────────────────────────────────────────────

  /** Query all available craft recipes (filtered by career level). */
  public queryCraftRecipes() {
    return this.context.craft.getAvailableRecipes();
  }

  /** Query all craft recipes (unfiltered). */
  public queryAllCraftRecipes() {
    return this.context.craft.allRecipes;
  }

  /** Check if a recipe can be crafted. */
  public queryCanCraft(recipeId: string) {
    return this.context.craft.canCraft(recipeId);
  }

  /** Craft an item. Returns result with success/failure info. */
  public craft(recipeId: string): CraftResult {
    const result = this.context.craft.craft(recipeId);
    if (result.success) {
      this.context.saveService.save(this.context.player);
    }
    return result;
  }

  /** Get the number of times a recipe has been crafted. */
  public queryCraftedCount(recipeId: string): number {
    return this.context.craft.getCraftedCount(recipeId);
  }

  /** Get total number of items crafted across all recipes. */
  public queryTotalCraftedCount(): number {
    return this.context.craft.getTotalCraftedCount();
  }

  /** Resolve a career event choice. */
  public resolveEventChoice(eventId: string, choiceId: string): void {
    this.context.careerEvents.choose(eventId, choiceId);
  }

  /** Resolve a non-choice event. */
  public resolveEvent(eventId: string): void {
    this.context.careerEvents.resolve(eventId);
  }

  /** Attempt promotion with a specific option. */
  public promote(optionId: string): { success: boolean; reason?: string; newLevel?: number } {
    const check = this.context.promotion.canPromote();
    if (!check.allowed) return { success: false, reason: check.reason };
    const result = this.context.promotion.promote(optionId);
    return {
      success: result.success,
      reason: result.success ? undefined : '概率不足',
      newLevel: result.newCareerLevel,
    };
  }

  /** Claim an achievement reward. */
  public claimAchievement(id: string): void {
    this.context.achievements.claim(id);
  }

  /** Claim a daily task reward. */
  public claimDailyTask(taskId: string): void {
    this.context.dailyTasks.claim(taskId);
  }

  /** Claim offline reward (normal 1x). */
  public claimOfflineReward(settlementId: string): IdleSettlementResult {
    return this.context.offline.claimNormal(settlementId);
  }

  /** Claim offline reward (double via ad). */
  public claimOfflineDouble(settlementId: string, onResult: (success: boolean) => void): void {
    this.context.offline.claimDouble(settlementId, onResult);
  }

  /** Advance tutorial to next step. */
  public advanceTutorial(): void {
    this.context.tutorial.advance();
  }

  /** Skip tutorial entirely. */
  public skipTutorial(): void {
    this.context.tutorial.complete();
  }

  /** Toggle work mode between WORK and FISHING. Returns false if on cooldown. */
  public toggleWorkMode(): { success: boolean; reason?: string } {
    const current = this.context.player.workMode;
    const next: WorkMode = current === 'WORK' ? 'FISHING' : 'WORK';
    return this.changeWorkMode(next);
  }

  // ── Commands ──────────────────────────────────────────────────────────────

  /** Change work mode (WORK / FISHING / CULTIVATING / SOCIAL). Returns result with cooldown info. */
  public changeWorkMode(mode: WorkMode): { success: boolean; reason?: string } {
    const VALID_WORK_MODES: readonly string[] = ['WORK', 'FISHING', 'CULTIVATING', 'SOCIAL'];
    if (!VALID_WORK_MODES.includes(mode)) {
      return { success: false, reason: `无效的工作模式: ${mode}（合法值: WORK/FISHING/CULTIVATING/SOCIAL）` };
    }
    if (this.context.player.workMode === mode) {
      return { success: false, reason: '已经是该模式' };
    }
    const now = Date.now();
    const remaining = this.modeSwitchCooldownMs - (now - this.lastModeChangeTime);
    if (remaining > 0) {
      return { success: false, reason: `模式切换冷却中(${Math.ceil(remaining / 1000)}秒)` };
    }
    this.context.player.workMode = mode;
    this.lastModeChangeTime = now;
    this.context.events.emit('workModeChanged', { mode });
    this.context.saveService.save(this.context.player);
    return { success: true };
  }

  /** Get remaining cooldown seconds for work mode switch. */
  public queryWorkModeCooldown(): number {
    const elapsed = Date.now() - this.lastModeChangeTime;
    const remaining = this.modeSwitchCooldownMs - elapsed;
    return Math.max(0, remaining / 1000);
  }

  /** Recruit a new worker (level 1) to the first empty merge-board cell. */
  public recruit(): RecruitmentResult {
    return this.recruitmentService.recruit();
  }

  /** Move a worker to an empty board cell and persist the successful move. */
  public move(from: BoardPosition, to: BoardPosition): MoveResult {
    const board = this.context.board;
    if (!board) return { success: false, message: '工位不足' };
    try {
      board.move(from, to);
      this.context.syncPlayerWorkers();
      this.context.saveService.save(this.context.player);
      return { success: true };
    } catch (error: unknown) {
      return { success: false, message: error instanceof Error ? error.message : '移动失败' };
    }
  }

  /** Merge equal-level workers, delegating all business rules to MergeService. */
  public merge(first: BoardPosition, second: BoardPosition): MergeResult {
    if (!this.mergeService) return { success: false, message: '工位不足' };
    return this.mergeService.merge(first, second);
  }

  /** Request a rewarded ad (delegates to RewardService state machine). */
  public requestReward(type: RewardType, onComplete: (result: RewardResult) => void): void {
    this.rewardService.request(type, onComplete);
  }

  /** Recover mind using reward. */
  public recoverMind(): number {
    return this.context.mind.recoverWithReward(this.context.rewardProvider);
  }

  /** Save the game now. */
  public save(): void {
    this.context.saveService.save(this.context.player);
    this.context.events.emit('gameSaved', { reason: 'idle' });
  }

  /** Clear save data (dev/debug only). Throws in production. */
  public clearSave(): void {
    if (this.debugProtection && !this.debugProtection.isAllowed()) {
      throw new Error('GameFacade: clearSave is not available in production');
    }
    this.context.saveService.clearSave();
  }

  // ── UI Event Stream ───────────────────────────────────────────────────────

  /** Subscribe to a UI event category. Returns unsubscribe function. */
  public onUiEvent(category: UiEventCategory, listener: UiEventListener): () => void {
    let listeners = this.uiListeners.get(category);
    if (!listeners) {
      listeners = new Set();
      this.uiListeners.set(category, listeners);
    }
    listeners.add(listener);
    return () => {
      listeners!.delete(listener);
      if (listeners!.size === 0) this.uiListeners.delete(category);
    };
  }

  /** Subscribe to all UI events. Returns unsubscribe function. */
  public onAnyUiEvent(listener: UiEventListener): () => void {
    const unsubscribers: Array<() => void> = [];
    for (const category of this.uiListeners.keys()) {
      unsubscribers.push(this.onUiEvent(category, listener));
    }
    // Also subscribe to future categories by wrapping
    const allListener = listener;
    const wrapped = (event: UiEvent) => allListener(event);
    return () => {
      for (const unsub of unsubscribers) unsub();
    };
  }

  // ── V44/V45 Next-Goal Advisor & Battle Diagnosis ──────────────────────────

  private readonly nextGoalAdvisor = new NextGoalAdvisorService();
  private readonly battleDiagnosis = new BattleDiagnosisService();
  /** In-memory only (never saved): goalId -> expiresAtMs (10-min TTL). */
  private readonly dismissedNextGoals = new Map<string, number>();

  /**
   * Read-only dynamic next-goal recommendation (Top 1 primary + Top 3 alternatives).
   * Shared by WeChat, H5, and Electron so there is zero architecture dual-source.
   */
  public queryNextGoalAdvice(): NextGoalAdviceResult {
    const nowMs = this.context.clockV2.now();
    // Purge expired in-memory dismissals
    for (const [id, exp] of this.dismissedNextGoals.entries()) {
      if (exp <= nowMs) this.dismissedNextGoals.delete(id);
    }

    const p = this.context.player;
    const activeIncident = this.context.incidents.presentableActive();
    const hasBlockingIncident = !!(activeIncident && activeIncident.severity === 'S1');
    const hasNonBlockingIncident = !!(activeIncident && activeIncident.severity !== 'S1');

    const decisions = this.queryOfflineDecisions();
    const blockingDecisionCount = decisions.session && decisions.session.status === 'PENDING'
      ? Math.max(0, decisions.session.pendingEventIds.length - decisions.session.cursor)
      : 0;

    let canPromote = false;
    try {
      const check = this.context.promotionV2?.check?.();
      canPromote = !!(check && check.allowed);
    } catch { canPromote = false; }

    let canRealmBreakthrough = false;
    let realmName: string | undefined;
    try {
      const r = this.context.realm.getState();
      if (r && r.status === 'TRIBULATION_PENDING') {
        canRealmBreakthrough = true;
        realmName = r.realmName;
      }
    } catch { canRealmBreakthrough = false; }

    let claimableAlchemyCount = 0;
    try {
      const q = this.context.craft.getQueue();
      claimableAlchemyCount = q.filter((item) => item.completesAtMs <= nowMs).length;
    } catch { claimableAlchemyCount = 0; }

    let claimableOfflineReward = false;
    try {
      const cp = p.lastSaveTime;
      const sid = `offline-${Math.max(0, cp).toString(36)}`;
      if (cp > 0 && nowMs - cp >= 60_000 && !this.context.offline.isSettled(sid)) {
        claimableOfflineReward = true;
      }
    } catch { claimableOfflineReward = false; }

    let kpiCompleted = true;
    let kpiProgress = 1;
    try {
      kpiCompleted = this.context.kpi.isCurrentKpiCompleted();
      const view = this.context.kpi.getView();
      if (!kpiCompleted && view && view.items.length > 0) {
        const sum = view.items.reduce((acc, it) => acc + Math.min(1, it.target > 0 ? it.progress / it.target : 0), 0);
        kpiProgress = sum / view.items.length;
      }
    } catch { kpiCompleted = true; kpiProgress = 1; }

    let canUpgradeTalent = false;
    try {
      const tState = this.context.talentTree.getState();
      canUpgradeTalent = !!(tState && tState.available > 0);
    } catch { canUpgradeTalent = false; }

    return this.nextGoalAdvisor.advise({
      nowMs,
      hasBlockingIncident,
      blockingIncidentTitle: activeIncident ? activeIncident.type : undefined,
      blockingDecisionCount,
      canPromote,
      careerLevel: p.careerLevel,
      canRealmBreakthrough,
      realmName,
      claimableAlchemyCount,
      claimableOfflineReward,
      hasNonBlockingIncident,
      canChallengeBoss: false,
      kpiCompleted,
      kpiProgress,
      canUpgradeTalent,
      canUpgradeEquipment: false,
      canCultivate: p.mind >= 5,
      dismissedGoalIds: Array.from(this.dismissedNextGoals.keys()),
    });
  }

  /**
   * Temporarily dismiss a non-blocking goal recommendation for 10 minutes (in-memory only).
   * P0 blocking items ('blocking:*') cannot be dismissed.
   */
  public dismissNextGoal(goalId: string): boolean {
    if (!goalId || goalId.startsWith('blocking:')) return false;
    const nowMs = this.context.clockV2.now();
    this.dismissedNextGoals.set(goalId, nowMs + 10 * 60_000);
    return true;
  }

  /** Read-only Boss defeat diagnosis enriched with current player actionability. */
  public queryBattleDiagnosis(snapshot: BattleDiagnosisInput): BattleDiagnosisResult {
    const p = this.context.player;
    let canRealmBreakthrough = snapshot.canRealmBreakthrough;
    if (canRealmBreakthrough === undefined) {
      try { canRealmBreakthrough = this.context.realm.getState().status === 'TRIBULATION_PENDING'; } catch { canRealmBreakthrough = false; }
    }
    let canUpgradeTalent = snapshot.canUpgradeTalent;
    if (canUpgradeTalent === undefined) {
      try { canUpgradeTalent = this.context.talentTree.getState().available > 0; } catch { canUpgradeTalent = false; }
    }
    return this.battleDiagnosis.diagnose({
      ...snapshot,
      mind: snapshot.mind ?? p.mind,
      maxMind: snapshot.maxMind ?? p.maxMind,
      canRealmBreakthrough,
      canUpgradeTalent,
    });
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  /** Start the game loop. */
  public start(): void {
    this.gameLoop.start();
    // V6.3：启动自动推关（生成首个敌人）+ AI点评系统
    try { this.context.autoBattle.ensureStarted(); } catch { /* auto-battle start must not block game */ }
    try { this.context.aiCommentator.attach(); } catch { /* commentator attach must not block game */ }
  }

  /** Tick the game loop (call from Cocos update or test harness). */
  public tick(deltaSeconds: number): void {
    this.gameLoop.tick(deltaSeconds);
  }

  /** Pause the game (platform-level). */
  public pause(): void {
    this.lifecycle.pause();
  }

  /** Resume the game (platform-level). */
  public resume(): void {
    this.lifecycle.resume();
  }

  /** Destroy the facade and release all resources. */
  public destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.gameLoop.stop();
    this.rewardService.dispose();
    this.lifecycle.dispose();
    this.context.events.clear();
    this.uiListeners.clear();
  }

  // ── Internal ──────────────────────────────────────────────────────────────

  private bridgeDomainEvents(): void {
    const allEvents: ReadonlyArray<keyof GameEvents> = [
      ...PHASE2_REFRESH_EVENTS,
      'gameSaved', 'salaryChanged', 'idleSettled', 'clockAnomaly', 'offlineRewardChanged',
      'dailySignInClaimed', 'buffAdded', 'buffExpired', 'dailyTaskClaimed',
      'cultivationClicked', 'taskStarted', 'taskCompleted', 'taskClaimed',
      'spiritStonesChanged',
      // V5.7
      'weekSettlementReady', 'weeklyGoalDone', 'weeklyRewardClaimed', 'secretEventFired',
      // V5.8
      'burnoutRisk', 'burnoutTriggered', 'burnoutForcedRest', 'bossPhase2', 'companySwitched',
      'offerReceived', 'offerDecided', 'teamFormed', 'teamTaskAssigned', 'mentored',
      'managerVerdict', 'buildPresetSaved', 'buildPresetApplied', 'milestoneReached', 'governanceTaskOffered',
      'synergyActivated', 'bossExclusiveDrop', 'fatigueCritical', 'projectArchived', 'equipmentAcquired',
      // V6.3
      'v63BossPending', 'v63AiComment',
      'v64SkillUsed', 'v64MemberStarUp', 'v64AchievementUnlocked',
    ];

    for (const eventName of allEvents) {
      this.context.events.on(eventName, (payload: unknown) => {
        const category = resolveCategory(eventName as string);
        this.emitUiEvent(category, eventName as string, payload);
      });
    }
  }

  private emitUiEvent(category: UiEventCategory, source: string, detail?: unknown): void {
    const event: UiEvent = {
      category,
      source,
      timestamp: Date.now(),
      detail,
    };
    const listeners = this.uiListeners.get(category);
    if (listeners) {
      for (const listener of listeners) {
        try { listener(event); } catch { /* UI listener errors must not propagate */ }
      }
    }
  }
}
