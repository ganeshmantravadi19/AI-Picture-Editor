/**
 * History Store — local persistence for Latitude edit history.
 *
 * Saves before/after images and metadata to FileSystem.documentDirectory,
 * using a single index.json for quick listing.
 *
 * Fire-and-forget saveEntry — failures are swallowed (history is nice-to-have,
 * not required for core edit flow).
 */

import * as FileSystem from 'expo-file-system';

const HISTORY_DIR = `${FileSystem.documentDirectory}history/`;
const INDEX_PATH = `${HISTORY_DIR}index.json`;

export interface HistoryEntry {
  id: string;
  prompt: string;
  timestamp: string;
  processingTimeMs: number;
  operationsApplied: string[];
  beforeFileName: string;
  afterFileName: string;
}

/** Ensure history directory exists. */
async function ensureDir(): Promise<void> {
  const dirInfo = await FileSystem.getInfoAsync(HISTORY_DIR);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(HISTORY_DIR, { intermediates: true });
  }
}

/** Save an edit entry and its before/after images. */
export async function saveEntry(
  entry: Omit<HistoryEntry, 'beforeFileName' | 'afterFileName'>,
  beforeImageUri: string,
  afterImageBase64: string,
): Promise<void> {
  try {
    await ensureDir();

    const beforeFileName = `${entry.id}-before.jpg`;
    const afterFileName = `${entry.id}-after.jpg`;

    // Copy original (before) image into history
    await FileSystem.copyAsync({
      from: beforeImageUri,
      to: `${HISTORY_DIR}${beforeFileName}`,
    });

    // Write processed (after) image
    await FileSystem.writeAsStringAsync(
      `${HISTORY_DIR}${afterFileName}`,
      afterImageBase64,
      { encoding: FileSystem.EncodingType.Base64 },
    );

    // Update index
    const fullEntry: HistoryEntry = {
      ...entry,
      beforeFileName,
      afterFileName,
    };

    const index = await readIndex();
    index.unshift(fullEntry); // newest first
    await FileSystem.writeAsStringAsync(INDEX_PATH, JSON.stringify(index));
  } catch (err) {
    console.warn('[historyStore] Failed to save entry:', err);
  }
}

/** List all history entries, most recent first. */
export async function listEntries(): Promise<HistoryEntry[]> {
  try {
    return await readIndex();
  } catch {
    return [];
  }
}

/** Read and parse index.json. */
async function readIndex(): Promise<HistoryEntry[]> {
  await ensureDir();
  const info = await FileSystem.getInfoAsync(INDEX_PATH);
  if (!info.exists) return [];
  const raw = await FileSystem.readAsStringAsync(INDEX_PATH);
  return JSON.parse(raw) as HistoryEntry[];
}

/** Get full file URI for a history image. */
export function getHistoryImageUri(fileName: string): string {
  return `${HISTORY_DIR}${fileName}`;
}
