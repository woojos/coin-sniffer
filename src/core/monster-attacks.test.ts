import { describe, expect, it } from 'vitest';
import { MINER_TUNING, MONSTER_TUNING } from '../data/tuning';
import { createRun, type Level, type Monster, type MonsterKind, type Run, type Tile } from './run';
import { walkTo } from './testing/walk';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** The first Monster of a kind on the Run's current Level. */
const firstOf = (run: Run, kind: MonsterKind): Monster | undefined =>
  run.state().monsters.find((m) => m.kind === kind);

/**
 * A walkable tile in the Monster's Room a few tiles away from it, so walking there wakes it
 * without walking into it.
 */
function standoff(monster: Monster, level: Level): Tile {
  const room = level.rooms[monster.room]!;
  const x = Math.floor(monster.x);
  const y = Math.floor(monster.y);
  const candidates = [
    { x: x + 4, y },
    { x: x - 4, y },
    { x, y: y + 4 },
    { x, y: y - 4 },
  ];
  const tile = candidates.find(
    (t) => t.x >= room.x && t.x < room.x + room.width && t.y >= room.y && t.y < room.y + room.height,
  );
  if (!tile) throw new Error('No standoff tile');
  return tile;
}

/** Runs the game in short frames until `done` is true, and returns whether it got there. */
function runUntil(run: Run, frames: number, frameMs: number, done: () => boolean): boolean {
  for (let i = 0; i < frames; i++) {
    if (done()) return true;
    run.update({ direction: null }, frameMs);
  }
  return done();
}

/** Checks that no further damage lands while the invulnerability window is still open. */
function expectSafeWhileInvulnerable(run: Run): void {
  const life = run.state().life;
  while (run.state().invulnerableMs > 20) run.update({ direction: null }, 5);
  expect(run.state().life).toBe(life);
}

describe('Spitter shots', () => {
  it('fire at the Miner, deal the Spitter damage and start the invulnerability window', () => {
    for (const seed of SEEDS) {
      const run = createRun({ seed, startLevel: 2 });
      const spitter = firstOf(run, 'spitter');
      if (!spitter) continue;
      walkTo(run, standoff(spitter, run.state().level));

      let sawShot = false;
      let hit: { damage: number; invulnerableMs: number } | null = null;
      let previous = { life: run.state().life, shots: new Set(run.state().shots.map((s) => s.id)) };
      for (let i = 0; i < 500 && !hit; i++) {
        run.update({ direction: null }, 16);
        const state = run.state();
        const shots = new Set(state.shots.map((s) => s.id));
        if (shots.size > 0) sawShot = true;
        const aShotSpent = [...previous.shots].some((id) => !shots.has(id));
        if (aShotSpent && state.life < previous.life) {
          hit = { damage: previous.life - state.life, invulnerableMs: state.invulnerableMs };
        }
        previous = { life: state.life, shots };
      }
      if (!hit) continue;

      expect(sawShot).toBe(true);
      expect(hit.damage).toBe(spitter.damage);
      expect(hit.invulnerableMs).toBeGreaterThan(MINER_TUNING.invulnerabilityMs - 20);
      expectSafeWhileInvulnerable(run);
      return;
    }
    throw new Error('No Spitter shot hit the Miner');
  });

  it('shoots only once the Miner is in range', () => {
    for (const seed of SEEDS) {
      const run = createRun({ seed, startLevel: 2 });
      const spitter = firstOf(run, 'spitter');
      if (!spitter) continue;
      // Stay in the start Room, where no Monster ever stands.
      expect(runUntil(run, 100, 16, () => run.state().shots.length > 0)).toBe(false);
      walkTo(run, standoff(spitter, run.state().level));
      if (runUntil(run, 300, 16, () => run.state().shots.length > 0)) return;
    }
    throw new Error('No Spitter fired once the Miner was in range');
  });
});

describe('Charger dashes', () => {
  it('dash at the Miner, deal the Charger damage and start the invulnerability window', () => {
    for (const seed of SEEDS) {
      const run = createRun({ seed, startLevel: 3 });
      const charger = firstOf(run, 'charger');
      if (!charger) continue;
      walkTo(run, standoff(charger, run.state().level));

      let sawDash = false;
      let dashedRecently = 0;
      let hit: { damage: number; invulnerableMs: number } | null = null;
      let previousLife = run.state().life;
      const contact = (MONSTER_TUNING.charger.size + MINER_TUNING.size) / 2;
      for (let i = 0; i < 800 && !hit; i++) {
        run.update({ direction: null }, 16);
        const state = run.state();
        const now = state.monsters.find((m) => m.id === charger.id);
        if (now?.dash) {
          sawDash = true;
          dashedRecently = 8;
        } else {
          dashedRecently = Math.max(0, dashedRecently - 1);
        }
        const touching =
          now !== undefined &&
          Math.abs(state.miner.x - now.x) < contact + 0.01 &&
          Math.abs(state.miner.y - now.y) < contact + 0.01;
        if (state.life < previousLife && dashedRecently > 0 && touching) {
          hit = { damage: previousLife - state.life, invulnerableMs: state.invulnerableMs };
        }
        previousLife = state.life;
      }
      if (!hit) continue;

      expect(sawDash).toBe(true);
      expect(hit.damage).toBe(charger.damage);
      expect(hit.invulnerableMs).toBeGreaterThan(MINER_TUNING.invulnerabilityMs - 20);
      expectSafeWhileInvulnerable(run);
      return;
    }
    throw new Error('No Charger dash hit the Miner');
  });
});
