import type { HighScoresStorage } from '../core/high-scores';

/** Browser local storage, or a stand-in that holds nothing when the browser blocks access. */
export function highScoresStorage(): HighScoresStorage {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}
