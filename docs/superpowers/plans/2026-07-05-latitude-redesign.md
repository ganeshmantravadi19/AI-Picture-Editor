# Latitude Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the app to "Latitude", replace the generic UI with a dark-first editorial (charcoal + amber) design, and add a Home/gallery screen with persistent local edit history (before + after images).

**Architecture:** Frontend-only (`frontend/`, Expo SDK 51 / React Native 0.74). A React Navigation native-stack wraps two screens: a new `HomeScreen` (history grid + "New Edit" CTA, the new entry point) and the existing `EditorScreen` (its 4-phase reducer in `useAppState.ts` is untouched; the image-picker step becomes its first phase). A new `historyStore` service persists each successful edit (both original and processed JPEGs plus metadata) under `documentDirectory/history/` via `expo-file-system`. Every component is reskinned to consume the theme tokens from `src/theme/ThemeContext.tsx`, whose palettes change from indigo/navy to charcoal/amber.

**Tech Stack:** TypeScript, React Native 0.74.5, Expo SDK 51, `@react-navigation/native` + `@react-navigation/native-stack` (the only new dependencies — their peer deps `react-native-screens` and `react-native-safe-area-context` are already installed), `expo-file-system`, `expo-haptics`, Reanimated 3.

**Spec:** `docs/superpowers/specs/2026-07-05-latitude-redesign-design.md`

## Global Constraints

- App name is exactly **Latitude**; slug `latitude`; iOS bundle id and Android package both `com.latitude.app`; `userInterfaceStyle: "automatic"`.
- Only new npm dependencies allowed: `@react-navigation/native` and `@react-navigation/native-stack`. Install with `npx expo install` from `frontend/`.
- No backend changes. Nothing outside `frontend/` and `docs/` may be modified (except the root `.gitignore` created in Task 1).
- Dark palette tokens (verbatim from spec): `background #121212`, `surface #1c1c1e`, `surfaceAlt #262628`, `primary #d9a15b`, `primaryLight #3a2e1c`, `primaryDark #f0c088`, `border #333335`, `divider #444447`. Status colors and typography/spacing scales unchanged.
- Do NOT modify `src/hooks/useAppState.ts` — the reducer and its action types stay as-is.
- There is no frontend test suite (confirmed out of scope). The verification gate for every task is `npx tsc --noEmit` run from `frontend/` with **zero errors**, plus the specific checks listed in the task. Final task is a manual run-through.
- All shell commands run from the repo root `C:\Users\ganes\OneDrive\Desktop\AI Picture Editor` unless the step says `cd frontend`.
- History-store failures must never block or interrupt the edit flow — catch and `console.warn` only.
- Icons: Ionicons `-outline` variants only.

---

### Task 1: Initialize git, baseline commit, rename to Latitude

The project is not yet a git repository. Later tasks commit per-task, so initialize first, snapshot the current state, then apply the rename.

**Files:**
- Create: `.gitignore` (repo root)
- Modify: `frontend/app.json`
- Modify: `frontend/package.json` (the `name` field only)

**Interfaces:**
- Consumes: nothing.
- Produces: a git repo with a baseline commit; app identity "Latitude" used by all later tasks' UI copy.

- [ ] **Step 1: Init repo and .gitignore**

Create `.gitignore` at the repo root:

```gitignore
# Node / Expo
frontend/node_modules/
frontend/.expo/
frontend/dist/
frontend/web-build/

# Python
backend/venv/
backend/__pycache__/
backend/**/__pycache__/
backend/.pytest_cache/

# Env & secrets
.env
backend/.env

# OS
.DS_Store
Thumbs.db
```

Run:

```bash
git init
git add -A
git commit -m "chore: baseline before Latitude redesign

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

Expected: commit succeeds; `git status` clean.

- [ ] **Step 2: Rename in app.json**

Apply ALL of these changes to `frontend/app.json` (full new content):

```json
{
  "expo": {
    "name": "Latitude",
    "slug": "latitude",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "automatic",
    "splash": {
      "backgroundColor": "#121212"
    },
    "assetBundlePatterns": [
      "**/*"
    ],
    "ios": {
      "supportsTablet": true,
      "bundleIdentifier": "com.latitude.app",
      "infoPlist": {
        "NSPhotoLibraryUsageDescription": "Allow Latitude to access your photo library to edit images.",
        "NSCameraUsageDescription": "Allow Latitude to use your camera to take photos for editing.",
        "NSPhotoLibraryAddUsageDescription": "Allow Latitude to save edited images to your photo library."
      }
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#121212"
      },
      "package": "com.latitude.app",
      "permissions": [
        "android.permission.CAMERA",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.INTERNET",
        "android.permission.ACCESS_NETWORK_STATE"
      ],
      "usesCleartextTraffic": true
    },
    "web": {
      "favicon": "./assets/favicon.png"
    },
    "plugins": [
      [
        "expo-image-picker",
        {
          "photosPermission": "Allow Latitude to access your photos.",
          "cameraPermission": "Allow Latitude to access your camera."
        }
      ],
      "expo-file-system"
    ],
    "extra": {
      "eas": {
        "projectId": "YOUR_EAS_PROJECT_ID"
      }
    }
  }
}
```

- [ ] **Step 3: Rename in package.json**

In `frontend/package.json` change only:

```json
"name": "latitude",
```

- [ ] **Step 4: Verify**

```bash
cd frontend
npx tsc --noEmit
```

Expected: zero errors (this also establishes the baseline — if pre-existing errors appear, STOP and report them before proceeding).

- [ ] **Step 5: Commit**

```bash
git add frontend/app.json frontend/package.json
git commit -m "feat: rename app to Latitude

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: Charcoal + amber theme palettes

