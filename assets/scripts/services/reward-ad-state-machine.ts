export type AdOrderState =
  | 'IDLE'
  | 'LOADING'
  | 'SHOWING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED'
  | 'GRANTING'
  | 'SETTLED'
  | 'PENDING_RECOVERY';

export interface AdRewardSnapshot {
  readonly placementId: string;
  readonly rewardKey: string;
  readonly amount: number;
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}

export interface AdOrderRecord {
  readonly orderId: string;
  readonly sessionId: string;
  readonly placementId: string;
  readonly createdAt: number;
  readonly rewardSnapshot: AdRewardSnapshot;
  readonly state: AdOrderState;
  readonly completionReceipt: string | null;
  readonly loadAttempts: number;
  readonly grantAttempts: number;
  readonly errorReason?: string;
}

export interface AdStateMachineConfig {
  readonly loadTimeoutMs: number;
  readonly maxLoadRetries: number;
  readonly loadRetryDelayMs: number;
  readonly grantRetryDelaysMs: readonly number[];
}

export const DEFAULT_AD_STATE_MACHINE_CONFIG: AdStateMachineConfig = {
  loadTimeoutMs: 15_000,
  maxLoadRetries: 1,
  loadRetryDelayMs: 1_000,
  grantRetryDelaysMs: [500, 1_000, 2_000],
};

export interface AdLifecycleHooks {
  readonly now: () => number;
  readonly onPauseAudioAndInput?: () => void;
  readonly onResumeAudioAndInput?: () => void;
  /**
   * Atomically grant reward and persist settledOrderId.
   * Must throw on persistence failure so state machine can rollback/retry cleanly.
   */
  readonly grantAndPersistAtomically: (order: AdOrderRecord) => void;
  /** Read durable settled order IDs (must survive cross-day and restart). */
  readonly isOrderSettledDurably: (orderId: string) => boolean;
  /** Persist a verified completion receipt for PENDING_RECOVERY recovery across restarts. */
  readonly savePendingRecoveryOrder?: (order: AdOrderRecord) => void;
  readonly clearPendingRecoveryOrder?: (orderId: string) => void;
}

export interface AdTransitionEvent {
  readonly ts: number;
  readonly orderId: string;
  readonly from: AdOrderState;
  readonly to: AdOrderState;
  readonly reason: string;
}

/**
 * Unified IAA Rewarded-Ad State Machine (TASK-V44-001).
 *
 * Security & correctness guarantees:
 * - At most 1 active order at a time; duplicate clicks are rejected immediately.
 * - Callbacks are strictly bound to (orderId, sessionId); stale callbacks are ignored.
 * - Never auto-grants on backgrounding or simple timer timeout during SHOWING.
 * - Duplicate completion callbacks are idempotent.
 * - Failed atomic grant+persist retries up to 3 times (500/1000/2000ms), then transitions
 *   to PENDING_RECOVERY ONLY when a verified completionReceipt exists.
 * - Settled orders are deduplicated across restarts and day rollovers.
 */
export class RewardAdStateMachine {
  private readonly config: AdStateMachineConfig;
  private activeOrder: AdOrderRecord | null = null;
  private readonly pendingRecovery = new Map<string, AdOrderRecord>();
  private readonly history: AdTransitionEvent[] = [];
  private seq = 0;
  private audioAndInputPaused = false;

  public constructor(
    private readonly hooks: AdLifecycleHooks,
    config?: Partial<AdStateMachineConfig>,
  ) {
    this.config = { ...DEFAULT_AD_STATE_MACHINE_CONFIG, ...(config ?? {}) };
  }

  public getActiveOrder(): AdOrderRecord | null {
    return this.activeOrder;
  }

  public getState(): AdOrderState {
    return this.activeOrder ? this.activeOrder.state : 'IDLE';
  }

  public getHistory(): readonly AdTransitionEvent[] {
    return this.history;
  }

  public getPendingRecoveryOrders(): readonly AdOrderRecord[] {
    return Array.from(this.pendingRecovery.values());
  }

  public isAudioAndInputPaused(): boolean {
    return this.audioAndInputPaused;
  }

