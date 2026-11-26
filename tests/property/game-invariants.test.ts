import assert from 'node:assert/strict';

import { FakeClock } from '../../assets/scripts/core/clock';
import { GameContext } from '../../assets/scripts/core/game-context';
import { MemoryStorageAdapter } from '../../assets/scripts/services/storage-adapter';
import { SaveService } from '../../assets/scripts/services/save-service';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertInvariants(
  ctx: GameContext,
  prevCareerLevel: number,
  seed: number,
  step: number,
  history: string[],
): void {
  const p = ctx.player;
  const failCtx = `seed=${seed} step=${step} recent=${history.slice(-8).join(' -> ')}`;

  assert.ok(Number.isFinite(p.salary) && p.salary >= 0, `salary invariant violated (${p.salary}): ${failCtx}`);
  assert.ok(Number.isFinite(p.cultivationExp) && p.cultivationExp >= 0, `cultivationExp invariant violated (${p.cultivationExp}): ${failCtx}`);
  assert.ok(Number.isFinite(p.spiritStones) && p.spiritStones >= 0, `spiritStones invariant violated (${p.spiritStones}): ${failCtx}`);
  assert.ok(Number.isFinite(p.performance) && p.performance >= 0, `performance invariant violated (${p.performance}): ${failCtx}`);
  assert.ok(Number.isFinite(p.mind) && p.mind >= 0 && p.mind <= p.maxMind + 1, `mind invariant violated (${p.mind}/${p.maxMind}): ${failCtx}`);
  assert.ok(Number.isInteger(p.careerLevel) && p.careerLevel >= 1, `careerLevel invariant violated (${p.careerLevel}): ${failCtx}`);
  assert.ok(p.careerLevel >= prevCareerLevel, `careerLevel regressed ${prevCareerLevel} -> ${p.careerLevel}: ${failCtx}`);

  // Alchemy / Craft queue bounds (if initialized)
  const queue = ctx.craft.getQueue ? ctx.craft.getQueue() : [];
  assert.ok(Array.isArray(queue) && queue.length <= 20, `craft queue out of bounds (${queue.length}): ${failCtx}`);
}

function runSeed(seed: number, steps: number): void {
  const rng = mulberry32(seed);
  const startMs = Date.UTC(2026, 10, 2, 9, 0, 0);
  const clock = new FakeClock(startMs);
  const storage = new MemoryStorageAdapter();
  const ctx = new GameContext({ storage, clock });
  const history: string[] = [];
  let prevCareerLevel = ctx.player.careerLevel;
  let offlineSeq = 0;

  for (let step = 0; step < steps; step += 1) {
    const roll = rng();
    if (roll < 0.25) {
      // Work / Fishing mode tick
      const mode = rng() < 0.65 ? 'WORK' : 'FISHING';
      try { ctx.work.setMode(mode); } catch { /* ignore */ }
      const dtSec = 10 + Math.floor(rng() * 120);
      clock.advance(dtSec * 1000);
      try { ctx.work.tick(dtSec); } catch { /* ignore */ }
      history.push(`${mode}:${dtSec}s`);
    } else if (roll < 0.42) {
      // Cultivate
      try { ctx.cultivation.cultivate(); } catch { /* cooldown / mind */ }
      history.push('cultivate');
    } else if (roll < 0.56) {
      // Daily tasks refresh + idempotent claim
      try {
        ctx.dailyTasks.refresh();
        const prog = ctx.dailyTasks.getProgress();
        const claimable = prog.find((t) => t.completed && !t.claimed);
        if (claimable) {
          ctx.dailyTasks.claim(claimable.taskId);
          const salaryAfter = ctx.player.salary;
          const cultAfter = ctx.player.cultivationExp;
          let threw = false;
          try { ctx.dailyTasks.claim(claimable.taskId); } catch { threw = true; }
          assert.ok(
            threw || (ctx.player.salary === salaryAfter && ctx.player.cultivationExp === cultAfter),
            `Duplicate daily claim granted reward on seed=${seed} step=${step}`,
          );
        }
      } catch { /* ignore */ }
      history.push('daily');
    } else if (roll < 0.68) {
      // Offline settlement idempotency
      offlineSeq += 1;
      const awaySec = 60 + Math.floor(rng() * 3600);
      clock.advance(awaySec * 1000);
      const settlementId = `prop-off-${seed}-${offlineSeq}`;
      try {
        ctx.offline.claimNormal(settlementId);
        const salaryAfter = ctx.player.salary;
        const stonesAfter = ctx.player.spiritStones;
        let dupThrew = false;
        try { ctx.offline.claimNormal(settlementId); } catch { dupThrew = true; }
        assert.ok(dupThrew, `Duplicate offline claimNormal must throw (seed=${seed} step=${step})`);
        assert.equal(ctx.player.salary, salaryAfter, `Duplicate offline settle changed salary (seed=${seed})`);
        assert.equal(ctx.player.spiritStones, stonesAfter, `Duplicate offline settle changed spiritStones (seed=${seed})`);
      } catch (e) {
        if (e instanceof assert.AssertionError) throw e;
      }
      history.push(`offline:${awaySec}s`);
    } else if (roll < 0.78) {
      // Promotion attempt (must fail cleanly if ineligible, never corrupt resources)
      const salaryBefore = ctx.player.salary;
      try { ctx.promotion.promote('standard'); } catch {
        assert.equal(ctx.player.salary, salaryBefore, `Failed promotion mutated salary (seed=${seed} step=${step})`);
      }
      history.push('promote');
    } else if (roll < 0.88) {
      // Day rollover + refresh idempotency
      clock.advance(86_400_000);
      try {
        ctx.dailyTasks.refresh();
        const count1 = ctx.player.dailyTasks.length;
        const secondRefresh = ctx.dailyTasks.refresh();
        assert.equal(secondRefresh, false, `Same-day second refresh should be idempotent (seed=${seed} step=${step})`);
        assert.equal(ctx.player.dailyTasks.length, count1);
      } catch (e) {
        if (e instanceof assert.AssertionError) throw e;
      }
      history.push('rollover');
    } else {
      // Save/load round-trip fidelity
      ctx.saveService.save(ctx.player);
      const loader = new SaveService(storage);
      const loaded = loader.load();
      assert.equal(loaded.salary, ctx.player.salary, `Save round-trip salary mismatch (seed=${seed} step=${step})`);
      assert.equal(loaded.cultivationExp, ctx.player.cultivationExp, `Save round-trip cultivation mismatch (seed=${seed} step=${step})`);
      assert.equal(loaded.spiritStones, ctx.player.spiritStones, `Save round-trip spiritStones mismatch (seed=${seed} step=${step})`);
      assert.equal(loaded.careerLevel, ctx.player.careerLevel, `Save round-trip careerLevel mismatch (seed=${seed} step=${step})`);
      history.push('save-roundtrip');
    }

    assertInvariants(ctx, prevCareerLevel, seed, step, history);
    prevCareerLevel = ctx.player.careerLevel;
  }
}

const seedCount = Math.max(1, Number(process.env.PROPERTY_SEEDS ?? 20) || 20);
const stepsPerSeed = Math.max(10, Number(process.env.PROPERTY_STEPS ?? 500) || 500);

for (let i = 0; i < seedCount; i += 1) {
  runSeed(20261126 + i * 7919, stepsPerSeed);
}

console.log(`game-invariants.test.ts PASS (${seedCount} seeds × ${stepsPerSeed} steps = ${seedCount * stepsPerSeed} invariant checks, 0 failures)`);
