export type GoalActionType =
  | 'RESOLVE_BLOCKING_INCIDENT'
  | 'PROMOTION_DEFENSE'
  | 'REALM_BREAKTHROUGH'
  | 'CLAIM_REWARD'
  | 'RESOLVE_INCIDENT'
  | 'CHALLENGE_BOSS'
  | 'COMPLETE_KPI'
  | 'KEY_MERGE'
  | 'UPGRADE_GROWTH'
  | 'ROUTINE_PROGRESS'
  | 'FALLBACK';

export interface NextGoalRecommendation {
  readonly goalId: string;
  readonly actionType: GoalActionType;
  readonly title: string;
  readonly reason: string;
  readonly priority: number;
  readonly score: number;
  readonly targetSystem: string;
  readonly progress: number;
  readonly actionable: boolean;
  readonly estimatedCost?: number;
  readonly expiresAt?: number;
}

export interface NextGoalAdvisorInput {
  readonly nowMs: number;
  readonly hasBlockingIncident?: boolean;
  readonly blockingIncidentTitle?: string;
  readonly blockingDecisionCount?: number;
  readonly canPromote?: boolean;
  readonly careerLevel?: number;
  readonly canRealmBreakthrough?: boolean;
  readonly realmName?: string;
  readonly claimableAlchemyCount?: number;
  readonly claimableOfflineReward?: boolean;
  readonly hasNonBlockingIncident?: boolean;
  readonly nonBlockingIncidentExpiresAt?: number;
  readonly canChallengeBoss?: boolean;
  readonly bossName?: string;
  readonly kpiCompleted?: boolean;
  readonly kpiProgress?: number; // 0..1
  readonly canKeyMerge?: boolean;
  readonly mergeCountNeeded?: number;
  readonly canUpgradeTalent?: boolean;
  readonly canUpgradeEquipment?: boolean;
  readonly upgradeEstimatedCost?: number;
  readonly canCultivate?: boolean;
  readonly dismissedGoalIds?: readonly string[];
}

export interface NextGoalAdviceResult {
  readonly primary: NextGoalRecommendation;
  readonly top3: readonly NextGoalRecommendation[];
}

const EXPIRING_SOON_WINDOW_MS = 30 * 60_000;

interface CandidateDraft {
  readonly goalId: string;
  readonly actionType: GoalActionType;
  readonly title: string;
  readonly reason: string;
  readonly priority: number;
  readonly targetSystem: string;
  readonly progress: number;
  readonly hardPriority?: boolean;
  readonly advancesMainline?: boolean;
  readonly estimatedCost?: number;
  readonly expiresAt?: number;
}

function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function computeScore(
  draft: CandidateDraft,
  nowMs: number,
  dismissedSet: ReadonlySet<string>,
): number {
  if (draft.hardPriority) {
    // Hard priority (P0 blocking items) cannot be overridden by normal dynamic bonuses
    return draft.priority + 10_000;
  }
  let score = draft.priority;
  if (draft.expiresAt !== undefined && draft.expiresAt > nowMs && draft.expiresAt - nowMs <= EXPIRING_SOON_WINDOW_MS) {
    score += 200;
  }
  if (draft.advancesMainline) {
    score += 100;
  }
  if (dismissedSet.has(draft.goalId)) {
    score -= 300;
  }
  return score;
}

/**
 * Pure, read-only, deterministic next-goal recommender (TASK-V43-005).
 * Never mutates player state, never triggers UI/saves, and never forces ads as a mainline goal.
 */