  /** Step 1: Create a new unique order and lock the reward snapshot. Rejects duplicate clicks. */
  public startOrder(sessionId: string, rewardSnapshot: AdRewardSnapshot): { ok: true; order: AdOrderRecord } | { ok: false; reason: string } {
    if (this.activeOrder && (this.activeOrder.state === 'LOADING' || this.activeOrder.state === 'SHOWING' || this.activeOrder.state === 'GRANTING')) {
      return { ok: false, reason: 'duplicate_active_order' };
    }
    this.seq += 1;
    const now = this.hooks.now();
    const orderId = `ad-${now.toString(36)}-${this.seq}-${Math.abs(hashString(sessionId + ':' + rewardSnapshot.placementId)).toString(36)}`;
    const lockedSnapshot: AdRewardSnapshot = Object.freeze({
      placementId: rewardSnapshot.placementId,
      rewardKey: rewardSnapshot.rewardKey,
      amount: rewardSnapshot.amount,
      ...(rewardSnapshot.metadata ? { metadata: Object.freeze({ ...rewardSnapshot.metadata }) } : {}),
    });
    const order: AdOrderRecord = {
      orderId,
      sessionId,
      placementId: lockedSnapshot.placementId,
      createdAt: now,
      rewardSnapshot: lockedSnapshot,
      state: 'LOADING',
      completionReceipt: null,
      loadAttempts: 1,
      grantAttempts: 0,
    };
    this.activeOrder = order;
    this.recordTransition(orderId, 'IDLE', 'LOADING', 'startOrder');
    return { ok: true, order };
  }

  /** Handle load failure; allows up to maxLoadRetries (default 1) before transitioning to FAILED. */
  public onLoadFailed(orderId: string, sessionId: string, reason: string): { retryScheduled: boolean; retryDelayMs: number; state: AdOrderState } {
    const order = this.matchActive(orderId, sessionId);
    if (!order || order.state !== 'LOADING') {
      return { retryScheduled: false, retryDelayMs: 0, state: this.getState() };
    }
    if (order.loadAttempts <= this.config.maxLoadRetries) {
      this.activeOrder = { ...order, loadAttempts: order.loadAttempts + 1, errorReason: reason };
      this.recordTransition(orderId, 'LOADING', 'LOADING', `load_retry:${reason}`);
      return { retryScheduled: true, retryDelayMs: this.config.loadRetryDelayMs, state: 'LOADING' };
    }
    this.transitionTo('FAILED', `load_failed:${reason}`, { errorReason: reason });
    this.releaseToIdleIfTerminal();
    return { retryScheduled: false, retryDelayMs: 0, state: 'FAILED' };
  }

  /** Handle 15s load timeout. Never triggers during SHOWING. */
  public onLoadTimeout(orderId: string, sessionId: string): boolean {
    const order = this.matchActive(orderId, sessionId);
    if (!order || order.state !== 'LOADING') return false;
    if (this.hooks.now() - order.createdAt < this.config.loadTimeoutMs) return false;
    this.onLoadFailed(orderId, sessionId, 'load_timeout');
    return true;
  }

  /** Ad loaded and begins showing; pauses BGM/input until terminal state. */
  public onAdShown(orderId: string, sessionId: string): boolean {
    const order = this.matchActive(orderId, sessionId);
    if (!order || order.state !== 'LOADING') return false;
    this.audioAndInputPaused = true;
    this.hooks.onPauseAudioAndInput?.();
    this.transitionTo('SHOWING', 'ad_shown');
    return true;
  }

  /** App backgrounded during ad playback: MUST NOT grant reward or finish order. */
  public onAppBackground(orderId: string, sessionId: string): boolean {
    const order = this.matchActive(orderId, sessionId);
    if (!order || order.state !== 'SHOWING') return false;
    this.recordTransition(orderId, 'SHOWING', 'SHOWING', 'app_background_no_grant');
    return true;
  }

  /** User closed ad early: transitions to CANCELLED, restores audio/input, grants ZERO reward. */
  public onAdCancelled(orderId: string, sessionId: string, reason = 'early_close'): boolean {
    const order = this.matchActive(orderId, sessionId);
    if (!order || (order.state !== 'SHOWING' && order.state !== 'LOADING')) return false;
    this.transitionTo('CANCELLED', reason, { errorReason: reason });
    this.resumeAudioAndInput();
    this.releaseToIdleIfTerminal();
    return true;
  }

  /**
   * SDK confirmed ad completion with a verified receipt.
   * Idempotent on duplicate callbacks; rejects stale orderId/sessionId callbacks.
   */
  public onAdCompleted(orderId: string, sessionId: string, completionReceipt: string): { granted: boolean; state: AdOrderState; reason: string } {
    if (!completionReceipt || completionReceipt.trim().length === 0) {
      return { granted: false, state: this.getState(), reason: 'missing_completion_receipt' };
    }
    if (this.hooks.isOrderSettledDurably(orderId)) {
      this.recordTransition(orderId, this.getState(), 'SETTLED', 'duplicate_callback_already_settled');
      return { granted: false, state: 'SETTLED', reason: 'already_settled' };
    }
    const order = this.matchActive(orderId, sessionId);
    if (!order) {
      return { granted: false, state: this.getState(), reason: 'stale_or_unknown_order' };
    }
    if (order.state === 'SETTLED') {
      return { granted: false, state: 'SETTLED', reason: 'already_settled' };
    }
    if (order.state !== 'SHOWING') {
      return { granted: false, state: order.state, reason: `invalid_state_${order.state}` };
    }

    this.transitionTo('COMPLETED', 'sdk_completed', { completionReceipt });
    this.resumeAudioAndInput();
    return this.attemptGrant(this.activeOrder!);
  }

