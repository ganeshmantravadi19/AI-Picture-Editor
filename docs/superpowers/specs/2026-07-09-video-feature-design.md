# Latitude Video Feature — Design Spec

**Date:** 2026-07-09
**Status:** Approved by user (brainstorm 2026-07-09)
**Supersedes:** the ad-hoc video implementation added in commits `d2a062b`/`d8522fa` (backend `app/video/*`, `app/router/video.py`, frontend `VideoCreator.tsx`). That code is replaced, not patched.

## Purpose

Let users create styled videos inside Latitude two ways:

1. **Slideshow** — pick 2–100 photos → styled video with cross-fade transitions.
2. **Restyle** — upload an existing video → the same effects applied to every frame.

Effect selection follows the app's identity: a natural-language prompt box (compiled to a pipeline by the existing DeepSeek service), plus one-tap presets that prefill known pipelines without a DeepSeek call.

When a video finishes, the user can **play it in-app**, **save it to the camera roll**, and it **appears in the Home history grid** with a play badge. (No share sheet in v1.)

## Why job-based (decision record)

Video processing takes seconds (slideshows) to minutes (restyle). The replaced implementation ran synchronously inside `async def`, freezing the whole API, returned base64 MP4s in JSON, cached videos in a process-global dict, and encoded `mp4v` — a codec iPhones and browsers largely cannot play. The user chose a **job-based architecture** over one-shot threaded requests: real progress, real cancellation, bounded memory, playable output.

## Architecture amendments (binding)

- **Zero-disk-IO exception for video.** Images remain fully in-memory. Video encoding streams through FFmpeg and writes output to a managed scratch directory (`<system temp>/latitude_video/`). A TTL sweep (30 minutes) runs at job creation; the job registry is capped (drop oldest completed beyond 20).
- **Single-worker constraint.** The job registry is in-process memory. Running uvicorn with multiple workers breaks job lookup. Document in CLAUDE.md / config comments; do not build distributed state in v1.
- **H.264 via `imageio-ffmpeg`** (new backend dependency; wheel bundles the ffmpeg binary — no system install). Output: `libx264`, `yuv420p`, `+faststart`. `mp4v`, `output_codec` selection, and `video_base64` are removed.

## Backend

### Components

```
backend/app/video/
├── jobs.py       # VideoJobManager: registry, worker-thread dispatch, TTL sweep, cancel flags
├── engine.py     # rewritten: streaming frame producers → ffmpeg encoder; progress + cancel callbacks
└── schemas.py    # rewritten: job schemas below
backend/app/router/video.py   # rewritten: the 4 endpoints below
```

### Job model

```python
class VideoJob:
    job_id: str            # uuid4
    status: queued | processing | completed | failed | cancelled
    frames_done: int
    total_frames: int      # known up-front for both modes
    error_message: str | None
    output_path: str | None      # scratch-dir MP4 when completed
    thumbnail_b64: str | None    # small JPEG (~320px wide) of first processed frame
    created_at: datetime         # drives TTL sweep
    cancel_event: threading.Event
```

Processing runs via `asyncio.to_thread` (or a dedicated `ThreadPoolExecutor(max_workers=1)` — one video job at a time; additional jobs queue). The engine calls `progress_cb(frames_done)` per frame and checks `cancel_event` per frame.

### Endpoints

| Method | Path | Body | Returns |
|--------|------|------|---------|
| POST | `/api/v1/video/jobs` | multipart, see below | `202 {job_id, total_frames}` |
| GET | `/api/v1/video/jobs/{id}` | — | `{status, frames_done, total_frames, progress_pct, error_message, video_url, thumbnail_b64, duration_seconds}` |
| GET | `/api/v1/video/jobs/{id}/download` | — | `FileResponse` MP4 |
| DELETE | `/api/v1/video/jobs/{id}` | — | cancels if running; deletes output; `204` |

**POST form fields:**
- `mode`: `"slideshow"` | `"restyle"`
- `files`: 2–100 images (slideshow) or exactly 1 video ≤200 MB (restyle). Images may be HEIC (pillow-heif already registered). Enforce `max_upload_bytes` per file.
- `prompt` (optional string) **xor** `effects_json` (optional JSON array of `FrameEffect`). Both present → 422. Neither → no effects (plain slideshow / passthrough restyle is valid for slideshow, 422 for restyle since it would be a no-op).
- `fps`: int 1–60, default 24 (slideshow) / source fps (restyle — `fps` ignored in restyle; output preserves source rate).
- `transition_frames`: int 0–60, default 15 (slideshow only).

