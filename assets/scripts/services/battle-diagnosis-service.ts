import type { GoalActionType } from './next-goal-advisor-service';

export type BattleEndReason = 'DEFEAT_HP' | 'DEFEAT_TIMEOUT' | 'QUIT' | 'DISCONNECT' | 'ERROR';

export type DiagnosisCauseCode =
  | 'NON_COMBAT_EXIT'
  | 'LOW_MIND'
  | 'LOW_SURVIVAL'
  | 'LOW_DPS'
  | 'MECHANIC_MISMATCH'
  | 'REALM_READY'
  | 'EQUIPMENT_UPGRADE'
  | 'ALCHEMY_BUFF'
  | 'TALENT_UPGRADE'
  | 'FALLBACK';

export type DiagnosisConfidence = 'HIGH' | 'MEDIUM' | 'LOW';

export interface BattleDiagnosisThresholds {
  readonly lowMindRatio: number;
  readonly severePowerGapRatio: number;
  readonly mildPowerGapRatio: number;
  readonly lowDpsBossHpRatio: number;
  readonly lowSurvivalTurnRatio: number;
  readonly closeCallBossHpRatio: number;
  readonly consecutiveFailWarn: number;
  readonly consecutiveFailDeep: number;
}

export const DEFAULT_BATTLE_DIAGNOSIS_THRESHOLDS: BattleDiagnosisThresholds = {
  lowMindRatio: 0.3,
  severePowerGapRatio: 0.7,
  mildPowerGapRatio: 0.9,
  lowDpsBossHpRatio: 0.3,
  lowSurvivalTurnRatio: 0.3,
  closeCallBossHpRatio: 0.1,
  consecutiveFailWarn: 3,
  consecutiveFailDeep: 5,
};

export interface BattleDiagnosisInput {
  readonly bossName?: string;
  readonly endReason: BattleEndReason;
  readonly bossRemainingHpRatio?: number; // 0..1
  readonly turnsElapsed?: number;
  readonly maxTurns?: number;
  readonly playerPower?: number;
  readonly recommendedPower?: number;
  readonly mind?: number;
  readonly maxMind?: number;
  readonly mindImpactedBattle?: boolean;
  readonly mechanicMismatchHint?: string;
  readonly consecutiveFailsOnBoss?: number;
  // Current player actionability flags (only used to gate whether a recommendation is actionable)
  readonly canRealmBreakthrough?: boolean;
  readonly canUpgradeEquipment?: boolean;
  readonly canUseOrCraftPill?: boolean;
  readonly canUpgradeTalent?: boolean;
  readonly canAdjustDeck?: boolean;
}

export interface DiagnosisSuggestion {
  readonly causeCode: DiagnosisCauseCode;
  readonly title: string;
  readonly detail: string;
  readonly actionLabel: string;
  readonly actionType: GoalActionType;
  readonly targetSystem: string;
  readonly actionable: boolean;
}

export interface BattleDiagnosisResult {
  readonly bossName: string;
  readonly bossRemainingHpPct: number | null;
  readonly confidence: DiagnosisConfidence;
  readonly isCloseCall: boolean;
  readonly streakLevel: 'NONE' | 'WARN' | 'DEEP';
  readonly primary: DiagnosisSuggestion;
  readonly alternatives: readonly DiagnosisSuggestion[];
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/**
 * Pure, read-only Boss defeat diagnosis service (TASK-V45-001).
 * Uses actual combat snapshot evidence first, degrades confidence when evidence is sparse,
 * never misattributes quits/disconnects/errors to power gap, and shares GoalActionType routing.
 */
export class BattleDiagnosisService {
  private readonly thresholds: BattleDiagnosisThresholds;

  public constructor(thresholds?: Partial<BattleDiagnosisThresholds>) {
    this.thresholds = { ...DEFAULT_BATTLE_DIAGNOSIS_THRESHOLDS, ...(thresholds ?? {}) };
  }

