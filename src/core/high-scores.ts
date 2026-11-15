// Headless core: owns the High Scores rules and never imports Phaser.

/** One finished Run's place in the High Scores table. */
export interface HighScoreEntry {
  /** Exactly three letters, A to Z. */
  readonly initials: string;
  readonly score: number;
  /** The Level the Miner reached before the Run ended. */
  readonly levelNumber: number;
  /** The local calendar date of the Run, as YYYY-MM-DD. */
  readonly date: string;
}

/** The part of browser local storage the High Scores table needs, so tests can supply a fake. */
export interface HighScoresStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface HighScoreDraft {
  readonly initials: string;
  readonly score: number;
  readonly levelNumber: number;
}

export interface HighScores {
  /** Whether a Score belongs in the table: under ten entries, or strictly higher than the lowest. */
  qualifies(score: number): boolean;
  /** Adds a qualifying Run to the table; returns false when it does not qualify or cannot be saved. */
  submit(draft: HighScoreDraft): boolean;
  /** The table, best Score first, with older entries ahead of newer ones on a tie. */
  list(): readonly HighScoreEntry[];
}

export interface InitialsResult {
  readonly letters: string;
  /** True only when Enter was pressed with all three letters typed. */
  readonly confirmed: boolean;
}

/** The single local-storage key the whole table lives under. */
export const HIGH_SCORES_STORAGE_KEY = 'coin-sniffer.high-scores';

/** How many Runs the table keeps. */
export const HIGH_SCORE_LIMIT = 10;

export function createHighScores(storage: HighScoresStorage, now: () => Date = () => new Date()): HighScores {
  return {
    qualifies: (score) => qualifiesIn(read(storage), score),
    submit(draft) {
      const entries = read(storage);
      const initials = draft.initials.toUpperCase();
      if (!qualifiesIn(entries, draft.score)) return false;
      if (!isInitials(initials) || !isLevel(draft.levelNumber)) return false;

      const entry: HighScoreEntry = {
        initials,
        score: draft.score,
        levelNumber: draft.levelNumber,
        date: localDate(now()),
      };
      const next = [...entries, entry].sort(byScore).slice(0, HIGH_SCORE_LIMIT);
      try {
        storage.setItem(HIGH_SCORES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        return false;
      }
      return true;
    },
    list: () => read(storage),
  };
}

/**
 * Types one key into the initials entry. Only A to Z is accepted, at most three letters;
 * Backspace corrects, and Enter confirms only once three letters are there.
 */
export function typeInitials(letters: string, key: string): InitialsResult {
  if (key === 'Enter') return { letters, confirmed: letters.length === 3 };
  if (key === 'Backspace') return { letters: letters.slice(0, -1), confirmed: false };
  if (key.length !== 1 || !/^[a-z]$/i.test(key) || letters.length >= 3) return { letters, confirmed: false };
  return { letters: letters + key.toUpperCase(), confirmed: false };
}

function read(storage: HighScoresStorage): HighScoreEntry[] {
  try {
    const raw = storage.getItem(HIGH_SCORES_STORAGE_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const entries = parsed.filter(isEntry);
    // One unreadable entry makes the whole record untrustworthy, so the table reads as empty.
    if (entries.length !== parsed.length) return [];
    return entries.map((entry) => ({ ...entry })).sort(byScore).slice(0, HIGH_SCORE_LIMIT);
  } catch {
    return [];
  }
}

function qualifiesIn(entries: readonly HighScoreEntry[], score: number): boolean {
  if (!isScore(score)) return false;
  if (entries.length < HIGH_SCORE_LIMIT) return true;
  return score > entries[entries.length - 1]!.score;
}

/** Sorting is stable, so equal Scores keep their order and the older entry wins the tie. */
function byScore(a: HighScoreEntry, b: HighScoreEntry): number {
  return b.score - a.score;
}

function isEntry(value: unknown): value is HighScoreEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    isInitials(entry.initials) &&
    isScore(entry.score) &&
    isLevel(entry.levelNumber) &&
    isDate(entry.date)
  );
}

function isInitials(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z]{3}$/.test(value);
}

function isScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isLevel(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/** Accepts only a real calendar date, so a rolled-over day such as 2026-02-30 is refused. */
function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
