import { MINER_TUNING, MONSTER_KINDS, MONSTER_TUNING, type MonsterKind } from '../data/tuning';
import type { Level } from './level';
import { rectTiles, type Room } from './level';
import type { Miner } from './miner';
import type { Random } from './random';
import { tileKey, type Tile } from './tile';

export type { MonsterKind } from '../data/tuning';

/** A Charger's dash: a fixed direction held for a short time. */
export interface Dash {
  readonly dx: number;
  readonly dy: number;
  /** Time left in the dash. */
  readonly ms: number;
}

export interface Monster {
  readonly id: number;
  readonly kind: MonsterKind;
  /** The Room the Monster belongs to and never leaves. */
  readonly room: number;
  /** Centre of the Monster's body, in tiles. */
  readonly x: number;
  readonly y: number;
  /** True while the Monster is chasing the Miner; false while it idles. */
  readonly awake: boolean;
  /** Remaining Life; the Monster is removed when it reaches zero. */
  readonly life: number;
  /** Life this Monster takes from the Miner with one hit, scaled by its Level. */
  readonly damage: number;
  /** Time left flashing after a Swing hit it; 0 when not flashing. */
  readonly flashMs: number;
  /** Time until the next attack: a Spitter's shot or a Charger's dash. */
  readonly attackCooldownMs: number;
  /** The dash a Charger is in the middle of, or null. */
  readonly dash: Dash | null;
}

/** A Spitter's shot, travelling in a straight line until it hits a wall or the Miner. */
export interface Shot {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Tiles per second along each axis. */
  readonly vx: number;
  readonly vy: number;
  /** Life taken from the Miner if it hits. */
  readonly damage: number;
}

/** A shot as a Monster fires it, before the Run gives it an id. */
export type ShotSpawn = Omit<Shot, 'id'>;

export interface MonsterAdvance {
  readonly monsters: readonly Monster[];
  readonly shots: readonly ShotSpawn[];
}

interface MonsterStep {
  readonly monster: Monster;
  readonly shot: ShotSpawn | null;
}

/** The Life and damage a kind spawns with on `levelNumber`; both grow linearly from the data-file base. */
function monsterStats(kind: MonsterKind, levelNumber: number): { life: number; damage: number } {
  const base = MONSTER_TUNING[kind];
  const steps = Math.max(0, levelNumber - 1);
  const grow = (value: number, factor: number): number =>
    Math.max(1, Math.round(value * (1 + factor * steps)));
  return {
    life: grow(base.life, MONSTER_TUNING.lifeGrowthPerLevel),
    damage: grow(base.damage, MONSTER_TUNING.damageGrowthPerLevel),
  };
}

/** How long a kind waits before its first attack after waking. */
function initialCooldown(kind: MonsterKind): number {
  return kind === 'charger' ? MONSTER_TUNING.charger.windupMs : 0;
}

/** The kinds that may appear on `levelNumber`. */
function kindsForLevel(levelNumber: number): readonly MonsterKind[] {
  return MONSTER_KINDS.filter((kind) => levelNumber >= MONSTER_TUNING[kind].fromLevel);
}

/** Picks a kind from those unlocked, in proportion to their spawn weights. */
function pickKind(random: Random, available: readonly MonsterKind[]): MonsterKind {
  const total = available.reduce((sum, kind) => sum + MONSTER_TUNING[kind].spawnWeight, 0);
  let roll = random.next() * total;
  for (const kind of available) {
    roll -= MONSTER_TUNING[kind].spawnWeight;
    if (roll < 0) return kind;
  }
  return available[available.length - 1]!;
}

/**
 * Spawns an idle group of Monsters in each Room but the start Room, sized by the Room's area,
 * grown slowly by Level, denser in Side Rooms and capped per Room. Each stands at the centre of
 * its own tile, and its kind comes from those unlocked on this Level.
 */
