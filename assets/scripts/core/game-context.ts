import { EconomyService } from '../services/economy-service';
import { CultivationService } from '../services/cultivation-service';
import { EventBus } from './event-bus';
import { GameConfig } from './game-config';
import type { GameEvents } from './game-events';
import type { MergeBoard } from '../game/merge/merge-board';
import { MergeBoard as MergeBoardClass } from '../game/merge/merge-board';
import { PlayerData } from '../model/player-data';
import { SaveService } from '../services/save-service';
import { ConfigService } from '../services/config-service';
import workerConfig from '../../configs/worker.json';
import economyConfig from '../../configs/economy.json';
import gameConfig from '../../configs/game.json';
import careerConfig from '../../configs/career.json';
import { LocalStorageAdapter, type StorageAdapter } from '../services/storage-adapter';
import { CareerService } from '../services/career-service';
import { MindService } from '../services/mind-service';
import { MockRewardProvider, type RewardProvider } from '../services/reward-provider';
import { IdleService } from '../services/idle-service';
import { OfflineRewardService } from '../services/offline-reward-service';
import { DEFAULT_CLOCK, type Clock } from './clock';
import { WorkService } from '../services/work-service';
import { SectService } from '../services/sect-service';
import sectConfig from '../../configs/sect.json';
import talentConfig from '../../configs/talent.json';
import careerEventsConfig from '../../configs/career-events.json';
import { TalentService } from '../services/talent-service';
import { KpiService } from '../services/kpi-service';
import kpiConfig from '../../configs/kpi.json';
import officeConfig from '../../configs/office.json';
import { PromotionService } from '../services/promotion-service';
import promotionConfig from '../../configs/promotion.json';
import { OfficeService } from '../services/office-service';
import { EffectService } from '../services/effect-service';
import { CareerEventService } from '../services/career-event-service';
import { AchievementService } from '../services/achievement-service';
import { DailyService } from '../services/daily-service';
import { BuffService } from '../services/buff-service';
import { DailyTaskService } from '../services/daily-task-service';
import { TutorialService } from '../services/tutorial-service';
import { DebugService } from '../services/debug-service';
import { TaskService } from '../services/task-service';
import { RewardedAdService } from '../services/rewarded-ad-service';
import { IdleEfficiencyService } from '../services/idle-efficiency-service';
import { LeaderboardService } from '../services/leaderboard-service';
import { FriendsService } from '../services/friends-service';
import { CraftService } from '../services/craft-service';
import { GameClockV2 } from '../v2/v2-clock';
import { RandomService } from '../v2/random-service';
import { GameDayService } from '../v2/game-day-service';
import { InnerDemonService } from '../v2/inner-demon-service';
import { V2EconomyService } from '../v2/v2-economy-service';
import { V2EventService } from '../v2/v2-event-service';
import { V2ItemService } from '../v2/v2-item-service';
import { NpcService, WeekendService } from '../v2/npc-weekend-service';
import { PromotionV2Service, DaySettlementService } from '../v2/v2-settlement-service';
import { OvertimeService } from '../v3/overtime-service';
import { WorkTodayService } from '../v3/work-today-service';
import { EvidenceService } from '../v3/evidence-service';
import { ResponsibilityService } from '../v3/responsibility-service';
import { IncidentService } from '../v3/incident-service';
import { TechDebtService } from '../v3/tech-debt-service';
import { MessengerService } from '../v5/messenger-service';
import { ProfessionService } from '../v5/profession-service';
import { TaskRuntimeDirector } from '../v56/task-runtime-director';
import { DailyPlannerService } from '../v56/daily-planner-service';
import { ProjectService } from '../v56/project-service';
import { GoalDirectorService } from '../v56/goal-director-service';
import { StoryDirectorService } from '../v5/story-director';
import { AssignedTaskService } from '../v3/assigned-task-service';
import { BattleService } from '../v3/battle-service';
import { AutoPolicyService } from '../v3/auto-policy-service';
import { LootService } from '../v57/loot-service';
import { FatigueService } from '../v57/fatigue-service';
import { NpcMemoryService } from '../v57/npc-memory-service';
import { ProfessionContentService } from '../v57/profession-content-service';
import { WeekService } from '../v57/week-service';
import { ProjectHistoryService } from '../v57/project-history-service';
import { CodexService } from '../v57/codex-service';
import { BurnoutService } from '../services/burnout-service';
import { CompanyService } from '../services/company-service';
import { OfferService } from '../services/offer-service';
import { TeamService } from '../services/team-service';
import { MetaService } from '../services/meta-service';
import { GameSoundService } from '../services/sound-service';
import { SettingsService } from '../services/settings-service';
import { RealmService } from '../services/realm-service';
import realmConfig from '../../configs/realm.json';
import { TalentTreeService } from '../services/talent-tree-service';
import talentTreeConfig from '../../configs/talent-tree.json';
import { ShopService } from '../services/shop-service';
import shopConfig from '../../configs/shop.json';
import { CharacterCreationService } from '../v59/character-creation-service';
import { HomeService } from '../v59f/home-service';
import { ProfessionActionService } from '../services/profession-action-service';
import { AutoBattleService } from '../v63/auto-battle-service';
import { AiCommentatorService } from '../v63/ai-commentator';
import { OVERTIME_ACHIEVEMENTS, mergeUniqueById } from '../v3/overtime-content';
import { WORKPLACE_ACHIEVEMENTS } from '../v3/workplace-content';
import craftConfig from '../../configs/craft.json';
import achievementsConfig from '../../configs/achievements.json';
import dailyConfig from '../../configs/daily.json';
import dailyTasksConfig from '../../configs/daily-tasks.json';

