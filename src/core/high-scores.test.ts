import { describe, expect, it } from 'vitest';
import {
  createHighScores,
  HIGH_SCORES_STORAGE_KEY,
  typeInitials,
  type HighScoresStorage,
} from './high-scores';

/** The in-memory stand-in for browser local storage; no test ever touches the real one. */
function memoryStorage(initial: Record<string, string> = {}): HighScoresStorage & { readonly data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const NOW = new Date(2026, 10, 15, 12, 0, 0);
const SCORES = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10];
const INITIALS = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG', 'HHH', 'III', 'JJJ'];

describe('High Scores table', () => {
  it('starts empty and never qualifies a zero Score', () => {
    const scores = createHighScores(memoryStorage(), () => NOW);

    expect(scores.list()).toEqual([]);
    expect(scores.qualifies(0)).toBe(false);
    expect(scores.qualifies(1)).toBe(true);
  });

  it('takes a qualifying Score from three typed letters all the way into the saved table', () => {
    const storage = memoryStorage();
    const scores = createHighScores(storage, () => NOW);
    expect(scores.qualifies(42)).toBe(true);

    let letters = '';
    for (const key of ['a', 'b', 'c']) letters = typeInitials(letters, key).letters;
    expect(typeInitials(letters, 'Enter').confirmed).toBe(true);

    expect(scores.submit({ initials: letters, score: 42, levelNumber: 4 })).toBe(true);
    expect(createHighScores(storage, () => NOW).list()).toEqual([
      { initials: 'ABC', score: 42, levelNumber: 4, date: '2026-11-15' },
    ]);
  });

  it('keeps the ten best Scores and lets a new Score in only when it beats the lowest', () => {
    const scores = createHighScores(memoryStorage(), () => NOW);
    SCORES.forEach((score, index) =>
      scores.submit({ initials: INITIALS[index]!, score, levelNumber: index + 1 }),
    );

    expect(scores.list().map((entry) => entry.score)).toEqual(SCORES);
    expect(scores.qualifies(10)).toBe(false);
    expect(scores.qualifies(11)).toBe(true);

    expect(scores.submit({ initials: 'NEW', score: 11, levelNumber: 4 })).toBe(true);
    expect(scores.list().map((entry) => entry.score)).toEqual([100, 90, 80, 70, 60, 50, 40, 30, 20, 11]);
  });

  it('keeps the older entry ahead of a newer one with the same Score', () => {
    const scores = createHighScores(memoryStorage(), () => NOW);
    scores.submit({ initials: 'OLD', score: 50, levelNumber: 2 });
    scores.submit({ initials: 'TOP', score: 100, levelNumber: 5 });
    scores.submit({ initials: 'NEW', score: 50, levelNumber: 3 });

    expect(scores.list().map((entry) => entry.initials)).toEqual(['TOP', 'OLD', 'NEW']);
  });

  it('will not displace a tied oldest entry once the table is full', () => {
    const scores = createHighScores(memoryStorage(), () => NOW);
    SCORES.forEach((score, index) =>
      scores.submit({ initials: INITIALS[index]!, score, levelNumber: index + 1 }),
    );
    const before = scores.list();

    expect(scores.submit({ initials: 'TIE', score: 10, levelNumber: 9 })).toBe(false);
    expect(scores.list()).toEqual(before);
  });

  it('saves initials, Score, Level and date under one key and reads them back after a reload', () => {
    const storage = memoryStorage();
    const scores = createHighScores(storage, () => NOW);

    expect(scores.submit({ initials: 'abc', score: 42, levelNumber: 3 })).toBe(true);

    const reloaded = createHighScores(storage, () => new Date(2030, 0, 1)).list();
    expect(reloaded).toEqual([{ initials: 'ABC', score: 42, levelNumber: 3, date: '2026-11-15' }]);
    expect([...storage.data.keys()]).toEqual([HIGH_SCORES_STORAGE_KEY]);
  });

  it('refuses a zero Score, bad initials or an impossible Level without writing anything', () => {
    const storage = memoryStorage();
    const scores = createHighScores(storage, () => NOW);

    expect(scores.submit({ initials: 'ABC', score: 0, levelNumber: 1 })).toBe(false);
    expect(scores.submit({ initials: 'AB', score: 10, levelNumber: 1 })).toBe(false);
    expect(scores.submit({ initials: 'ABCD', score: 10, levelNumber: 1 })).toBe(false);
    expect(scores.submit({ initials: 'A1C', score: 10, levelNumber: 1 })).toBe(false);
    expect(scores.submit({ initials: 'ABC', score: 10, levelNumber: 0 })).toBe(false);
    expect(scores.list()).toEqual([]);
    expect(createHighScores(storage, () => NOW).list()).toEqual([]);
  });

  it.each([
    ['missing data', memoryStorage()],
    ['unreadable JSON', memoryStorage({ [HIGH_SCORES_STORAGE_KEY]: '{not json' })],
    ['a record that is not a list', memoryStorage({ [HIGH_SCORES_STORAGE_KEY]: '{"initials":"ABC"}' })],
    [
      'a list of malformed entries',
      memoryStorage({
        [HIGH_SCORES_STORAGE_KEY]: JSON.stringify([
          { initials: 'AB', score: 50, levelNumber: 2, date: '2026-11-15' },
          null,
          { initials: 'ABC', score: -5, levelNumber: 2, date: '2026-11-15' },
          { initials: 'ABC', score: 50, levelNumber: 0, date: '2026-11-15' },
          { initials: 'ABC', score: 50, levelNumber: 2, date: 'yesterday' },
        ]),
      }),
    ],
    [
      'a list mixing a valid entry with a corrupt one',
      memoryStorage({
        [HIGH_SCORES_STORAGE_KEY]: JSON.stringify([
          { initials: 'AAA', score: 50, levelNumber: 2, date: '2026-11-15' },
          { initials: 'AB', score: 10, levelNumber: 1, date: '2026-11-15' },
        ]),
      }),
    ],
    [
      'an impossible calendar date',
      memoryStorage({
        [HIGH_SCORES_STORAGE_KEY]: JSON.stringify([
          { initials: 'AAA', score: 50, levelNumber: 2, date: '2026-02-30' },
        ]),
      }),
    ],
  ])('treats %s as an empty table without throwing', (_name, storage) => {
    const scores = createHighScores(storage, () => NOW);

    expect(scores.list()).toEqual([]);
    expect(scores.qualifies(1)).toBe(true);
  });

  it('treats storage that cannot be read as an empty table', () => {
    const storage = {
      getItem: (): string | null => {
        throw new Error('blocked');
      },
      setItem: (): void => {},
    };

    expect(createHighScores(storage, () => NOW).list()).toEqual([]);
  });
});