export class NextGoalAdvisorService {
  public advise(input: NextGoalAdvisorInput): NextGoalAdviceResult {
    const nowMs = Number.isFinite(input.nowMs) ? input.nowMs : 0;
    const dismissedSet = new Set(input.dismissedGoalIds ?? []);
    const drafts: CandidateDraft[] = [];

    // P0 (1000): Blocking S1 incident or blocking pending decision (hard priority)
    if (input.hasBlockingIncident) {
      drafts.push({
        goalId: 'blocking:incident',
        actionType: 'RESOLVE_BLOCKING_INCIDENT',
        title: input.blockingIncidentTitle ? `紧急处置：${input.blockingIncidentTitle}` : '立即处置阻塞事故',
        reason: 'S1 阻塞事故影响主线推进，需优先处理',
        priority: 1000,
        targetSystem: 'incident',
        progress: 0,
        hardPriority: true,
      });
    } else if ((input.blockingDecisionCount ?? 0) > 0) {
      drafts.push({
        goalId: 'blocking:decision',
        actionType: 'RESOLVE_BLOCKING_INCIDENT',
        title: `处理 ${input.blockingDecisionCount} 项待决策事项`,
        reason: '待决策队列阻塞后续流程，请先确认',
        priority: 1000,
        targetSystem: 'messenger',
        progress: 0,
        hardPriority: true,
      });
    }

    // P1 (900): Promotion defense ready
    if (input.canPromote) {
      drafts.push({
        goalId: `promotion:L${(input.careerLevel ?? 1) + 1}`,
        actionType: 'PROMOTION_DEFENSE',
        title: '立即参加晋升答辩',
        reason: '晋升条件已达标，答辩通过即可大幅提升工资与权限',
        priority: 900,
        targetSystem: 'promotion',
        progress: 1,
        advancesMainline: true,
      });
    }

    // P2 (850): Realm breakthrough / tribulation ready
    if (input.canRealmBreakthrough) {
      drafts.push({
        goalId: 'realm:breakthrough',
        actionType: 'REALM_BREAKTHROUGH',
        title: input.realmName ? `突破至「${input.realmName}」` : '进行境界渡劫突破',
        reason: '修为圆满，突破境界可解锁更高属性上限',
        priority: 850,
        targetSystem: 'realm',
        progress: 1,
        advancesMainline: true,
      });
    }

    // P3 (800): Claim completed alchemy or offline reward
    if ((input.claimableAlchemyCount ?? 0) > 0) {
      drafts.push({
        goalId: 'reward:alchemy',
        actionType: 'CLAIM_REWARD',
        title: `领取 ${input.claimableAlchemyCount} 炉成品丹药`,
        reason: '炼丹队列已完工，领取后可立即释放丹炉继续炼制',
        priority: 800,
        targetSystem: 'alchemy',
        progress: 1,
      });
    }
    if (input.claimableOfflineReward) {
      drafts.push({
        goalId: 'reward:offline',
        actionType: 'CLAIM_REWARD',
        title: '领取离线挂机收益',
        reason: '离线期间已积累工资与灵石，记得及时收取',
        priority: 800,
        targetSystem: 'offline',
        progress: 1,
      });
    }

    // P4 (750): Non-blocking incident / time-limited decision
    if (input.hasNonBlockingIncident) {
      drafts.push({
        goalId: 'incident:normal',
        actionType: 'RESOLVE_INCIDENT',
        title: '处理职场事件与消息',
        reason: '及时回应可避免绩效扣减或错过额外奖励',
        priority: 750,
        targetSystem: 'incident',
        progress: 0,
        expiresAt: input.nonBlockingIncidentExpiresAt,
      });
    }

    // P5 (700): Mainline Boss challenge
    if (input.canChallengeBoss) {
      drafts.push({
        goalId: 'boss:challenge',
        actionType: 'CHALLENGE_BOSS',
        title: input.bossName ? `挑战主线 Boss：${input.bossName}` : '挑战当前主线 Boss',
        reason: '战力已达标，击败 Boss 可获得稀有装备与晋升材料',
        priority: 700,
        targetSystem: 'battle',
        progress: 0.8,
        advancesMainline: true,
      });
    }

    // P6 (650): Complete promotion KPI
    if (input.kpiCompleted === false) {
      const kpiProgress = clampProgress(input.kpiProgress ?? 0);
      drafts.push({
        goalId: 'kpi:current',
        actionType: 'COMPLETE_KPI',
        title: '推进当前晋升 KPI',
        reason: `当前 KPI 进度 ${Math.round(kpiProgress * 100)}%，完成后可解锁晋升答辩`,
        priority: 650,
        targetSystem: 'kpi',
        progress: kpiProgress,
        advancesMainline: true,
      });
    }

    // P7 (600): Key merge available
    if (input.canKeyMerge) {
      const needed = Math.max(1, input.mergeCountNeeded ?? 1);
      drafts.push({
        goalId: 'merge:key',
        actionType: 'KEY_MERGE',
        title: `完成 ${needed} 次关键合成`,
        reason: '合成高阶物品可提升产出效率并推进任务进度',
        priority: 600,
        targetSystem: 'merge',
        progress: 0.5,
      });
    }

    // P8 (550): Equipment / Talent / Alchemy upgrade
    if (input.canUpgradeTalent || input.canUpgradeEquipment) {
      const isTalent = !!input.canUpgradeTalent;
      drafts.push({
        goalId: isTalent ? 'upgrade:talent' : 'upgrade:equipment',
        actionType: 'UPGRADE_GROWTH',
        title: isTalent ? '分配可用天赋点' : '强化或穿戴新装备',
        reason: isTalent ? '点亮流派天赋可显著增强成长效率' : '升级装备可直接提升 Boss 战力',
        priority: 550,
        targetSystem: isTalent ? 'talent' : 'equipment',
        progress: 0,
        estimatedCost: input.upgradeEstimatedCost,
      });
    }

    // P9 (500): Routine work / cultivation
    if (input.canCultivate !== false) {
      drafts.push({
        goalId: 'routine:cultivate',
        actionType: 'ROUTINE_PROGRESS',
        title: '打工摸鱼并推进修炼',
        reason: '持续积累工资与修为，为下一次晋升与渡劫蓄力',
        priority: 500,
        targetSystem: 'cultivation',
        progress: 0,
      });
    }

    // P10 (100): Always-available fallback
    drafts.push({
      goalId: 'fallback:idle',
      actionType: 'FALLBACK',
      title: '保持在线挂机积累资源',
      reason: '当前无紧急事项，挂机收益正持续到账',
      priority: 100,
      targetSystem: 'home',
      progress: 0,
    });

    const scored: NextGoalRecommendation[] = drafts.map((d) => ({
      goalId: d.goalId,
      actionType: d.actionType,
      title: d.title,
      reason: d.reason,
      priority: d.priority,
      score: computeScore(d, nowMs, dismissedSet),
      targetSystem: d.targetSystem,
      progress: clampProgress(d.progress),
      actionable: true,
      ...(d.estimatedCost !== undefined ? { estimatedCost: d.estimatedCost } : {}),
      ...(d.expiresAt !== undefined ? { expiresAt: d.expiresAt } : {}),
    }));

    // Stable deterministic sort: score DESC, priority DESC, goalId ASC
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.goalId.localeCompare(b.goalId);
    });

    return {
      primary: scored[0],
      top3: scored.slice(0, 3),
    };
  }
}