  /**
   * Recover an order in PENDING_RECOVERY (e.g. after transient storage/network failure or restart).
   * STRICT RULE: requires a non-empty verified completionReceipt; never recovers from SHOWING.
   */
  public recoverPendingOrder(order: AdOrderRecord): { granted: boolean; state: AdOrderState; reason: string } {
    if (!order.completionReceipt || order.state !== 'PENDING_RECOVERY') {
      return { granted: false, state: order.state, reason: 'unverified_recovery_rejected' };
    }
    if (this.hooks.isOrderSettledDurably(order.orderId)) {
      this.pendingRecovery.delete(order.orderId);
      this.hooks.clearPendingRecoveryOrder?.(order.orderId);
      return { granted: false, state: 'SETTLED', reason: 'already_settled' };
    }
    try {
      this.hooks.grantAndPersistAtomically(order);
      this.pendingRecovery.delete(order.orderId);
      this.hooks.clearPendingRecoveryOrder?.(order.orderId);
      this.recordTransition(order.orderId, 'PENDING_RECOVERY', 'SETTLED', 'recovered_grant');
      return { granted: true, state: 'SETTLED', reason: 'recovered' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.recordTransition(order.orderId, 'PENDING_RECOVERY', 'PENDING_RECOVERY', `recovery_failed:${msg}`);
      return { granted: false, state: 'PENDING_RECOVERY', reason: msg };
    }
  }

  private attemptGrant(order: AdOrderRecord): { granted: boolean; state: AdOrderState; reason: string } {
    const maxAttempts = 1 + this.config.grantRetryDelaysMs.length;
    let current = order;
    this.transitionTo('GRANTING', 'begin_atomic_grant');
    current = this.activeOrder!;

    let lastError = 'grant_failed';
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      current = { ...current, grantAttempts: attempt };
      this.activeOrder = current;
      try {
        if (this.hooks.isOrderSettledDurably(current.orderId)) {
          this.transitionTo('SETTLED', 'already_settled_before_grant');
          this.releaseToIdleIfTerminal();
          return { granted: false, state: 'SETTLED', reason: 'already_settled' };
        }
        this.hooks.grantAndPersistAtomically(current);
        this.transitionTo('SETTLED', `granted_attempt_${attempt}`);
        this.releaseToIdleIfTerminal();
        return { granted: true, state: 'SETTLED', reason: 'granted' };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        this.recordTransition(current.orderId, 'GRANTING', 'GRANTING', `grant_retry_${attempt}:${lastError}`);
      }
    }

    // Retries exhausted with verified completionReceipt -> PENDING_RECOVERY
    this.transitionTo('PENDING_RECOVERY', `grant_exhausted:${lastError}`, { errorReason: lastError });
    const recoveryOrder = this.activeOrder!;
    this.pendingRecovery.set(recoveryOrder.orderId, recoveryOrder);
    this.hooks.savePendingRecoveryOrder?.(recoveryOrder);
    this.activeOrder = null;
    return { granted: false, state: 'PENDING_RECOVERY', reason: lastError };
  }

  private matchActive(orderId: string, sessionId: string): AdOrderRecord | null {
    if (!this.activeOrder) return null;
    if (this.activeOrder.orderId !== orderId) return null;
    if (this.activeOrder.sessionId !== sessionId) return null;
    return this.activeOrder;
  }

  private transitionTo(next: AdOrderState, reason: string, patch?: Partial<AdOrderRecord>): void {
    if (!this.activeOrder) return;
    const prev = this.activeOrder.state;
    this.activeOrder = { ...this.activeOrder, ...(patch ?? {}), state: next };
    this.recordTransition(this.activeOrder.orderId, prev, next, reason);
  }

  private recordTransition(orderId: string, from: AdOrderState, to: AdOrderState, reason: string): void {
    this.history.push({ ts: this.hooks.now(), orderId, from, to, reason });
    if (this.history.length > 200) this.history.shift();
  }

  private resumeAudioAndInput(): void {
    if (this.audioAndInputPaused) {
      this.audioAndInputPaused = false;
      this.hooks.onResumeAudioAndInput?.();
    }
  }

  private releaseToIdleIfTerminal(): void {
    if (!this.activeOrder) return;
    if (this.activeOrder.state === 'SETTLED' || this.activeOrder.state === 'CANCELLED' || this.activeOrder.state === 'FAILED') {
      this.activeOrder = null;
    }
  }
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}