**Files:**
- Modify: `frontend/src/theme/ThemeContext.tsx` (only the two palette constants; interfaces, spacing, borderRadius, typography, context, and provider are untouched)

**Interfaces:**
- Consumes: existing `ThemeColors` interface (unchanged shape).
- Produces: `useTheme().colors` values that every later task styles against. Token names are unchanged, so this compiles against all existing consumers.

- [ ] **Step 1: Replace `lightColors`**

```typescript
const lightColors: ThemeColors = {
  primary: '#b3782f',
  primaryLight: '#f4e8d7',
  primaryDark: '#8a5a1e',
  background: '#faf9f7',
  surface: '#ffffff',
  surfaceAlt: '#f1efeb',
  text: '#1c1917',
  textSecondary: '#6f6a63',
  textInverse: '#ffffff',
  success: '#10b981',
  error: '#e63946',
  warning: '#f59e0b',
  info: '#3b82f6',
  border: '#e7e2da',
  divider: '#d6d0c6',
  overlay: 'rgba(0,0,0,0.65)',
  shimmer: ['#e7e2da', '#f1efeb', '#e7e2da'],
};
```

- [ ] **Step 2: Replace `darkColors`**

```typescript
const darkColors: ThemeColors = {
  primary: '#d9a15b',
  primaryLight: '#3a2e1c',
  primaryDark: '#f0c088',
  background: '#121212',
  surface: '#1c1c1e',
  surfaceAlt: '#262628',
  text: '#ececec',
  textSecondary: '#9c9c9e',
  textInverse: '#121212',
  success: '#34d399',
  error: '#f87171',
  warning: '#fbbf24',
  info: '#60a5fa',
  border: '#333335',
  divider: '#444447',
  overlay: 'rgba(0,0,0,0.8)',
  shimmer: ['#262628', '#333335', '#262628'],
};
```

- [ ] **Step 3: Verify**

```bash
cd frontend
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/theme/ThemeContext.tsx
git commit -m "feat: charcoal + amber editorial theme palettes

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: History store service

**Files:**
- Create: `frontend/src/services/historyStore.ts`

**Interfaces:**
- Consumes: `expo-file-system` (installed).
- Produces (used verbatim by Tasks 6, 7, 8):
  - `interface HistoryEntry { id: string; prompt: string; timestamp: number; processingTimeMs: number; operationsApplied: string[]; beforePath: string; afterPath: string; }` — `beforePath`/`afterPath` are absolute `file://` URIs.
  - `historyStore.saveEntry(params: { prompt: string; processingTimeMs: number; operationsApplied: string[]; beforeUri: string; afterBase64: string }): Promise<void>`
  - `historyStore.listEntries(): Promise<HistoryEntry[]>` — most-recent-first.

- [ ] **Step 1: Write the full file**

```typescript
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

import * as FileSystem from 'expo-file-system';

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
```

- [ ] **Step 2: Verify**

```bash
cd frontend
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/services/historyStore.ts
git commit -m "feat: local edit-history store (before/after JPEGs + JSON index)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: ResultView — themed replay-capable rework

Reworked before EditorScreen (Task 8) so the new props exist when EditorScreen consumes them. Key changes: URI-based props (works for both fresh base64 results and replayed `file://` history entries), before/after slider actually wired (the old `originalImageUri` prop was never passed by EditorScreen — a real bug), amber gradient, `resetLabel` for replay mode.

**Files:**
- Modify: `frontend/src/components/ResultView.tsx` (full rewrite below)

**Interfaces:**
- Consumes: `useTheme()`, `BeforeAfterSlider` (props: `beforeImageUri, afterImageUri, width, height`), `ZoomableView` (props: `source: { uri }`).
- Produces (consumed verbatim by Task 8):

```typescript
interface ResultViewProps {
  /** data:image/jpeg;base64,... (fresh result) or file:// URI (replay). */
  resultImageUri: string;
  /** Original image URI; enables the before/after slider when present. */
  beforeImageUri?: string;
  processingTimeMs: number;
  operationsApplied: string[];
  onReset: () => void;
  /** Button label; defaults to "Edit Another Image". */
  resetLabel?: string;
}
```

- [ ] **Step 1: Rewrite the component**

Full new content of `frontend/src/components/ResultView.tsx`:

