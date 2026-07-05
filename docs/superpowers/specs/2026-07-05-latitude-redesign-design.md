# Latitude Redesign — Design Spec

Date: 2026-07-05
Status: Approved by user, ready for implementation planning

## Problem

The app ("AI Picture Editor") has a working end-to-end pipeline but an inconsistent,
unpolished UI. A dark-mode-aware theme system (`ThemeContext.tsx`) with spacing,
typography, and border-radius tokens already exists, along with a few polished
animated components (`BeforeAfterSlider`, `ZoomableView`, haptics), but only
`ResultView.tsx` actually uses them. `EditorScreen.tsx`, `ImagePickerComponent.tsx`,
and `PromptInput.tsx` use flat hardcoded colors, no dark mode, no motion — producing
a jarring "one nice screen, three plain ones" experience. There is also no persistent
history: every result is thrown away once the user resets.

Additionally, the name "AI Picture Editor" is generic and was called out as needing
something more intuitive/brandable.

## Goals

1. Rename the app to **Latitude**.
2. Full concept reset of the visual identity: premium, dark-first, editorial photo-tool
   aesthetic (Lightroom/Darkroom/VSCO register) rather than generic-app styling.
3. Add a Home/gallery screen as the new entry point, showing history of past edits,
   with a "New Edit" action that pushes into the existing Editor flow.
4. Persist edit history locally (both before and after images) so users can revisit
   past results with the full before/after comparison.
5. Bring every screen/component up to the same design quality bar `ResultView.tsx`
   already demonstrates (theme tokens, motion, haptics).

## Non-Goals

- No backend changes. This is frontend-only (`frontend/`).
- No cloud sync / account system for history — local device storage only.
- No automated frontend test suite addition (manual verification via running app,
  consistent with current project state — no frontend tests exist today).
- No change to the core state machine logic in `useAppState.ts` (`IMAGE_SELECTED` →
  `UPLOADING_AND_PROCESSING` → `RENDERING_RESULT` / `CRITICAL_EXCEPTION_RECOVERY`) —
  only where in the navigation hierarchy that flow is mounted, and its visuals.

## Naming

App renamed to **Latitude** (photography term: tonal/dynamic range). Touches:
- `app.json`: `expo.name`, `expo.slug`, `ios.bundleIdentifier`, `android.package`
  (from `com.aipictureeditor.app` to e.g. `com.latitude.app` — pre-release, no
  installed-base migration concerns), `userInterfaceStyle` from `"light"` to
  `"automatic"`.
- `package.json`: `name` field.
- Hero/wordmark text across the UI (`EditorScreen`, new `HomeScreen`).

## Visual Identity

Direction: dark-first editorial, not generic-app dark mode.

- **Surfaces:** replace the current navy-tinted dark palette (`background: '#0f0f23'`,
  `surface: '#1a1a2e'`) with neutral charcoal/near-black so photos of any hue read
  cleanly against the chrome instead of competing with a blue tint.
- **Accent:** replace the indigo primary (`#4361ee`) with a single warm amber/bronze
  accent — evokes darkroom/editorial tooling rather than generic SaaS blue.

