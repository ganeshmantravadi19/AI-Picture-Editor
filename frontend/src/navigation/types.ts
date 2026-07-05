/**
 * Navigation route/param definitions for the Latitude stack.
 */

import type { HistoryEntry } from '../services/historyStore';

export type RootStackParamList = {
  Home: undefined;
  Editor: { replayEntry?: HistoryEntry } | undefined;
  VideoCreator: undefined;
};