```typescript
/**
 * Result View — displays a processed image (fresh or replayed from history)
 * with before/after slider, pinch-zoom, save-to-gallery, and share.
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Share,
  Platform,
  Alert,
  Dimensions,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { useTheme } from '../theme/ThemeContext';
import { BeforeAfterSlider } from './superpowers/BeforeAfterSlider';
import { ZoomableView } from './superpowers/ZoomableView';

interface ResultViewProps {
  /** data:image/jpeg;base64,... (fresh result) or file:// URI (replay). */
  resultImageUri: string;
  /** Original image URI; enables the before/after slider when present. */
  beforeImageUri?: string;
  processingTimeMs: number;
  operationsApplied: string[];
  onReset: () => void;
  /** Button label; defaults to "Edit Another Image". */
  resetLabel?: string;
}

const { width: screenWidth } = Dimensions.get('window');
const IMAGE_MAX_WIDTH = screenWidth - 32;
const SLIDER_HEIGHT = 380;

/**
 * Returns a shareable/saveable file:// URI for the result. A data: URI is
 * materialized into the cache directory; a file:// URI is returned as-is.
 */
async function toFileUri(resultImageUri: string): Promise<string> {
  if (!resultImageUri.startsWith('data:')) return resultImageUri;
  const base64 = resultImageUri.split(',')[1] ?? '';
  const fileUri = `${FileSystem.cacheDirectory}latitude_${Date.now()}.jpg`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return fileUri;
}

export const ResultView: React.FC<ResultViewProps> = ({
  resultImageUri,
  beforeImageUri,
  processingTimeMs,
  operationsApplied,
  onReset,
  resetLabel = 'Edit Another Image',
}) => {
  const { colors, spacing: sp, borderRadius: br } = useTheme();
  const [comparisonMode, setComparisonMode] = useState<'slider' | 'zoom'>(
    beforeImageUri ? 'slider' : 'zoom',
  );

  const saveToGallery = useCallback(async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Storage permission is needed to save images to your gallery.',
        );
        return;
      }
      const fileUri = await toFileUri(resultImageUri);
      await MediaLibrary.saveToLibraryAsync(fileUri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Saved', 'Image has been saved to your gallery.');
    } catch (error: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        'Save Failed',
        error?.message || 'Could not save the image. Please try again.',
      );
    }
  }, [resultImageUri]);

  const shareImage = useCallback(async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const fileUri = await toFileUri(resultImageUri);
      await Share.share({
        url: Platform.OS === 'ios' ? fileUri : `file://${fileUri.replace('file://', '')}`,
        title: 'Latitude',
      });
    } catch (error: any) {
      Alert.alert('Share Failed', error?.message || 'Could not share the image.');
    }
  }, [resultImageUri]);

  const toggleMode = useCallback(() => {
    Haptics.selectionAsync();
    setComparisonMode((m) => (m === 'slider' ? 'zoom' : 'slider'));
  }, []);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { padding: sp.md }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.title, { color: colors.text }]}>Result</Text>

      {beforeImageUri && (
        <TouchableOpacity
          style={[
            styles.modeToggle,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
          onPress={toggleMode}
          activeOpacity={0.7}
        >
          <Ionicons
            name={comparisonMode === 'slider' ? 'search-outline' : 'swap-horizontal-outline'}
            size={16}
            color={colors.primary}
          />
          <Text style={[styles.modeToggleText, { color: colors.primary }]}>
            {comparisonMode === 'slider' ? 'Tap to zoom' : 'Tap to compare'}
          </Text>
        </TouchableOpacity>
      )}

      {comparisonMode === 'slider' && beforeImageUri ? (
        <BeforeAfterSlider
          beforeImageUri={beforeImageUri}
          afterImageUri={resultImageUri}
          width={IMAGE_MAX_WIDTH}
          height={SLIDER_HEIGHT}
        />
      ) : (
        <View
          style={[
            styles.zoomContainer,
            {
              width: IMAGE_MAX_WIDTH,
              height: SLIDER_HEIGHT,
              borderRadius: br.lg,
              backgroundColor: colors.surfaceAlt,
            },
          ]}
        >
          <ZoomableView source={{ uri: resultImageUri }} />
        </View>
      )}

      <View
        style={[
          styles.metadataContainer,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: br.lg,
            padding: sp.md,
            marginTop: sp.md,
          },
        ]}
      >
        <View style={styles.metadataRow}>
          <Ionicons name="timer-outline" size={16} color={colors.textSecondary} />
          <Text style={[styles.metadataText, { color: colors.textSecondary }]}>
            Processed in{' '}
            <Text style={{ fontWeight: '700', color: colors.text }}>
              {(processingTimeMs / 1000).toFixed(2)}s
            </Text>
          </Text>
        </View>

        {operationsApplied.length > 0 && (
          <View style={{ marginTop: sp.sm }}>
            <Text
              style={[
                styles.operationsLabel,
                { color: colors.textSecondary },
              ]}
            >
              APPLIED OPERATIONS
            </Text>
            <View style={styles.operationTags}>
              {operationsApplied.map((op, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.operationTag,
                    { backgroundColor: colors.primaryLight },
                  ]}
                >
                  <Text style={[styles.operationTagText, { color: colors.primary }]}>
                    {op}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>

      <View style={[styles.actionRow, { marginTop: sp.md, gap: sp.sm }]}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={saveToGallery}
          activeOpacity={0.7}
        >
          <LinearGradient
            colors={[colors.primaryDark, colors.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: br.md }]}
          />
          <Ionicons name="download-outline" size={20} color={colors.textInverse} />
          <Text style={[styles.actionButtonText, { color: colors.textInverse }]}>
            Save
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={shareImage}
          activeOpacity={0.7}
        >
          <LinearGradient
            colors={[colors.primary, colors.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: br.md }]}
          />
          <Ionicons name="share-outline" size={20} color={colors.textInverse} />
          <Text style={[styles.actionButtonText, { color: colors.textInverse }]}>
            Share
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[
          styles.resetButton,
          {
            borderColor: colors.primary,
            marginTop: sp.md,
            paddingVertical: sp.sm,
            paddingHorizontal: sp.lg,
            borderRadius: br.md,
          },
        ]}
        onPress={onReset}
        activeOpacity={0.7}
      >
        <Ionicons name="arrow-back-outline" size={18} color={colors.primary} />
        <Text style={[styles.resetButtonText, { color: colors.primary }]}>
          {resetLabel}
        </Text>
      </TouchableOpacity>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { alignItems: 'center' },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 12,
    textAlign: 'center',
  },
  modeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 12,
  },
  modeToggleText: { fontSize: 13, fontWeight: '600' },
  zoomContainer: { overflow: 'hidden' },
  metadataContainer: { width: '100%', borderWidth: 1 },
  metadataRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metadataText: { fontSize: 14 },
  operationsLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  operationTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  operationTag: { paddingVertical: 4, paddingHorizontal: 12, borderRadius: 16 },
  operationTagText: { fontSize: 12, fontWeight: '500' },
  actionRow: { flexDirection: 'row', width: '100%' },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 12,
    overflow: 'hidden',
  },
  actionButtonText: { fontSize: 15, fontWeight: '600', zIndex: 1 },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
  },
  resetButtonText: { fontSize: 14, fontWeight: '600' },
});
```

- [ ] **Step 2: Verify**

```bash
cd frontend
npx tsc --noEmit
```

Expected: exactly one category of error — `EditorScreen.tsx` still passes the old props (`imageBase64`). That is fixed in Task 8. To keep this task independently green, ALSO apply this minimal bridge edit in `frontend/src/screens/EditorScreen.tsx`, replacing the `RENDERING_RESULT` case:

```typescript
      case AppState.RENDERING_RESULT:
        return (
          <ResultView
            resultImageUri={`data:image/jpeg;base64,${resultImageBase64 || ''}`}
            beforeImageUri={selectedImage?.uri}
            processingTimeMs={processingTimeMs || 0}
            operationsApplied={operationsApplied || []}
            onReset={handleReset}
          />
        );