  public diagnose(input: BattleDiagnosisInput): BattleDiagnosisResult {
    const bossName = input.bossName || '当前 Boss';
    const hasHpEvidence = typeof input.bossRemainingHpRatio === 'number' && Number.isFinite(input.bossRemainingHpRatio);
    const hasTurnEvidence = typeof input.turnsElapsed === 'number' && typeof input.maxTurns === 'number' && input.maxTurns > 0;
    const bossHpRatio = hasHpEvidence ? clamp01(input.bossRemainingHpRatio!) : null;
    const bossRemainingHpPct = bossHpRatio !== null ? Math.round(bossHpRatio * 100) : null;
    const isCloseCall = bossHpRatio !== null && bossHpRatio <= this.thresholds.closeCallBossHpRatio;

    const fails = Math.max(0, input.consecutiveFailsOnBoss ?? 0);
    const streakLevel: 'NONE' | 'WARN' | 'DEEP' =
      fails >= this.thresholds.consecutiveFailDeep ? 'DEEP'
        : fails >= this.thresholds.consecutiveFailWarn ? 'WARN'
          : 'NONE';

    // Non-combat exit MUST NOT be misattributed to insufficient power
    if (input.endReason === 'QUIT' || input.endReason === 'DISCONNECT' || input.endReason === 'ERROR') {
      const labelMap: Record<'QUIT' | 'DISCONNECT' | 'ERROR', string> = {
        QUIT: '你主动撤出了本次战斗，不计为战力短板。',
        DISCONNECT: '战斗因网络波动中断，恢复连接后可直接再战。',
        ERROR: '战斗过程发生异常中断，已保留当前状态，可直接重新挑战。',
      };
      return {
        bossName,
        bossRemainingHpPct,
        confidence: 'HIGH',
        isCloseCall: false,
        streakLevel: 'NONE',
        primary: {
          causeCode: 'NON_COMBAT_EXIT',
          title: '非战力原因中断',
          detail: labelMap[input.endReason],
          actionLabel: '重新挑战',
          actionType: 'CHALLENGE_BOSS',
          targetSystem: 'battle',
          actionable: true,
        },
        alternatives: [],
      };
    }

    const confidence: DiagnosisConfidence = hasHpEvidence && hasTurnEvidence ? 'HIGH'
      : (hasHpEvidence || hasTurnEvidence) ? 'MEDIUM'
        : 'LOW';

    const candidates: Array<DiagnosisSuggestion & { weight: number; hard?: boolean }> = [];

    // P0: Low mind / abnormal state (hard priority ONLY when it impacted the battle)
    const maxMind = Math.max(1, input.maxMind ?? 100);
    const mindRatio = typeof input.mind === 'number' && Number.isFinite(input.mind) ? clamp01(input.mind / maxMind) : 1;
    if (mindRatio < this.thresholds.lowMindRatio && input.mindImpactedBattle !== false) {
      candidates.push({
        causeCode: 'LOW_MIND',
        title: '道心过低影响发挥',
        detail: `当前道心仅 ${Math.round(mindRatio * 100)}%，先摸鱼或服丹稳住道心再战。`,
        actionLabel: '恢复道心',
        actionType: 'ROUTINE_PROGRESS',
        targetSystem: 'cultivation',
        actionable: true,
        weight: 1000,
        hard: true,
      });
    }

    // P1: Low survival (died within first 30% of max turns)
    if (input.endReason === 'DEFEAT_HP' && hasTurnEvidence && input.turnsElapsed! / input.maxTurns! <= this.thresholds.lowSurvivalTurnRatio) {
      const canDef = input.canUpgradeEquipment !== false;
      candidates.push({
        causeCode: 'LOW_SURVIVAL',
        title: '生存能力不足',
        detail: `你在第 ${input.turnsElapsed} 回合耗尽生命，建议优先强化防御装备或携带恢复丹药。`,
        actionLabel: canDef ? '前往强化' : '准备丹药',
        actionType: canDef ? 'UPGRADE_GROWTH' : 'CLAIM_REWARD',
        targetSystem: canDef ? 'equipment' : 'alchemy',
        actionable: canDef || !!input.canUseOrCraftPill,
        weight: 900,
      });
    }

    // P2: Low DPS (timeout with boss HP >= 30% OR severe power gap)
    const powerRatio = (input.playerPower && input.recommendedPower && input.recommendedPower > 0)
      ? input.playerPower / input.recommendedPower
      : null;
    const isLowDps =
      (input.endReason === 'DEFEAT_TIMEOUT' && bossHpRatio !== null && bossHpRatio >= this.thresholds.lowDpsBossHpRatio) ||
      (powerRatio !== null && powerRatio < this.thresholds.severePowerGapRatio);
    if (isLowDps) {
      candidates.push({
        causeCode: 'LOW_DPS',
        title: '输出能力不足',
        detail: bossRemainingHpPct !== null
          ? `战斗结束时 Boss 仍剩 ${bossRemainingHpPct}% 生命，建议强化武器或提升攻击属性。`
          : '当前整体输出偏低，建议先强化攻击装备后再战。',
        actionLabel: '强化输出',
        actionType: 'UPGRADE_GROWTH',
        targetSystem: 'equipment',
        actionable: input.canUpgradeEquipment !== false,
        weight: 850,
      });
    }

    // P3: Deck / Boss mechanic mismatch
    if (input.mechanicMismatchHint || (isCloseCall && input.canAdjustDeck !== false)) {
      candidates.push({
        causeCode: 'MECHANIC_MISMATCH',
        title: isCloseCall ? '险些通关 · 微调策略即可' : '卡组与 Boss 机制不匹配',
        detail: input.mechanicMismatchHint
          ? input.mechanicMismatchHint
          : `Boss 仅剩 ${bossRemainingHpPct}% 生命，微调卡组顺序或克制卡牌即可拿下。`,
        actionLabel: '调整卡组',
        actionType: 'CHALLENGE_BOSS',
        targetSystem: 'battle',
        actionable: input.canAdjustDeck !== false,
        weight: isCloseCall ? 820 : 800,
      });
    }

    // P4: Realm breakthrough ready
    if (input.canRealmBreakthrough) {
      candidates.push({
        causeCode: 'REALM_READY',
        title: '境界已可突破',
        detail: '当前修为已满足渡劫条件，突破境界后基础属性将显著抬升。',
        actionLabel: '前往突破',
        actionType: 'REALM_BREAKTHROUGH',
        targetSystem: 'realm',
        actionable: true,
        weight: 760,
      });
    }

    // P5: Equipment upgrade actionable
    if (input.canUpgradeEquipment) {
      candidates.push({
        causeCode: 'EQUIPMENT_UPGRADE',
        title: '装备存在可强化项',
        detail: '当前有可直接强化的装备，提升战力后再战更稳妥。',
        actionLabel: '强化装备',
        actionType: 'UPGRADE_GROWTH',
        targetSystem: 'equipment',
        actionable: true,
        weight: powerRatio !== null && powerRatio < this.thresholds.mildPowerGapRatio ? 740 : 700,
      });
    }

    // P6: Alchemy / pill buff actionable
    if (input.canUseOrCraftPill) {
      candidates.push({
        causeCode: 'ALCHEMY_BUFF',
        title: '可服用战前增益丹药',
        detail: '炼丹或服用增益/恢复类丹药可补足续航与爆发。',
        actionLabel: '前往炼丹',
        actionType: 'CLAIM_REWARD',
        targetSystem: 'alchemy',
        actionable: true,
        weight: 660,
      });
    }

    // P7: Talent upgrade actionable
    if (input.canUpgradeTalent) {
      candidates.push({
        causeCode: 'TALENT_UPGRADE',
        title: '尚有未分配天赋点',
        detail: '点亮流派天赋节点可强化暴击、续航或卡牌联动。',
        actionLabel: '分配天赋',
        actionType: 'UPGRADE_GROWTH',
        targetSystem: 'talent',
        actionable: true,
        weight: 620,
      });
    }

    // P8: Fallback (never fabricates unverified battle weaknesses)
    candidates.push({
      causeCode: 'FALLBACK',
      title: confidence === 'LOW' ? '战斗记录不足 · 建议稳步养成' : '常规积累后再战',
      detail: confidence === 'LOW'
        ? '本次战斗数据不完整，建议先积累修为与工资强化基础属性后再试。'
        : '继续打工修炼积累资源，提升基础属性与卡组强度后即可突破。',
      actionLabel: '继续修炼',
      actionType: 'ROUTINE_PROGRESS',
      targetSystem: 'cultivation',
      actionable: true,
      weight: 100,
    });

    // Only keep actionable suggestions, sort hard priority first then weight DESC
    const actionable = candidates.filter((c) => c.actionable);
    actionable.sort((a, b) => {
      if (!!b.hard !== !!a.hard) return b.hard ? 1 : -1;
      return b.weight - a.weight;
    });

    const deduped: DiagnosisSuggestion[] = [];
    const seen = new Set<DiagnosisCauseCode>();
    for (const c of actionable) {
      if (seen.has(c.causeCode)) continue;
      seen.add(c.causeCode);
      deduped.push({
        causeCode: c.causeCode,
        title: c.title,
        detail: c.detail,
        actionLabel: c.actionLabel,
        actionType: c.actionType,
        targetSystem: c.targetSystem,
        actionable: c.actionable,
      });
    }

    return {
      bossName,
      bossRemainingHpPct,
      confidence,
      isCloseCall,
      streakLevel,
      primary: deduped[0],
      alternatives: deduped.slice(1, 3),
    };
  }
}
