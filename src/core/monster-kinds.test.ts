import { describe, expect, it } from 'vitest';
import { MONSTER_KINDS, MONSTER_TUNING, type MonsterKind } from '../data/tuning';
import { createRun, type Monster, type RoomKind } from './run';

const SEEDS = Array.from({ length: 100 }, (_, i) => i + 1);

const monstersOn = (seed: number, levelNumber: number): readonly Monster[] =>
  createRun({ seed, startLevel: levelNumber }).state().monsters;

const kindsOn = (seed: number, levelNumber: number): Set<MonsterKind> =>
  new Set(monstersOn(seed, levelNumber).map((m) => m.kind));

describe('Monster kinds by Level', () => {
  it('fills Level 1 with Crawlers only', () => {
    for (const seed of SEEDS) {
      const monsters = monstersOn(seed, 1);
      expect(monsters.length).toBeGreaterThan(0);
      expect(monsters.every((m) => m.kind === 'crawler')).toBe(true);
    }
  });

  it('adds Spitters from Level 2 and Chargers from Level 3', () => {
    const level2 = new Set(SEEDS.flatMap((seed) => [...kindsOn(seed, 2)]));
    expect(level2).toEqual(new Set(['crawler', 'spitter']));

    const level3 = new Set(SEEDS.flatMap((seed) => [...kindsOn(seed, 3)]));
    expect(level3).toEqual(new Set(['crawler', 'spitter', 'charger']));
  });
});

/** The stats a kind should spawn with on `levelNumber`, from the data-file factors. */
function expected(kind: MonsterKind, levelNumber: number): { life: number; damage: number } {
  const base = MONSTER_TUNING[kind];
  const steps = levelNumber - 1;
  const grow = (value: number, factor: number): number =>
    Math.max(1, Math.round(value * (1 + factor * steps)));
  return {
    life: grow(base.life, MONSTER_TUNING.lifeGrowthPerLevel),
    damage: grow(base.damage, MONSTER_TUNING.damageGrowthPerLevel),
  };
}

describe('Monster scaling', () => {
  const levels = [1, 2, 3, 5, 8, 12];

  it('gives each kind the Life and damage its Level calls for', () => {
    for (const kind of MONSTER_KINDS) {
      for (const level of levels) {
        if (level < MONSTER_TUNING[kind].fromLevel) continue;
        const seen = SEEDS.flatMap((seed) => monstersOn(seed, level).filter((m) => m.kind === kind));
        expect(seen.length).toBeGreaterThan(0);
        const stats = expected(kind, level);
        for (const monster of seen) {
          expect(monster.life).toBe(stats.life);
          expect(monster.damage).toBe(stats.damage);
        }
      }
    }
  });

  it('makes Monsters on later Levels tougher than on Level 1', () => {
    for (const kind of MONSTER_KINDS) {
      const base = MONSTER_TUNING[kind];
      const level1 = expected(kind, 1);
      const later = expected(kind, 12);
      expect(level1.life).toBe(base.life);
      expect(level1.damage).toBe(base.damage);
      expect(later.life).toBeGreaterThan(level1.life);
      expect(later.damage).toBeGreaterThan(level1.damage);
    }
  });
});

/** Every non-start Room on the given Level, with how many Monsters stand in it. */
function groups(seed: number, levelNumber: number): { room: number; kind: RoomKind; count: number; area: number }[] {
  const { level, monsters } = createRun({ seed, startLevel: levelNumber }).state();
  const startRoom = level.mainPath[0];
  return level.rooms
    .filter((room) => room.id !== startRoom)
    .map((room) => ({
      room: room.id,
      kind: room.kind,
      count: monsters.filter((m) => m.room === room.id).length,
      area: room.width * room.height,
    }));
}

const averageCount = (levelNumber: number): number => {
  const all = SEEDS.slice(0, 40).flatMap((seed) => groups(seed, levelNumber));
  return all.reduce((sum, g) => sum + g.count, 0) / all.length;
};

describe('Monster group size', () => {
  it('never exceeds the per-Room cap and never leaves a Room empty', () => {
    for (const level of [1, 2, 3, 5, 8, 12, 20]) {
      for (const seed of SEEDS.slice(0, 40)) {
        for (const group of groups(seed, level)) {
          const cap = group.kind === 'side' ? MONSTER_TUNING.maxPerRoom : MONSTER_TUNING.mainPathRoomCap;
          expect(group.count).toBeGreaterThan(0);
          expect(group.count).toBeLessThanOrEqual(cap);
        }
      }
    }
  });

  it('grows groups with Level', () => {
    const averages = [1, 4, 8, 10].map(averageCount);
    expect(averages[averages.length - 1]!).toBeGreaterThan(averages[0]!);
    for (let i = 1; i < averages.length; i++) expect(averages[i]!).toBeGreaterThanOrEqual(averages[i - 1]!);
  });

  it('keeps Side Rooms denser than Main Path Rooms at every Level', () => {
    for (const level of [1, 2, 3, 5, 8, 12]) {
      const totals = { main: { monsters: 0, area: 0 }, side: { monsters: 0, area: 0 } };
      for (const seed of SEEDS.slice(0, 40)) {
        for (const group of groups(seed, level)) {
          const bucket = totals[group.kind];
          bucket.monsters += group.count;
          bucket.area += group.area;
        }
      }
      const main = totals.main.monsters / totals.main.area;
      const side = totals.side.monsters / totals.side.area;
      expect(side).toBeGreaterThan(main);
    }
  });
});