```

Then re-run `npx tsc --noEmit`. Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/ResultView.tsx frontend/src/screens/EditorScreen.tsx
git commit -m "feat: replay-capable themed ResultView; wire before/after slider

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: Reskin ImagePickerComponent and PromptInput

Both components are fully hardcoded-color today. Convert to theme tokens + haptics. No behavior changes to picking/scaling logic.

**Files:**
- Modify: `frontend/src/components/ImagePickerComponent.tsx`
- Modify: `frontend/src/components/PromptInput.tsx`

**Interfaces:**
- Consumes: `useTheme()` from `../theme/ThemeContext`; `expo-haptics`.
- Produces: unchanged public props — `ImagePickerComponent { onImageSelected, disabled? }`, `PromptInput { onSubmit, disabled? }`. Task 8 relies on these staying identical.

- [ ] **Step 1: ImagePickerComponent — replace the render + styles**

Keep `pickFromGallery` and `takePhoto` logic exactly as-is, but add at the top of each (first line inside the function body): `Haptics.selectionAsync();`

Add imports:

```typescript
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeContext';
```

Inside the component, before the return: `const { colors, borderRadius: br } = useTheme();`

Replace the whole `return (...)` block with:

```typescript
  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: colors.text }]}>New Edit</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Start from your library or the camera
      </Text>

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[
            styles.button,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: br.lg,
            },
          ]}
          onPress={pickFromGallery}
          disabled={disabled || isLoading}
          activeOpacity={0.7}
        >
          {isLoading ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <>
              <Ionicons name="images-outline" size={28} color={colors.primary} />
              <Text style={[styles.buttonText, { color: colors.text }]}>Library</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.button,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: br.lg,
            },
          ]}
          onPress={takePhoto}
          disabled={disabled || isLoading}
          activeOpacity={0.7}
        >
          {isLoading ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <>
              <Ionicons name="camera-outline" size={28} color={colors.primary} />
              <Text style={[styles.buttonText, { color: colors.text }]}>Camera</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
```

Replace the `styles` object with:

```typescript
const styles = StyleSheet.create({
  container: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    width: '100%',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    marginBottom: 24,
    textAlign: 'center',
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 16,
    width: '100%',
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8,
  },
});
```

- [ ] **Step 2: PromptInput — full rewrite**

Full new content of `frontend/src/components/PromptInput.tsx`:

```typescript
/**
 * Prompt Input — natural-language edit description with preset chips.
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useTheme } from '../theme/ThemeContext';

interface PromptInputProps {
  onSubmit: (prompt: string) => void;
  disabled?: boolean;
}

const PRESET_PROMPTS = [
  { label: 'Vintage Film', prompt: 'Apply a warm vintage film look with faded colors' },
  { label: 'Cyberpunk', prompt: 'Apply cyberpunk neon style with high contrast and blue/pink tones' },
  { label: 'Bright & Contrasty', prompt: 'Increase brightness and contrast for a punchy look' },
  { label: 'Soft Dreamy', prompt: 'Soft dreamy look with reduced contrast and warm tones' },
];

export const PromptInput: React.FC<PromptInputProps> = ({
  onSubmit,
  disabled = false,
}) => {
  const { colors, borderRadius: br } = useTheme();
  const [customPrompt, setCustomPrompt] = useState('');

  const handleSubmit = useCallback(() => {
    const trimmed = customPrompt.trim();
    if (!trimmed) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onSubmit(trimmed);
  }, [customPrompt, onSubmit]);

  const handlePreset = useCallback(
    (prompt: string) => {
      Haptics.selectionAsync();
      onSubmit(prompt);
    },
    [onSubmit],
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.title, { color: colors.text }]}>Describe Your Edit</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Tell Latitude how the image should look
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsContainer}
      >
        {PRESET_PROMPTS.map((preset, idx) => (
          <TouchableOpacity
            key={idx}
            style={[
              styles.chip,
              {
                backgroundColor: colors.primaryLight,
                borderColor: colors.primary,
              },
            ]}
            onPress={() => handlePreset(preset.prompt)}
            disabled={disabled}
            activeOpacity={0.7}
          >
            <Text style={[styles.chipText, { color: colors.primary }]}>
              {preset.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.border,
            color: colors.text,
            borderRadius: br.md,
          },
        ]}
        placeholder="e.g., Warm vintage film with soft contrast..."
        placeholderTextColor={colors.textSecondary}
        value={customPrompt}
        onChangeText={setCustomPrompt}
        multiline
        maxLength={500}
        editable={!disabled}
        returnKeyType="default"
      />

      <TouchableOpacity
        style={[
          styles.submitButton,
          { backgroundColor: colors.primary, borderRadius: br.md },
          (!customPrompt.trim() || disabled) && styles.submitButtonDisabled,
        ]}
        onPress={handleSubmit}
        disabled={!customPrompt.trim() || disabled}
        activeOpacity={0.7}
      >
        <Ionicons name="sparkles-outline" size={20} color={colors.textInverse} />
        <Text style={[styles.submitButtonText, { color: colors.textInverse }]}>
          Apply Edit
        </Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    marginBottom: 16,
  },
  chipsScroll: { marginBottom: 12 },
  chipsContainer: { flexDirection: 'row', gap: 8, paddingRight: 16 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  input: {
    padding: 14,
    fontSize: 15,
    minHeight: 60,
    textAlignVertical: 'top',
    borderWidth: 1,
    marginBottom: 12,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  submitButtonDisabled: { opacity: 0.4 },
  submitButtonText: { fontSize: 16, fontWeight: '600' },
});
```

- [ ] **Step 3: Verify**

```bash
cd frontend
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/ImagePickerComponent.tsx frontend/src/components/PromptInput.tsx
git commit -m "feat: theme-token reskin of image picker and prompt input

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: Reskin ProcessingOverlay and ErrorView

**Files:**
- Modify: `frontend/src/components/ProcessingOverlay.tsx`
- Modify: `frontend/src/components/ErrorView.tsx`

**Interfaces:**
- Consumes: `useTheme()`.
- Produces: unchanged public props — `ProcessingOverlay { visible, statusText? }`, `ErrorView { error, onRetry, onReset }`.

- [ ] **Step 1: ProcessingOverlay — theme the colors**

Keep all animation logic. Add import `import { useTheme } from '../theme/ThemeContext';` and inside the component `const { colors } = useTheme();`. Then:

- On the `overlay` View: `style={[styles.overlay, { backgroundColor: colors.overlay }]}`
- On the `card` View: `style={[styles.card, { backgroundColor: colors.surface }]}`
- On the icon container Animated.View, append `{ backgroundColor: colors.primaryLight }` to its style array
- Sparkles icon: `color={colors.primary}` (name stays `sparkles-outline`)
- Title Text: `style={[styles.title, { color: colors.text }]}`
- Status Text: `style={[styles.statusText, { color: colors.textSecondary }]}`
- Each inactive step dot: `style={[styles.stepDot, { backgroundColor: colors.divider }]}`; the active dot: `style={[styles.stepDot, styles.stepDotActive, { backgroundColor: colors.primary }]}`
- Hint Text: `style={[styles.hint, { color: colors.textSecondary }]}`
- In the `styles` object, delete the now-overridden hardcoded `backgroundColor`/`color` values from `overlay`, `card`, `iconContainer`, `title`, `statusText`, `stepDot`, `stepDotActive` (keep the size/layout values), and delete `color` from `hint`. Also change the copy `'AI is processing your image...'` default to `'Developing your image...'` and the hint text to `'Compiling and applying your edit...'`.

- [ ] **Step 2: ErrorView — theme the colors**

Add import `import { useTheme } from '../theme/ThemeContext';` and `const { colors } = useTheme();` inside the component. Then:

- Container View: `style={[styles.container, { backgroundColor: colors.background }]}`
- Alert icon: `name="alert-circle-outline"`, `color={colors.error}`
- Title: `style={[styles.title, { color: colors.text }]}`
- Message: `style={[styles.message, { color: colors.textSecondary }]}`
- Code label: `style={[styles.codeLabel, { color: colors.textSecondary }]}`
- Code value: `style={[styles.codeValue, { color: colors.error, backgroundColor: colors.surfaceAlt }]}`
- Details container: `style={[styles.detailsContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}` and add `borderWidth: 1` to the `detailsContainer` style (remove its `elevation`/shadow properties)
- Details title: `style={[styles.detailsTitle, { color: colors.textSecondary }]}`
- Details text: `style={[styles.detailsText, { color: colors.textSecondary }]}`
- Retry button: `style={[styles.retryButton, { backgroundColor: colors.error }]}`, icon `name="refresh-outline"`, text `style={[styles.retryButtonText, { color: '#ffffff' }]}`
- Reset button: `style={[styles.resetButton, { backgroundColor: colors.surface, borderColor: colors.primary }]}`, icon `color={colors.primary}`, text `style={[styles.resetButtonText, { color: colors.primary }]}`
- In `styles`, delete all hardcoded color values that are now passed inline (keep layout values). Delete `elevation` from `retryButton`.

- [ ] **Step 3: Verify**

```bash
cd frontend
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/ProcessingOverlay.tsx frontend/src/components/ErrorView.tsx
git commit -m "feat: theme-token reskin of processing overlay and error view

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 7: Navigation scaffolding + HomeScreen

**Files:**
- Create: `frontend/src/navigation/types.ts`
- Create: `frontend/src/screens/HomeScreen.tsx`
- Modify: `frontend/App.tsx`

**Interfaces:**
- Consumes: `historyStore.listEntries()` and `HistoryEntry` from Task 3; theme from Task 2.
- Produces (consumed by Task 8):
  - `RootStackParamList = { Home: undefined; Editor: { replayEntry?: HistoryEntry } | undefined }` in `src/navigation/types.ts`.
  - App.tsx registers routes named exactly `"Home"` and `"Editor"`. At this task's end the OLD EditorScreen (no props) is still mounted at `"Editor"` — that works because its props are all-optional until Task 8.

- [ ] **Step 1: Install navigation dependencies**

```bash
cd frontend
npx expo install @react-navigation/native @react-navigation/native-stack
```

Expected: both packages added to `package.json`; no peer-dependency warnings for `react-native-screens`/`react-native-safe-area-context` (already installed).

- [ ] **Step 2: Create `frontend/src/navigation/types.ts`**

```typescript
/**
 * Navigation route/param definitions for the Latitude stack.
 */