Concrete dark-mode token values (light mode keeps today's structure, re-tinted to match):

| Token | Current | New |
|---|---|---|
| `background` | `#0f0f23` | `#121212` |
| `surface` | `#1a1a2e` | `#1c1c1e` |
| `surfaceAlt` | `#16213e` | `#262628` |
| `primary` | `#818cf8` | `#d9a15b` |
| `primaryLight` | `#1e1b4b` | `#3a2e1c` |
| `primaryDark` | `#a5b4fc` | `#f0c088` |
| `border` | `#27272a` | `#333335` |
| `divider` | `#3f3f46` | `#444447` |

Status colors (`success`/`error`/`warning`/`info`) and typography/spacing scales are
unchanged from the current `ThemeContext.tsx` — only the neutral and primary ramps move.
- **Typography:** keep the existing scale (`h1/h2/h3/body/caption/label` in
  `ThemeContext.tsx`) — it's already sound. Increase letter-spacing on `label`/`caption`
  usages and lean on weight contrast (light body copy, bold numerals for metadata) for
  an editorial feel.
- **Light mode:** retained as the system-following secondary mode; dark is the default/
  hero experience.
- **Motion:** cross-fade + slight scale on phase transitions via Reanimated (already a
  dependency); haptics on every primary action (currently only in `ResultView`, extend
  to image pick / prompt submit / errors).
- **Iconography:** standardize on Ionicons `-outline` variants (currently mixed with
  filled) for a lighter line weight consistent with the editorial tone.

## Information Architecture

```
Home (new)                          Editor (existing flow, reskinned)
+----------------------+             +----------------------------+
| "Latitude" wordmark   |--New Edit-->| IMAGE_SELECTED             |
| Recent edits grid     |             | UPLOADING_AND_PROCESSING   |
| (thumbnail + prompt)  |<--Back------| RENDERING_RESULT           |
| Tap thumbnail ->      |             | CRITICAL_EXCEPTION_RECOVERY|
|   reopens result       |             +----------------------------+
+----------------------+
```

- **Home** is the new entry point, replacing the current bare hero+picker `IDLE`
  phase. Shows a grid (FlatList) of past edits — thumbnail, prompt snippet, timestamp —
  from the history store, an empty state when there are none, and a prominent
  "New Edit" button pushing into the Editor stack.
- **Editor** keeps its existing 4-phase reducer (`useAppState.ts` unchanged) but the
  image-picker step is now triggered by "New Edit" from Home rather than being Home's
  own IDLE render.
- Tapping a Home thumbnail reopens that entry directly in a read-only `RENDERING_RESULT`
  view — no re-processing, full before/after slider available since both images are
  persisted (see Data Layer).
- Navigation: `@react-navigation/native` + `@react-navigation/native-stack` wraps
  `HomeScreen` and `EditorScreen`. Peer deps (`react-native-screens`,
  `react-native-safe-area-context`) are already installed. Native slide transition +
  iOS swipe-back between the two screens.

## Data Layer — History Store

New service `src/services/historyStore.ts`, built on `expo-file-system` (already a
dependency, no new package):

- Storage root: `FileSystem.documentDirectory + 'history/'`.
- Per entry: `{id}-before.jpg` and `{id}-after.jpg` written to that directory.
- Single `index.json` in the same directory: array of
  `{ id, prompt, timestamp, processingTimeMs, operationsApplied, beforePath, afterPath }`.
- `saveEntry(...)`: called from `EditorScreen` right after a successful
  `PROCESSING_SUCCESS` dispatch — copies the original selected image (`selectedImage.uri`)
  to `{id}-before.jpg` via `FileSystem.copyAsync`, writes the base64 result to
  `{id}-after.jpg`, appends to `index.json`. Fire-and-forget; doesn't block the result
  render.
- `listEntries()`: reads and parses `index.json`, most-recent-first. Called on Home
  mount and on focus (`useFocusEffect` from React Navigation) so a newly-created edit
  appears immediately when returning from Editor.
- No entry limit/eviction in v1 (local personal history; can add a cap later if it
  becomes a real constraint).

## File-by-File Plan

| File | Change |
|---|---|
| `app.json`, `package.json` | Rename to Latitude; update slug/bundleId/package; `userInterfaceStyle: "automatic"` |
| `src/theme/ThemeContext.tsx` | New charcoal/amber palette (dark-first); keep light variant structurally identical |
| `App.tsx` | Wrap in `NavigationContainer` + native-stack (`Home`, `Editor`) instead of rendering `EditorScreen` directly |
| `src/screens/HomeScreen.tsx` *(new)* | Wordmark header, history grid, empty state, "New Edit" CTA |
| `src/services/historyStore.ts` *(new)* | `saveEntry`, `listEntries` per Data Layer above |
| `src/screens/EditorScreen.tsx` | Drop the `IDLE` phase render (moves to Home); reskin remaining phases with `useTheme()`; call `historyStore.saveEntry` on success; support a read-only replay mode when opened from a Home thumbnail |
| `src/components/ImagePickerComponent.tsx` | Reskin with theme tokens; replace flat buttons with themed cards + haptics |
| `src/components/PromptInput.tsx` | Reskin with theme tokens (currently fully hardcoded) |
| `src/components/ErrorView.tsx` | Audit during implementation for theme-token usage |
| `src/components/ResultView.tsx` | Support read-only replay mode (hide save-to-history-again affordance when already persisted); no functional change to fresh-result flow |

## Error Handling

No new error surfaces beyond what exists (`ErrorView`, `CRITICAL_EXCEPTION_RECOVERY`).
`historyStore.saveEntry` failures (disk full, permission) are swallowed with a console
warning — history is a nice-to-have persistence layer, not required for the core
edit flow to succeed, so a save failure must never block or interrupt the result screen.

## Testing / Verification

No frontend automated test suite exists today (backend has `pytest`); this redesign
does not add one (confirmed with user — out of scope, would be a separate, sizable
addition of Jest + React Native Testing Library). Verification is manual, via the
`run` skill: launch Expo, exercise Home empty state -> New Edit -> pick image -> submit
prompt -> result -> back to Home -> new thumbnail appears -> tap thumbnail -> replay
with before/after slider -> dark mode and light mode both checked.