export function placeMonsters(
  random: Random,
  rooms: readonly Room[],
  startRoom: number,
  keepClear: readonly Tile[],
  levelNumber: number,
): Monster[] {
  const clear = new Set(keepClear.map(tileKey));
  const available = kindsForLevel(levelNumber);
  const growth = Math.floor(Math.max(0, levelNumber - 1) * MONSTER_TUNING.groupGrowthPerLevel);
  const monsters: Monster[] = [];
  for (const room of rooms) {
    if (room.id === startRoom) continue;
    const density = MONSTER_TUNING.roomDensity * (room.kind === 'side' ? MONSTER_TUNING.sideRoomRichness : 1);
    const free = rectTiles(room).filter((t) => !clear.has(tileKey(t)));
    const base = Math.max(1, Math.round(free.length * density));
    const cap = room.kind === 'side' ? MONSTER_TUNING.maxPerRoom : MONSTER_TUNING.mainPathRoomCap;
    const count = Math.min(free.length, cap, base + growth);
    for (let i = 0; i < count; i++) {
      const j = random.int(i, free.length - 1);
      [free[i], free[j]] = [free[j]!, free[i]!];
      const { x, y } = free[i]!;
      const kind = pickKind(random, available);
      const stats = monsterStats(kind, levelNumber);
      monsters.push({
        id: monsters.length,
        kind,
        room: room.id,
        x: x + 0.5,
        y: y + 0.5,
        awake: false,
        life: stats.life,
        damage: stats.damage,
        flashMs: 0,
        attackCooldownMs: initialCooldown(kind),
        dash: null,
      });
    }
  }
  return monsters;
}

/**
 * Advances every Monster by `elapsedMs` and collects any shots fired. A Monster wakes when the
 * Miner comes within sight, gives up when he gets beyond its larger give-up range, and never
 * leaves its Room.
 */
export function advanceMonsters(
  monsters: readonly Monster[],
  rooms: readonly Room[],
  miner: Miner,
  elapsedMs: number,
): MonsterAdvance {
  const shots: ShotSpawn[] = [];
  const advanced = monsters.map((monster) => {
    const { monster: moved, shot } = updateMonster(monster, rooms[monster.room]!, miner, elapsedMs);
    if (shot) shots.push(shot);
    return moved;
  });
  return { monsters: advanced, shots };
}

/**
 * Advances one Monster by `elapsedMs`. Crawlers walk straight at the Miner; Spitters keep their
 * distance and shoot; Chargers stand through a wind-up, then dash in a straight line.
 */
function updateMonster(monster: Monster, room: Room, miner: Miner, elapsedMs: number): MonsterStep {
  const kindTuning = MONSTER_TUNING[monster.kind];
  const flashMs = Math.max(0, monster.flashMs - elapsedMs);
  const dx = miner.x - monster.x;
  const dy = miner.y - monster.y;
  const gap = Math.hypot(dx, dy);
  const awake = monster.awake ? gap <= kindTuning.giveUpRange : gap <= kindTuning.sightRange;

  if (!awake) {
    const gaveUp =
      monster.awake || monster.dash
        ? { ...monster, awake, dash: null, attackCooldownMs: initialCooldown(monster.kind) }
        : monster;
    return { monster: { ...gaveUp, flashMs }, shot: null };
  }

  if (monster.kind === 'crawler') {
    const { speed, size } = MONSTER_TUNING.crawler;
    const step = Math.min(gap, (speed * elapsedMs) / 1000);
    const half = size / 2;
    const scale = gap > 0 ? step / gap : 0;
    return {
      monster: {
        ...monster,
        awake,
        flashMs,
        x: clamp(monster.x + dx * scale, room.x + half, room.x + room.width - half),
        y: clamp(monster.y + dy * scale, room.y + half, room.y + room.height - half),
      },
      shot: null,
    };
  }

  if (monster.kind === 'spitter') {
    return updateSpitter({ ...monster, awake, flashMs }, room, miner, elapsedMs);
  }

  return updateCharger({ ...monster, awake, flashMs }, room, miner, elapsedMs);
}