import type { HistoryEntry } from '../services/historyStore';

export type RootStackParamList = {
  Home: undefined;
  /** Editor without params = new edit; with replayEntry = read-only replay. */
  Editor: { replayEntry?: HistoryEntry } | undefined;
};
```

- [ ] **Step 3: Create `frontend/src/screens/HomeScreen.tsx`**

```typescript
/**
 * Home Screen — Latitude's entry point.
 * Wordmark header, grid of past edits from the history store, empty state,
 * and the "New Edit" call to action.
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  Dimensions,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useTheme } from '../theme/ThemeContext';
import { historyStore, HistoryEntry } from '../services/historyStore';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

const { width: screenWidth } = Dimensions.get('window');
const GRID_GAP = 12;
const H_PADDING = 16;
const TILE_WIDTH = (screenWidth - H_PADDING * 2 - GRID_GAP) / 2;

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { colors, spacing: sp, borderRadius: br } = useTheme();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      historyStore
        .listEntries()
        .then((list) => {
          if (active) setEntries(list);
        })
        .catch((e) => console.warn('history load failed', e));
      return () => {
        active = false;
      };
    }, []),
  );

  const startNewEdit = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate('Editor');
  }, [navigation]);

  const openEntry = useCallback(
    (entry: HistoryEntry) => {
      Haptics.selectionAsync();
      navigation.navigate('Editor', { replayEntry: entry });
    },
    [navigation],
  );

  const renderTile = useCallback(
    ({ item }: { item: HistoryEntry }) => (
      <TouchableOpacity
        style={[
          styles.tile,
          {
            width: TILE_WIDTH,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: br.md,
          },
        ]}
        onPress={() => openEntry(item)}
        activeOpacity={0.8}
      >
        <Image
          source={{ uri: item.afterPath }}
          style={[styles.tileImage, { backgroundColor: colors.surfaceAlt }]}
          resizeMode="cover"
        />
        <View style={styles.tileMeta}>
          <Text
            style={[styles.tilePrompt, { color: colors.text }]}
            numberOfLines={2}
          >
            {item.prompt}
          </Text>
          <Text style={[styles.tileDate, { color: colors.textSecondary }]}>
            {formatDate(item.timestamp)}
          </Text>
        </View>
      </TouchableOpacity>
    ),
    [colors, br, openEntry],
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[styles.wordmark, { color: colors.text }]}>LATITUDE</Text>
        <Text style={[styles.tagline, { color: colors.textSecondary }]}>
          AI-powered photo grading
        </Text>
      </View>

      {entries.length === 0 ? (
        <View style={styles.emptyState}>
          <View
            style={[
              styles.emptyIcon,
              { backgroundColor: colors.primaryLight, borderRadius: br.full },
            ]}
          >
            <Ionicons name="aperture-outline" size={56} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            No edits yet
          </Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            Your finished edits will appear here.{'\n'}Start by creating your first one.
          </Text>
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => item.id}
          renderItem={renderTile}
          numColumns={2}
          columnWrapperStyle={{ gap: GRID_GAP }}
          contentContainerStyle={{
            paddingHorizontal: H_PADDING,
            paddingBottom: 120,
            gap: GRID_GAP,
          }}
          showsVerticalScrollIndicator={false}
        />
      )}

      <View style={[styles.ctaContainer, { paddingHorizontal: sp.md }]}>
        <TouchableOpacity
          style={[
            styles.ctaButton,
            { backgroundColor: colors.primary, borderRadius: br.md },
          ]}
          onPress={startNewEdit}
          activeOpacity={0.8}
        >
          <Ionicons name="add-outline" size={22} color={colors.textInverse} />
          <Text style={[styles.ctaText, { color: colors.textInverse }]}>
            New Edit
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 20,
  },
  wordmark: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 6,
  },
  tagline: {
    fontSize: 13,
    letterSpacing: 0.5,
    marginTop: 4,
  },
  tile: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  tileImage: {
    width: '100%',
    aspectRatio: 1,
  },
  tileMeta: { padding: 10 },
  tilePrompt: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  tileDate: {
    fontSize: 11,
    marginTop: 4,
    letterSpacing: 0.5,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  ctaContainer: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
```

- [ ] **Step 4: Rewrite `frontend/App.tsx`**

```typescript
/**
 * Latitude — React Native Expo application entry point.
 * Providers (gestures, theme) + a native-stack navigator: Home <-> Editor.
 */