export interface GameContextOptions {
  /** @deprecated PC V1 should pass `null` to disable merge board. Defaults to 4×4 for backward compatibility. */
  readonly board?: MergeBoard | null;
  readonly player?: PlayerData;
  readonly saveService?: SaveService;
  readonly storage?: StorageAdapter;
  /** Optional deterministic seed source for V5.9-A character creation tests/runtime. */
  readonly characterSeedProvider?: () => number;
  /** @deprecated Board dimensions are no longer used in PC V1. */
  readonly boardRows?: number;
  /** @deprecated Board dimensions are no longer used in PC V1. */
  readonly boardColumns?: number;
  readonly economyRewards?: readonly number[];
  readonly cultivationRewards?: readonly number[];
  readonly configService?: ConfigService;
  readonly randomProvider?: import('./random-provider').RandomProvider;
  readonly rewardProvider?: RewardProvider;
  readonly clock?: Clock;
  /** V5.5 §139：前台游玩时间倍率（生产 16；测试默认 1）。 */
  readonly playTimeScale?: number;
  readonly careerEventClock?: Clock;
  readonly randomV2?: RandomService;
  /** V4 战斗 rng（测试注入种子用）。 */
  readonly battleRng?: () => number;
}

export class GameContext {
  /** @deprecated PC V1 should pass `board: null` instead. */
  public readonly board: MergeBoard | null;
  public readonly player: PlayerData;
  public readonly saveService: SaveService;
  public readonly events = new EventBus<GameEvents>();
  public readonly economy: EconomyService;
  public readonly cultivation: CultivationService;
  public readonly career: CareerService;
  public readonly mind: MindService;
  public readonly idle: IdleService;
  public readonly offline: OfflineRewardService;
  public readonly work: WorkService;
  public readonly sect: SectService;
  public readonly talent: TalentService;
  public readonly effects: EffectService;
  public readonly careerEvents: CareerEventService;
  public readonly kpi: KpiService;
  public readonly promotion: PromotionService;
  public readonly office: OfficeService;
  public readonly achievements: AchievementService;
  public readonly daily: DailyService;
  public readonly buffs: BuffService;
  public readonly dailyTasks: DailyTaskService;
  public readonly tutorial: TutorialService;
  public readonly debug: DebugService;
  public readonly tasks: TaskService;
  public readonly rewardedAd: RewardedAdService;
  public readonly idleEfficiency: IdleEfficiencyService;
  public readonly leaderboard: LeaderboardService;
  public readonly friends: FriendsService;
  public readonly craft: CraftService;
  /** V2 统一时钟（含 DEV 时间偏移）。 */
  public readonly clockV2: GameClockV2;
  /** V2 统一随机服务。 */
  public readonly randomV2: RandomService;
  /** V2 工作日生命周期 + 今日局势。 */
  public readonly gameDay: GameDayService;
  /** V2 心魔系统。 */
  public readonly innerDemon: InnerDemonService;
  /** V2 四模式经济修正。 */
  public readonly v2Economy: V2EconomyService;
  /** V2 配置驱动事件引擎。 */
  public readonly v2Events: V2EventService;
  /** V2 物品系统（材料/功法/装备/合成/消耗品/商店）。 */
  public readonly v2Items: V2ItemService;
  /** V2 NPC 关系系统。 */
  public readonly npc: NpcService;
  /** V2 周末活动系统。 */
  public readonly weekend: WeekendService;
  /** V2 晋升答辩系统。 */
  public readonly promotionV2: PromotionV2Service;
  /** V2 日/周结算系统。 */
  public readonly daySettlement: DaySettlementService;
  /** V3 显式加班会话；它是下班结算的唯一阻塞条件。 */
  public readonly overtime: OvertimeService;
  /** V3 首页只读投影。 */
  public readonly workToday: WorkTodayService;
  /** V4 证据系统（解锁事件选项/复盘定责）。 */
  public readonly evidence: EvidenceService;
  /** V4 责任判定（甩锅案件）。 */
  public readonly responsibility: ResponsibilityService;
  /** V4 生产事故生命周期。 */
  public readonly incidents: IncidentService;
  /** V4 领域技术债。 */
  public readonly techDebt: TechDebtService;
  /** V4 指派任务（假 P0 / 真事故）。 */
  public readonly assignedTasks: AssignedTaskService;
  /** Return-to-game auto policy and welcome incident queue. */
  public readonly autoPolicy: AutoPolicyService;
  /** V4 项目战斗竖切。 */
  public readonly battle: BattleService;
  /** V5 飞剑传书：消息/会话/回复路由。 */
  public readonly messenger: MessengerService;
  /** V5 剧情导演：预算/时间窗/首周节拍。 */
  public readonly storyDirector: StoryDirectorService;
  /** V5.5 职业系统：影响怪物/技能/任务/专精。 */
  public readonly profession: ProfessionService;
  /** V5.6 任务运行时导演。 */
  public readonly taskRuntimeDirector: TaskRuntimeDirector;
  /** V5.6 每日计划与容量。 */
  public readonly dailyPlanner: DailyPlannerService;
  /** V5.6 项目状态机。 */
  public readonly projectService: ProjectService;
  /** V5.6 目标导演。 */
  public readonly goalDirector: GoalDirectorService;
  /** V5.7 装备/词缀/套装/掉落。 */
  public readonly loot: LootService;
  /** V5.7 疲劳 runtime。 */
  public readonly fatigue: FatigueService;
  /** V5.7 NPC 记忆。 */
  public readonly npcMemory: NpcMemoryService;
  /** V5.7 职业内容深度（任务池/技能池/等级perk）。 */
  public readonly professionContent: ProfessionContentService;
  /** V5.7 周导演（第一周剧情/情境/周目标/周结算/隐藏事件/公司）。 */
  public readonly week: WeekService;
  /** V5.7 项目历史。 */
  public readonly projectHistory: ProjectHistoryService;
  /** V5.7 图鉴。 */
  public readonly codex: CodexService;
  /** V5.8 Burnout 状态机。 */
  public readonly burnout: BurnoutService;
  /** V5.8 公司差异化（民企/外企/国企/大厂宗）。 */
  public readonly company: CompanyService;
  /** V5.8 Offer/换宗门轻系统。 */
  public readonly offer: OfferService;
  /** V5.8 团队管理（L7+）。 */
  public readonly team: TeamService;
  /** V5.8 元成长（CareerJourney/BuildPreset/Milestone/月报）。 */
  public readonly meta: MetaService;
  /** V5.8 声音事件层（graceful no-audio）。 */
  public readonly sound: GameSoundService;
  /** V11-S3：持久化用户设置（音频开关/音量/振动/性能模式）。 */
  public readonly settings: SettingsService;
  /** V12-R1：独立修仙境界系统（派生式状态 + 渡劫突破）。 */
  public readonly realm: RealmService;
  /** V12-R2：五路线天赋成长系统（派生式 + buff 载体）。 */
  public readonly talentTree: TalentTreeService;
  /** V31-T7：统一商店（每日限购/双货币/统一效果通道）。 */
  public readonly shop: ShopService;
  public readonly rewardProvider: RewardProvider;
  public readonly configService: ConfigService;
  /** Shared persistence adapter for the game save and resumable creation draft. */
  public readonly storage: StorageAdapter;
  /** Authoritative V5.9-A new-character creation and old-save backfill workflow. */
  public readonly characterCreation: CharacterCreationService;
  /** V5.9-F-Z 主页面可玩性（今日工作/三目标/行动建议/生活行为）。 */
  public readonly home: HomeService;
  public readonly professionAction: ProfessionActionService;
  /** V6.3 咸鱼式自动推关引擎。 */
  public readonly autoBattle: AutoBattleService;
  /** V6.3 AI点评系统 — 战斗解说员。 */
  public readonly aiCommentator: AiCommentatorService;
  public readonly config = GameConfig;