function updateSpitter(monster: Monster, room: Room, miner: Miner, elapsedMs: number): MonsterStep {
  const { keepDistance, shootRange, shootIntervalMs, shotSpeed, speed, size } = MONSTER_TUNING.spitter;
  const dx = miner.x - monster.x;
  const dy = miner.y - monster.y;
  const gap = Math.hypot(dx, dy);
  const half = size / 2;
  const step = (speed * elapsedMs) / 1000;
  let { x, y } = monster;

  // Back away from a Miner who is too close, and close in when he is out of range.
  if (gap > 0) {
    const approach =
      gap < keepDistance ? -Math.min(step, keepDistance - gap) : gap > shootRange ? Math.min(step, gap - shootRange) : 0;
    x = clamp(x + (dx / gap) * approach, room.x + half, room.x + room.width - half);
    y = clamp(y + (dy / gap) * approach, room.y + half, room.y + room.height - half);
  }

  let cooldown = Math.max(0, monster.attackCooldownMs - elapsedMs);
  let shot: ShotSpawn | null = null;
  const aimX = miner.x - x;
  const aimY = miner.y - y;
  const aim = Math.hypot(aimX, aimY);
  if (cooldown === 0 && aim <= shootRange) {
    const scale = aim > 0 ? shotSpeed / aim : shotSpeed;
    shot = { x, y, vx: aimX * scale, vy: aimY * scale, damage: monster.damage };
    cooldown = shootIntervalMs;
  }

  return { monster: { ...monster, x, y, attackCooldownMs: cooldown }, shot };
}

function updateCharger(monster: Monster, room: Room, miner: Miner, elapsedMs: number): MonsterStep {
  const { windupMs, dashSpeed, dashMs, size } = MONSTER_TUNING.charger;
  const half = size / 2;

  if (monster.dash) {
    const ms = Math.min(elapsedMs, monster.dash.ms);
    const step = (dashSpeed * ms) / 1000;
    const left = monster.dash.ms - ms;
    const dashing = left > 0;
    return {
      monster: {
        ...monster,
        x: clamp(monster.x + monster.dash.dx * step, room.x + half, room.x + room.width - half),
        y: clamp(monster.y + monster.dash.dy * step, room.y + half, room.y + room.height - half),
        dash: dashing ? { ...monster.dash, ms: left } : null,
        attackCooldownMs: dashing ? 0 : windupMs,
      },
      shot: null,
    };
  }

  const cooldown = Math.max(0, monster.attackCooldownMs - elapsedMs);
  if (cooldown > 0) return { monster: { ...monster, attackCooldownMs: cooldown }, shot: null };

  const dx = miner.x - monster.x;
  const dy = miner.y - monster.y;
  const gap = Math.hypot(dx, dy);
  const scale = gap > 0 ? 1 / gap : 0;
  return {
    monster: {
      ...monster,
      attackCooldownMs: 0,
      dash: { dx: dx * scale, dy: dy * scale, ms: dashMs },
    },
    shot: null,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Moves every shot by `elapsedMs`; shots that reach a wall or the Miner are removed, and hits are returned. */
export function advanceShots(
  shots: readonly Shot[],
  level: Level,
  miner: Miner,
  elapsedMs: number,
): { shots: readonly Shot[]; hits: readonly Shot[] } {
  const flying: Shot[] = [];
  const hits: Shot[] = [];
  for (const shot of shots) {
    const moved = {
      ...shot,
      x: shot.x + (shot.vx * elapsedMs) / 1000,
      y: shot.y + (shot.vy * elapsedMs) / 1000,
    };
    if (level.floor[Math.floor(moved.y)]?.[Math.floor(moved.x)] !== true) continue;
    if (touchesShot(moved, miner)) hits.push(moved);
    else flying.push(moved);
  }
  return { shots: flying, hits };
}

function touchesShot(shot: Shot, miner: Miner): boolean {
  const reach = (MONSTER_TUNING.spitter.shotSize + MINER_TUNING.size) / 2;
  return Math.abs(miner.x - shot.x) < reach && Math.abs(miner.y - shot.y) < reach;
}

/** Whether the Monster's body overlaps the Miner's. */
export function touchesMiner(monster: Monster, miner: Miner): boolean {
  const reach = (MONSTER_TUNING[monster.kind].size + MINER_TUNING.size) / 2;
  return Math.abs(miner.x - monster.x) < reach && Math.abs(miner.y - monster.y) < reach;
}

/** Takes `damage` from the Monster's Life and makes it flash. */
export function hitMonster(monster: Monster, damage: number): Monster {
  return { ...monster, life: Math.max(0, monster.life - damage), flashMs: MONSTER_TUNING.hitFlashMs };
}
