/**
 * Navigation route/param definitions for the Latitude stack.
 */

import type { HistoryEntry } from '../services/historyStore';

export type RootStackParamList = {
  Home: undefined;
  /** Editor without params = new edit; with replayEntry = read-only replay. */
  Editor: { replayEntry?: HistoryEntry } | undefined;
};
