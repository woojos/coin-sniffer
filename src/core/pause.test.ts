import { describe, expect, it } from 'vitest';
import { createRun } from './run';
import { walkTo } from './testing/walk';

describe('Pausing a Run', () => {
  it('reports paused and holds every part of the state still, even mid-Swing with Monsters awake', () => {
    const run = createRun({ seed: 3 });
    const crawler = run.state().monsters[0]!;
    walkTo(run, { x: Math.floor(crawler.x), y: Math.floor(crawler.y) });
    run.update({ direction: null, swing: true }, 10);
    run.pause();
    const frozen = run.state();

    run.update({ direction: 'down', swing: true }, 5_000);

    expect(frozen.status).toBe('paused');
    expect(frozen.monsters.some((m) => m.awake)).toBe(true);
    expect(run.state()).toEqual(frozen);
  });

  it('carries on from exactly where it stopped once resumed', () => {
    const run = createRun({ seed: 7, monsters: false });
    run.update({ direction: null, swing: true }, 10);
    run.pause();
    run.update({ direction: 'down', swing: true }, 5_000);
    const frozen = run.state();

    run.resume();

    const resumed = run.state();
    expect(resumed.status).toBe('playing');
    expect(resumed.miner).toEqual(frozen.miner);
    expect(resumed.swing).toEqual(frozen.swing);

    run.update({ direction: null }, 200);
    expect(run.state().swing).toBeNull();
  });

  it('stays over when paused after death, so a finished Run can never be reopened', () => {
    const run = createRun({ seed: 3 });
    const crawler = run.state().monsters[0]!;
    walkTo(run, { x: Math.floor(crawler.x), y: Math.floor(crawler.y) });
    for (let i = 0; i < 1000 && run.state().status === 'playing'; i++) run.update({ direction: null }, 50);

    run.pause();

    expect(run.state().status).toBe('over');
  });
});
