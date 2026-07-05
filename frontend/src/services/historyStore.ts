/**
 * History Store — persistent local edit history for Latitude.
 *
 * Layout under FileSystem.documentDirectory + 'history/':
 *   {id}-before.jpg   original image (copied from the picker URI)
 *   {id}-after.jpg    processed result (decoded from base64)
 *   index.json        array of IndexRecord (filenames, not absolute paths,
 *                     because documentDirectory can change between installs)
 *
 * All failures are the caller's to swallow — history is a nice-to-have and
 * must never block the edit flow.
 */

import * as FileSystem from 'expo-file-system/legacy';

export interface HistoryEntry {
  id: string;
  prompt: string;
  timestamp: number;
  processingTimeMs: number;
  operationsApplied: string[];
  /** Absolute file:// URI of the original image. */
  beforePath: string;
  /** Absolute file:// URI of the processed image. */
  afterPath: string;
}

interface IndexRecord {
  id: string;
  prompt: string;
  timestamp: number;
  processingTimeMs: number;
  operationsApplied: string[];
  beforeFile: string;
  afterFile: string;
}

const HISTORY_DIR = `${FileSystem.documentDirectory}history/`;
const INDEX_PATH = `${HISTORY_DIR}index.json`;

async function ensureDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(HISTORY_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(HISTORY_DIR, { intermediates: true });
  }
}

async function readIndex(): Promise<IndexRecord[]> {
  try {
    const info = await FileSystem.getInfoAsync(INDEX_PATH);
    if (!info.exists) return [];
    const raw = await FileSystem.readAsStringAsync(INDEX_PATH);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as IndexRecord[]) : [];
  } catch {
    // Corrupt index — treat as empty rather than crashing the Home screen.
    return [];
  }
}

export const historyStore = {
  async saveEntry(params: {
    prompt: string;
    processingTimeMs: number;
    operationsApplied: string[];
    /** Local URI of the original image (from the picker). */
    beforeUri: string;
    /** Base64-encoded JPEG of the processed result. */
    afterBase64: string;
  }): Promise<void> {
    await ensureDir();
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const beforeFile = `${id}-before.jpg`;
    const afterFile = `${id}-after.jpg`;

    await FileSystem.copyAsync({
      from: params.beforeUri,
      to: HISTORY_DIR + beforeFile,
    });
    await FileSystem.writeAsStringAsync(
      HISTORY_DIR + afterFile,
      params.afterBase64,
      { encoding: FileSystem.EncodingType.Base64 },
    );

    const index = await readIndex();
    index.push({
      id,
      prompt: params.prompt,
      timestamp: Date.now(),
      processingTimeMs: params.processingTimeMs,
      operationsApplied: params.operationsApplied,
      beforeFile,
      afterFile,
    });
    await FileSystem.writeAsStringAsync(INDEX_PATH, JSON.stringify(index));
  },

  async listEntries(): Promise<HistoryEntry[]> {
    const index = await readIndex();
    return index
      .map((r) => ({
        id: r.id,
        prompt: r.prompt,
        timestamp: r.timestamp,
        processingTimeMs: r.processingTimeMs,
        operationsApplied: r.operationsApplied,
        beforePath: HISTORY_DIR + r.beforeFile,
        afterPath: HISTORY_DIR + r.afterFile,
      }))
      .sort((a, b) => b.timestamp - a.timestamp);
  },
};