describe('Initials entry', () => {
  it('accepts only letters A to Z, at most three, and stores them in capitals', () => {
    expect(typeInitials('', 'a')).toEqual({ letters: 'A', confirmed: false });
    expect(typeInitials('A', 'b')).toEqual({ letters: 'AB', confirmed: false });
    expect(typeInitials('AB', 'c')).toEqual({ letters: 'ABC', confirmed: false });
    expect(typeInitials('ABC', 'd')).toEqual({ letters: 'ABC', confirmed: false });
    expect(typeInitials('A', '7')).toEqual({ letters: 'A', confirmed: false });
    expect(typeInitials('A', ' ')).toEqual({ letters: 'A', confirmed: false });
    expect(typeInitials('A', 'é')).toEqual({ letters: 'A', confirmed: false });
    expect(typeInitials('A', 'ArrowLeft')).toEqual({ letters: 'A', confirmed: false });
  });

  it('lets Backspace correct and confirms only once three letters are typed', () => {
    expect(typeInitials('', 'Backspace')).toEqual({ letters: '', confirmed: false });
    expect(typeInitials('AB', 'Backspace')).toEqual({ letters: 'A', confirmed: false });
    expect(typeInitials('AB', 'Enter')).toEqual({ letters: 'AB', confirmed: false });
    expect(typeInitials('', 'Enter')).toEqual({ letters: '', confirmed: false });
    expect(typeInitials('ABC', 'Enter')).toEqual({ letters: 'ABC', confirmed: true });
  });
});