import React from 'react';
import { StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { HomeScreen } from './src/screens/HomeScreen';
import { EditorScreen } from './src/screens/EditorScreen';
import type { RootStackParamList } from './src/navigation/types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const RootNavigator: React.FC = () => {
  const { colors, isDark } = useTheme();

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme : DefaultTheme).colors,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      primary: colors.primary,
      border: colors.border,
    },
  };

  return (
    <NavigationContainer theme={navTheme}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
        translucent
      />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="Editor" component={EditorScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <RootNavigator />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
```

- [ ] **Step 5: Verify**

```bash
cd frontend
npx tsc --noEmit
```

Expected: zero errors. (The old `EditorScreen` is `React.FC` with no required props, so it is a valid screen component; it still renders its own IDLE phase until Task 8 — the app remains functional at this commit.)

- [ ] **Step 6: Commit**

```bash
git add frontend/App.tsx frontend/src/navigation/types.ts frontend/src/screens/HomeScreen.tsx frontend/package.json frontend/package-lock.json
git commit -m "feat: Home screen with history grid + native-stack navigation

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 8: EditorScreen rework — themed phases, history save, replay mode

**Files:**
- Modify: `frontend/src/screens/EditorScreen.tsx` (full rewrite below)

**Interfaces:**
- Consumes: `RootStackParamList` (Task 7), `historyStore.saveEntry` + `HistoryEntry` (Task 3), new `ResultView` props (Task 4), `useTheme()` (Task 2), unchanged `useAppState`, unchanged component props (Tasks 5–6).
- Produces: `EditorScreen: React.FC<NativeStackScreenProps<RootStackParamList, 'Editor'>>` — the component App.tsx already mounts.

Behavior notes locked in by the spec:
- The reducer is untouched. Its `IDLE` phase now renders the picker UI *inside* Editor (Home replaced the old standalone hero screen).
- `replayEntry` route param → render only a read-only `ResultView` (file URIs, full before/after slider, "Back to Home").
- On `PROCESSING_SUCCESS`, fire-and-forget `historyStore.saveEntry(...)` — never block, `console.warn` on failure.
- "Edit Another Image" / error "Start Over" → `navigation.goBack()` (Home refreshes via its `useFocusEffect`).

- [ ] **Step 1: Rewrite the file**

Full new content of `frontend/src/screens/EditorScreen.tsx`:

```typescript
/**
 * Editor Screen — pick image -> describe edit -> process -> result.
 * Also serves read-only replays of history entries via route params.
 * The 4-phase state machine lives in useAppState; this screen renders it.
 */

import React, { useCallback, useRef, useEffect } from 'react';
import {
  View,
  StyleSheet,
  SafeAreaView,
  Image,
  Text,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Animated, { FadeIn } from 'react-native-reanimated';

import { AppState, SelectedImage, ErrorResponse } from '../types';
import { useAppState } from '../hooks/useAppState';
import { apiClient, ApiError } from '../services/api';
import { historyStore } from '../services/historyStore';
import { useTheme } from '../theme/ThemeContext';
import type { RootStackParamList } from '../navigation/types';
import { ImagePickerComponent } from '../components/ImagePickerComponent';
import { PromptInput } from '../components/PromptInput';
import { ProcessingOverlay } from '../components/ProcessingOverlay';
import { ResultView } from '../components/ResultView';
import { ErrorView } from '../components/ErrorView';

type Props = NativeStackScreenProps<RootStackParamList, 'Editor'>;

export const EditorScreen: React.FC<Props> = ({ navigation, route }) => {
  const replayEntry = route.params?.replayEntry;
  const { colors, borderRadius: br } = useTheme();
  const {
    state,
    selectedImage,
    resultImageBase64,
    processingTimeMs,
    operationsApplied,
    error,
    dispatch,
  } = useAppState();

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      apiClient.cancelRequests();
    };
  }, []);

  const handleImageSelected = useCallback(
    (image: SelectedImage) => {
      dispatch({ type: 'SELECT_IMAGE', payload: image });
    },
    [dispatch],
  );

  const handlePromptSubmit = useCallback(
    async (prompt: string) => {
      if (!selectedImage) return;

      dispatch({ type: 'START_PROCESSING' });

      const abortController = new AbortController();
      abortRef.current = abortController;

      try {
        const response = await apiClient.nlpProcess(
          selectedImage.uri,
          selectedImage.fileName || 'photo.jpg',
          selectedImage.mimeType,
          prompt,
          abortController.signal,
        );

        if (!abortController.signal.aborted) {
          dispatch({ type: 'PROCESSING_SUCCESS', payload: response });
          // Fire-and-forget: history must never block the result render.
          historyStore
            .saveEntry({
              prompt,
              processingTimeMs: response.processing_time_ms,
              operationsApplied: response.operations_applied,
              beforeUri: selectedImage.uri,
              afterBase64: response.image_base64,
            })
            .catch((e) => console.warn('history save failed', e));
        }
      } catch (err: any) {
        if (abortController.signal.aborted) {
          dispatch({ type: 'CANCEL_PROCESSING' });
          return;
        }

        let errorResponse: ErrorResponse;
        if (err instanceof ApiError) {
          errorResponse = err.errorResponse;
        } else if (err.name === 'AbortError') {
          dispatch({ type: 'CANCEL_PROCESSING' });
          return;
        } else {
          errorResponse = {
            error_code: 'network_error',
            message:
              err?.message ||
              'Could not connect to the server. Please check your connection and try again.',
            timestamp: new Date().toISOString(),
          };
        }

        dispatch({ type: 'PROCESSING_ERROR', payload: errorResponse });
      } finally {
        abortRef.current = null;
      }
    },
    [selectedImage, dispatch],
  );

  const handleRetry = useCallback(() => {
    dispatch({ type: 'RECOVER_FROM_ERROR' });
  }, [dispatch]);

  const handleDone = useCallback(() => {
    apiClient.cancelRequests();
    navigation.goBack();
  }, [navigation]);

  // ------------------------------------------------------------------
  // Read-only replay of a history entry
  // ------------------------------------------------------------------

  if (replayEntry) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <BackButton onPress={handleDone} />
        <ResultView
          resultImageUri={replayEntry.afterPath}
          beforeImageUri={replayEntry.beforePath}
          processingTimeMs={replayEntry.processingTimeMs}
          operationsApplied={replayEntry.operationsApplied}
          onReset={handleDone}
          resetLabel="Back to Home"
        />
      </SafeAreaView>
    );
  }

  // ------------------------------------------------------------------
  // Live editing flow
  // ------------------------------------------------------------------

  const renderContent = () => {
    switch (state) {
      case AppState.IDLE:
        return (
          <View style={styles.centeredContainer}>
            <ImagePickerComponent onImageSelected={handleImageSelected} />
          </View>
        );

      case AppState.IMAGE_SELECTED:
        return (
          <View style={styles.flexContainer}>
            <View style={styles.previewContainer}>
              <Image
                source={{ uri: selectedImage?.uri }}
                style={[
                  styles.previewImage,
                  { backgroundColor: colors.surfaceAlt, borderRadius: br.lg },
                ]}
                resizeMode="contain"
              />
              <View
                style={[
                  styles.imageInfo,
                  { backgroundColor: colors.surfaceAlt, borderRadius: br.sm },
                ]}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color={colors.success} />
                <Text style={[styles.imageInfoText, { color: colors.textSecondary }]}>
                  {selectedImage?.fileName || 'Image selected'} —{' '}
                  {selectedImage?.width}×{selectedImage?.height}
                </Text>
              </View>
            </View>
            <PromptInput onSubmit={handlePromptSubmit} />
          </View>
        );

      case AppState.UPLOADING_AND_PROCESSING:
        return (
          <View style={styles.flexContainer}>
            {selectedImage && (
              <Image
                source={{ uri: selectedImage.uri }}
                style={[StyleSheet.absoluteFill, styles.blurredBackground]}
                blurRadius={20}
              />
            )}
            <ProcessingOverlay visible={true} />
          </View>
        );

      case AppState.RENDERING_RESULT:
        return (
          <ResultView
            resultImageUri={`data:image/jpeg;base64,${resultImageBase64 || ''}`}
            beforeImageUri={selectedImage?.uri}
            processingTimeMs={processingTimeMs || 0}
            operationsApplied={operationsApplied || []}
            onReset={handleDone}
            resetLabel="Done"
          />
        );

      case AppState.CRITICAL_EXCEPTION_RECOVERY:
        return error ? (
          <ErrorView error={error} onRetry={handleRetry} onReset={handleDone} />
        ) : (
          <View style={styles.centeredContainer}>
            <ImagePickerComponent onImageSelected={handleImageSelected} />
          </View>
        );

      default:
        return (
          <View style={styles.centeredContainer}>
            <ImagePickerComponent onImageSelected={handleImageSelected} />
          </View>
        );
    }
  };

  const showBack =
    state === AppState.IDLE || state === AppState.IMAGE_SELECTED;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      {showBack && <BackButton onPress={handleDone} />}
      {/* Keyed on `state` so each phase change remounts with a cross-fade. */}
      <Animated.View
        key={state}
        entering={FadeIn.duration(220)}
        style={styles.container}
      >
        {renderContent()}
      </Animated.View>
    </SafeAreaView>
  );
};

// ---------------------------------------------------------------------------
// Back chevron (headers are hidden on the stack)
// ---------------------------------------------------------------------------

const BackButton: React.FC<{ onPress: () => void }> = ({ onPress }) => {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={styles.backButton}
      onPress={onPress}
      activeOpacity={0.7}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
    >
      <Ionicons name="chevron-back-outline" size={26} color={colors.text} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  flexContainer: { flex: 1 },
  centeredContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignSelf: 'flex-start',
  },
  previewContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  previewImage: {
    width: '100%',
    height: '80%',
  },
  imageInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  imageInfoText: {
    fontSize: 12,
    fontWeight: '500',
  },
  blurredBackground: { opacity: 0.6 },
});
```

- [ ] **Step 2: Verify**

```bash
cd frontend
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Lint**

```bash
cd frontend
npm run lint
```

Expected: no new errors introduced by this rewrite (pre-existing warnings elsewhere are acceptable — report them, don't fix unrelated files).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/screens/EditorScreen.tsx
git commit -m "feat: themed Editor flow with history save and replay mode

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 9: Manual verification pass

No automated frontend tests exist (out of scope per spec). This task exercises the whole flow in the running app.

**Files:** none (verification only; fix-forward any issues found and commit fixes individually).

- [ ] **Step 1: Type + lint gate**

```bash
cd frontend
npx tsc --noEmit
npm run lint
```

Expected: zero type errors; lint no worse than baseline.

- [ ] **Step 2: Start the app**

Backend (separate terminal): `cd backend && venv\Scripts\activate && uvicorn app.main:app --host 0.0.0.0 --port 8000`
Frontend: `cd frontend && npx expo start` then open on Android emulator (`a`) or Expo Go.

- [ ] **Step 3: Walk the checklist**

1. App opens on **Home**: "LATITUDE" wordmark, empty state ("No edits yet"), amber "New Edit" button, charcoal background in dark mode.
2. Tap **New Edit** → Editor opens with Library/Camera cards and a back chevron; back returns to Home.
3. Pick an image → preview + prompt input appear, themed (no white-on-white or indigo remnants).
4. Submit a preset chip → processing overlay (themed card, amber sparkles) → result with **before/after slider working** (this was broken before — the original image now shows on the left of the slider).
5. Save and Share both work from the result.
6. Tap **Done** → back on Home → the new edit appears as a grid tile (thumbnail + prompt + date).
7. Tap the tile → replay opens instantly (no reprocessing), before/after slider works from persisted files, "Back to Home" returns.
8. Kill and relaunch the app → history persists.
9. Stop the backend, attempt an edit → themed ErrorView with Retry / Start Over; Retry returns to the prompt; Start Over returns Home.
10. Toggle device light mode → warm-white light theme renders correctly (no unreadable text).

- [ ] **Step 4: Final commit (if any fixes were made) and report**

Report each checklist item's pass/fail status honestly. Do not mark this task complete with failing items.