**Prompt compilation** happens inside the POST handler *before* the job is created (so compile errors return synchronously as 422 with DeepSeek's message, and the job never starts). Reuses the existing `services/deepseek.py` compile path; resulting operations apply to all frames (`start_frame=0, end_frame=-1`).

### Engine rewrite (memory-bounded)

- **Slideshow:** decode images one at a time; a generator yields (styled frame, cross-fade frames) directly into the encoder pipe. Never hold more than two decoded frames.
- **Restyle:** source video bytes go to one scratch temp file (OpenCV `VideoCapture` requires a path); frames read → pipeline → piped to ffmpeg one at a time. Temp input deleted in `finally`.
- Encoder: `imageio_ffmpeg.write_frames(path, size, fps=fps, codec='libx264', pix_fmt_out='yuv420p', output_params=['-movflags', '+faststart'])` — frames written RGB.
- `total_frames` computed up-front: slideshow = `n + (n-1)*transition_frames`; restyle = `CAP_PROP_FRAME_COUNT`.
- Thumbnail: JPEG-encode the first processed frame, resized to 320px wide, base64 into the job record.

### Deleted

`POST /video/process`, `POST /video/generate-from-images`, `GET /video/download/{id}`, `_video_store`, `video_base64`, `output_codec`, `quality` (CRF is fixed by libx264 defaults in v1), `VideoFromImagesJsonRequest`/`ImagePayload`.

## Frontend

### New dependencies

`expo-video` (playback), `expo-media-library` (save to gallery). Install via `npx expo install`.

### VideoCreator rewrite (`src/screens/VideoCreator.tsx`)

Latitude design language throughout (theme tokens, outline icons only). Four visual states in one screen (mirrors the photo editor's state-machine feel):

1. **Compose:** segmented source choice — "Photos → Video" / "Restyle a video". Photo mode: multi-pick (`['images']` mediaTypes), thumbnail strip. Restyle mode: single video pick. Below: `PromptInput`-styled prompt box + preset chips (Vintage Film, Cyberpunk, Bright Pop, None — prefill `effects_json`; typing a prompt deselects chips and vice-versa). FPS row (slideshow only). Generate button.
2. **Generating:** progress bar + `frames_done/total_frames` + percent, polled every 1 s from `GET /jobs/{id}`. Cancel button → `DELETE /jobs/{id}` → back to Compose. Unmount (back navigation) also cancels the job and stops polling. Poll errors: tolerate 3 consecutive failures before surfacing an error.
3. **Result:** download MP4 via `expo-file-system/legacy` `downloadAsync` into `documentDirectory/videos/<job_id>.mp4`, then render `expo-video` player (native + web). Buttons: **Save to gallery** (`expo-media-library`, with permission ask), **New video**. History entry written fire-and-forget on arrival here.
4. **Error:** message + Retry (re-submits same inputs) + Back.

### api.ts

Replace `generateVideoFromImages` with: `createVideoJob(params) → {jobId, totalFrames}`, `getVideoJob(jobId)`, `cancelVideoJob(jobId)`, `videoDownloadUrl(jobId)`. Each call owns its AbortController (per-request, not shared).

### History integration

`HistoryEntry` gains:

```typescript
kind?: 'photo' | 'video';   // absent/undefined ⇒ 'photo' (no migration needed)
videoPath?: string;          // filename in documentDirectory/videos/, absolute path computed at read (same pattern as images)
```

For video entries: `prompt` = the prompt or preset label; `beforePath` unused; `afterPath` = the saved thumbnail JPEG (written from `thumbnail_b64`), so the existing Home grid renders it unchanged. HomeScreen overlays a `play-circle-outline` badge when `kind === 'video'`. Tapping a video tile navigates to `VideoCreator` with `{ replayVideo: { videoPath, prompt } }` route param, which opens directly in the Result state playing the local file. If the file is missing (cleared storage), show the Error state with "Video no longer on this device" — history writes/reads stay fire-and-forget and must never crash Home.

`RootStackParamList` change: `VideoCreator: { replayVideo?: { videoPath: string; prompt: string } } | undefined`.

## Error handling summary

| Failure | Behavior |
|---------|----------|
| DeepSeek compile fails | POST returns 422 with message; job never created; Compose shows error inline |
| Frame processing throws | job → `failed` with message; Result-Error state with Retry |
| Client disappears mid-job | TTL sweep removes output ≤30 min later; registry cap bounds memory |
| Poll network blips | 3 strikes before surfacing |
| Cancel / back-navigate | `DELETE` job, engine stops at next frame via cancel event |
| Download/save fails | Error state; job output still on server until TTL, Retry re-downloads |
| History write fails | `console.warn` only — never blocks the video flow (existing rule) |

## Testing

- **Backend (pytest, new `backend/tests/test_video_jobs.py`):** job lifecycle (create → progress increments → completed → download 200 → TTL sweep removes → 404); cancel mid-job → `cancelled`, output gone; validation (1 image, 101 images, prompt+effects both set, oversize file); one real end-to-end: 2 tiny images → output has an MP4 `ftyp` box, and `cv2.VideoCapture` opens it reporting the expected frame count (proves a decodable H.264 file, not just bytes).
- **Frontend:** `npx tsc --noEmit` zero errors; `npx expo export --platform web` succeeds; manual checklist appended to Task 9 (compose both modes, progress + cancel, playback, save to gallery, history tile + replay, missing-file replay).

## Non-goals (v1)

Share sheet; per-frame-range effect editing UI; audio tracks; multiple concurrent jobs per client; distributed/multi-worker job state; job persistence across server restarts; video trimming.