  public constructor(options: GameContextOptions = {}) {
    this.storage = options.storage ?? new LocalStorageAdapter();
    this.saveService = options.saveService ?? new SaveService(this.storage, undefined, options.clock ?? DEFAULT_CLOCK);
    let saved = options.player ? undefined : this.saveService.load();
    // Board defaults to a standard 4×4 grid for backward compatibility.
    // PC V1 production code should pass `board: null` to disable the merge board.
    if (options.board !== undefined) {
      this.board = options.board;
    } else if (options.boardRows && options.boardColumns) {
      this.board = new MergeBoardClass({ rows: options.boardRows, columns: options.boardColumns });
    } else {
      this.board = new MergeBoardClass();
    }
    this.player = options.player ?? new PlayerData(saved);
    // Restore workers onto the board if board exists and player has saved workers.
    // Invalid worker data (duplicates, out-of-bounds, etc.) causes the entire save to be
    // rejected — the player resets to defaults as a safety measure against corruption.
    if (this.board && this.player.workers.length > 0) {
      try {
        this.board = MergeBoardClass.fromSaveData(this.player.workers, { rows: this.board.rows, columns: this.board.columns });
      } catch {
        // Corrupted worker data — reset to new player defaults
        this.board = new MergeBoardClass({ rows: this.board.rows, columns: this.board.columns });
        this.player = new PlayerData();
      }
    }
    const mergedAchievements = {
      achievements: mergeUniqueById(
        mergeUniqueById(
          (achievementsConfig as import('../services/achievement-service').AchievementBundle).achievements,
          OVERTIME_ACHIEVEMENTS.achievements,
          'achievement',
        ),
        WORKPLACE_ACHIEVEMENTS.achievements,
        'achievement',
      ),
    };
    this.configService = options.configService ?? ConfigService.loadFromJson(workerConfig, economyConfig, gameConfig, careerConfig, sectConfig, talentConfig, careerEventsConfig, kpiConfig, officeConfig, promotionConfig, mergedAchievements, dailyConfig, dailyTasksConfig);
    // 存档 careerLevel 越界（手改/损坏）会让 CareerService.get 抛 Unknown career level，
    // 且 work tick / incomeRate 每秒触发 → 启动即崩溃循环。此处按配置表钳回合法等级。
    if (!this.configService.career.levels.some((item) => item.level === this.player.careerLevel)) {
      console.warn(`[GameContext] careerLevel ${this.player.careerLevel} 不在配置表中，回退为 1`);
      this.player.careerLevel = 1;
    }
    this.economy = new EconomyService(this, {
      mergeRewards: options.economyRewards ?? this.configService.economy.mergeRewards,
    });
    this.cultivation = new CultivationService(this, {
      mergeRewards: options.cultivationRewards ?? this.configService.economy.cultivationRewards ?? [5, 10, 20, 40, 80],
      /* V10.1 移植 gameplay-v2 78115a0：暴击 RNG 走上下文随机源，保证种子确定性 */
      rng: options.randomProvider ? () => options.randomProvider!.next() : undefined,
    });
    this.career = new CareerService(this);
    this.rewardProvider = options.rewardProvider ?? new MockRewardProvider();
    this.mind = new MindService(this, this.rewardProvider);
    this.idle = new IdleService(this, { clock: options.clock });
    this.offline = new OfflineRewardService(this, this.idle);
    this.work = new WorkService(this);
    this.sect = new SectService(this);
    this.talent = new TalentService(this, options.randomProvider ?? undefined);
    this.effects = new EffectService(this);
    this.careerEvents = new CareerEventService(this, { clock: options.careerEventClock ?? options.clock, randomProvider: options.randomProvider });
    this.kpi = new KpiService(this);
    this.promotion = new PromotionService(this, { randomProvider: options.randomProvider, rewardProvider: this.rewardProvider });
    this.office = new OfficeService(this);
    this.achievements = new AchievementService(this, this.configService.achievements);
    this.daily = new DailyService(this, this.configService.daily, { clock: options.clock });
    this.buffs = new BuffService({ clock: options.clock });
    this.dailyTasks = new DailyTaskService(this, this.configService.dailyTasks, { clock: options.clock });
    this.tutorial = new TutorialService(this);
    this.debug = new DebugService(this, options.randomProvider);
    this.tasks = new TaskService(this, { clock: options.clock });
    // V10.2：频控历史持久化——页面重载/跨会话不再重置广告冷却与小时上限。
    this.rewardedAd = new RewardedAdService({ clock: options.clock, storage: this.storage });
    this.idleEfficiency = new IdleEfficiencyService(this);
    this.leaderboard = new LeaderboardService(this);
    this.friends = new FriendsService(this);
    this.craft = new CraftService(this, craftConfig as import('../services/craft-service').CraftConfig, options.randomProvider);
    // ── Gameplay V2 services ──
    this.clockV2 = new GameClockV2({ clock: options.clock, playTimeScale: options.playTimeScale });
    this.clockV2.setDevOffsetMs(this.player.devTimeOffsetMs ?? 0);
    this.randomV2 = options.randomV2 ?? new RandomService();
    this.gameDay = new GameDayService(this, this.clockV2, this.randomV2);
    this.overtime = new OvertimeService(this, this.clockV2, this.gameDay);
    this.workToday = new WorkTodayService(this.player, this.clockV2, this.gameDay);
    this.evidence = new EvidenceService(this);
    this.techDebt = new TechDebtService(this);
    this.responsibility = new ResponsibilityService(this);
    this.incidents = new IncidentService(this);
    this.assignedTasks = new AssignedTaskService(this);
    this.autoPolicy = new AutoPolicyService(this);
    this.battle = new BattleService(this, options.battleRng);
    // ── V5.7 services（loot/fatigue/npcMemory/professionContent 先于 week/codex 构建） ──
    this.loot = new LootService(this);
    this.fatigue = new FatigueService(this);
    this.npcMemory = new NpcMemoryService(this);
    this.professionContent = new ProfessionContentService(this);
    this.week = new WeekService(this);
    this.projectHistory = new ProjectHistoryService(this);
    this.codex = new CodexService(this);
    // ── V5.8 services ──
    this.burnout = new BurnoutService(this);
    this.company = new CompanyService(this);
    this.offer = new OfferService(this);
    this.team = new TeamService(this);
    this.meta = new MetaService(this);
    this.sound = new GameSoundService(this);
    this.settings = new SettingsService(this.storage);
    this.realm = new RealmService(this, realmConfig as import('../services/realm-service').RealmConfig, { clock: options.clock, randomProvider: options.randomProvider });
    this.talentTree = new TalentTreeService(this, talentTreeConfig as import('../services/talent-tree-service').TalentTreeConfig, { clock: options.clock, randomProvider: options.randomProvider });
    this.shop = new ShopService(this, shopConfig as import('../services/shop-service').ShopConfig, { clock: options.clock });
    // 派生式天赋 buff：每次启动按节点等级重施（等价永久生效）
    this.talentTree.applyAllActiveBuffs();
    this.messenger = new MessengerService(this);
    this.storyDirector = new StoryDirectorService(this, this.messenger);
    this.profession = new ProfessionService(this);
    this.taskRuntimeDirector = new TaskRuntimeDirector(this);
    this.dailyPlanner = new DailyPlannerService(this);
    this.projectService = new ProjectService(this);
    this.goalDirector = new GoalDirectorService(this);
    this.innerDemon = new InnerDemonService(this);
    this.v2Economy = new V2EconomyService(this, this.clockV2, this.gameDay, this.innerDemon);
    this.v2Events = new V2EventService(this, this.clockV2, this.gameDay, this.innerDemon, this.randomV2);
    this.v2Items = new V2ItemService(this, this.clockV2, this.gameDay, this.randomV2);
    this.npc = new NpcService(this);
    this.weekend = new WeekendService(this, this.clockV2, this.gameDay, this.innerDemon);
    this.promotionV2 = new PromotionV2Service(this, this.clockV2, this.innerDemon, this.npc);
    this.daySettlement = new DaySettlementService(this, this.clockV2, this.gameDay, this.innerDemon);
    this.characterCreation = new CharacterCreationService(this, this.storage, options.characterSeedProvider);
    // ── V5.9-F-Z 主页面可玩性（依赖齐全，最后构建） ──
    this.home = new HomeService(this);
    this.autoBattle = new AutoBattleService(this);
    this.aiCommentator = new AiCommentatorService(this);
    this.professionAction = new ProfessionActionService(this);
  }

  /** @deprecated No longer used in PC V1 — board is null by default. */
  public syncPlayerWorkers(): void {
    if (this.board) {
      this.player.workers = this.board.toSaveData();
    }
  }
}
