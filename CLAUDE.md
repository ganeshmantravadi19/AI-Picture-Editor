# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**AI Picture Editor** is an enterprise-grade, AI-powered mobile image editing application with a zero-disk IO architecture. The backend uses DeepSeek API to compile natural language prompts into pixel-level image processing pipelines.

**Tech Stack:**
- **Backend:** Python 3.11+ / FastAPI / OpenCV / Pillow / NumPy / Pydantic v2
- **Frontend:** React Native / Expo SDK 51 / TypeScript
- **AI Engine:** DeepSeek API (NLP → JSON pipeline compilation)

## Architecture

### System Flow

```
React Native (Expo) → HTTP multipart upload → FastAPI (async/await)
                                                    ↓
                                              DeepSeek API
                                              (compile NL→JSON)
                                                    ↓
                                              Vision Engine
                                              (OpenCV+Pillow)
                                                    ↓
                                              Base64 JSON response
```

### Zero-Disk IO Pipeline

All image processing happens in memory. No temporary files are written to disk:
1. Image arrives via `multipart/form-data` → read into `io.BytesIO`
2. Pillow decodes to `np.ndarray` (RGB)
3. OpenCV processes via BGR conversion (not RGB)
4. Result encoded to JPEG and base64-encoded in JSON response

**Key constraint:** Color space conversions are critical. Pillow works in RGB; OpenCV expects BGR. Mismatches produce inverted colors.

### Mobile State Machine

```
IDLE → IMAGE_SELECTED → UPLOADING_AND_PROCESSING → RENDERING_RESULT → IDLE
                         ↕ (AbortController)           ↕ (exception recovery)
```

The frontend uses a reducer-based state machine (in `src/hooks/useAppState.ts`) with AbortController for request cancellation.

## Backend Development

### Setup

```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate

# macOS/Linux
source venv/bin/activate

pip install -r requirements.txt
```

### Environment Configuration

Copy `.env.example` to `.env` and set:
- `DEEPSEEK_API_KEY`: Required for NL→pipeline compilation
- `CORS_ORIGINS`: Comma-separated list (default: `http://localhost:8081,http://10.0.2.2:8081,http://192.168.*:*`)
- `MAX_UPLOAD_SIZE_MB`: Image size limit (default: 50)
- `JPEG_QUALITY`: Output JPEG quality (default: 92)
- `HOST`, `PORT`, `LOG_LEVEL`: Server settings

### Running

```bash
# Development (with auto-reload)
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Shortcut (reads config.py defaults)
python -m app.main
```

Interactive API docs: http://localhost:8000/docs

### Testing

```bash
# Run tests (if any exist)
python -m pytest

# Quick validation with sample pipelines
python test_pipeline.py
```

### Docker Build

```bash
docker build -t ai-picture-editor-backend .
docker run -p 8000:8000 --env-file .env ai-picture-editor-backend
```

## Frontend Development

### Setup

```bash
cd frontend
npm install
```

### Configuration

Set environment variables for backend connectivity:
- `EXPO_PUBLIC_API_URL`: Direct backend URL (default: `http://10.0.2.2:8000` for Android emulator)
- `EXPO_PUBLIC_LAN_IP`: For physical devices on same LAN (e.g., `192.168.1.100`)

### Running

```bash
# Start Metro bundler
npx expo start

# Press 'a' for Android emulator, or scan QR code for Expo Go
```

### Building

```bash
# Install EAS CLI (once)
npm install -g eas-cli
eas login

# Development APK
eas build --platform android --profile development

# Production APK
eas build --platform android --profile production
```

### Linting

```bash
npm run lint
```

## Project Structure

### Backend

```
backend/
├── app/
│   ├── main.py                 # FastAPI app, CORS, exception handler
│   ├── config.py               # Settings from environment
│   ├── models/
│   │   ├── types.py            # Enums & data classes (operations, color modes)
│   │   └── schemas.py          # Pydantic v2 models (discriminated union pipelines)
│   ├── engine/
│   │   ├── vision.py           # VisionEngine orchestrator (entry point)
│   │   ├── pipeline.py         # Pipeline executor + operation registry
│   │   └── transforms.py       # Pixel-level operations (contrast, brightness, filters)
│   ├── router/
│   │   ├── health.py           # /health endpoint
│   │   ├── process.py          # /api/v1/* image processing endpoints
│   │   └── video.py            # Video processing routes
│   ├── services/
│   │   ├── deepseek.py         # DeepSeek API client
│   │   └── orchestrator.py     # JSON pipeline → execution compiler
│   └── utils/
│       ├── io_utils.py         # BytesIO, base64 utilities
│       └── memory.py           # Deterministic garbage collection
├── requirements.txt
├── Dockerfile
└── .env.example
```

### Frontend

```
frontend/
├── App.tsx                     # Root entry point
├── app.json                    # Expo config (permissions, cleartext traffic)
├── package.json
├── tsconfig.json
├── babel.config.js
├── src/
│   ├── types/index.ts          # TypeScript interfaces
│   ├── services/api.ts         # HTTP client with AbortController
│   ├── hooks/useAppState.ts    # State machine reducer
│   ├── components/
│   │   ├── ImagePickerComponent.tsx
│   │   ├── PromptInput.tsx
│   │   ├── ProcessingOverlay.tsx
│   │   ├── ResultView.tsx
│   │   └── ErrorView.tsx
│   └── screens/
│       └── EditorScreen.tsx    # Main editor orchestrator
└── assets/                     # Icons, splash images
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/api/v1/upload` | Upload image → returns `request_id` |
| POST | `/api/v1/process/{request_id}` | Apply JSON pipeline to stored image |
| POST | `/api/v1/process-upload` | Upload + process (single request) |
| POST | `/api/v1/compile` | NL prompt → pipeline JSON (DeepSeek) |
| POST | `/api/v1/nlp-process` | Upload + NL prompt → processed result |
| GET | `/api/v1/image/{request_id}` | Download processed image |

**Response format:** JSON with base64-encoded JPEG:
```json
{
  "request_id": "uuid",
  "image_base64": "iVBORw0KGgo...",
  "metadata": { ... }
}
```

## Image Processing Operations

All operations are implemented in `backend/app/engine/transforms.py`:

| Operation | Parameters | Notes |
|-----------|-----------|-------|
| `contrast` | `exposure: 0.05-5.0` | Multiply pixel values |
| `brightness` | `offset: -255-255` | Add offset to channels |
| `convolve` | `kernel: [[float]]` | Custom convolution (no bounds checking) |
| `bilateral_filter` | `diameter, sigma_color, sigma_space` | Edge-preserving blur |
| `lut_grading` | `alpha, beta, channel_multipliers` | 3D color lookup table |
| `vintage_tone` | `warmth, saturation` | Cinematic matrix transform |
| `cyberpunk_neon` | Multiple params | Bilateral + LUT + shift |
| `crop` | `center_x/y, width/height` | Normalized coords (0.0-1.0) |
| `resize` | `width, height, maintain_aspect_ratio` | Bilinear interpolation |

## Critical Patterns

### Color Space Handling

Always remember: **Pillow = RGB**, **OpenCV = BGR**

```python
# Load via Pillow → RGB ndarray
img_rgb = np.array(Image.open(BytesIO(image_bytes)))

# Convert for OpenCV operations
img_bgr = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)

# Process with cv2...

# Convert back before JPEG encode
img_bgr_final = cv2.cvtColor(result, cv2.COLOR_BGR2RGB)
success, jpeg_bytes = cv2.imencode('.jpg', img_bgr_final)
```

### Pipeline Validation

Pipelines are discriminated unions in Pydantic v2 (see `models/schemas.py`):
```python
class ProcessRequest(BaseModel):
    operations: list[Operation]  # Union of different operation types

class ContrastOp(BaseModel):
    type: Literal["contrast"]
    exposure: float
```

### CORS for Android

The app runs on physical devices via LAN IP or Android emulator via `10.0.2.2:8000`. CORS regex in `main.py` handles both:
```python
allow_origin_regex=r"http://(localhost|10\.0\.2\.2|192\.168\..*):\d+"
```

## Development Workflow

1. **Backend API changes:** Update `models/schemas.py` (Pydantic), implement in `engine/transforms.py`, register in `engine/pipeline.py`
2. **New endpoints:** Add router in `router/` directory, include in `main.py`
3. **Frontend state changes:** Modify reducer in `hooks/useAppState.ts`, dispatch actions from components
4. **Testing:** Use `/docs` (Swagger UI) to test endpoints manually before frontend integration

## Known Constraints

- Max upload size: 50 MB (configurable)
- JPEG output quality: 92 (configurable)
- CORS defaults to permissive for development (restrictive in production)
- `usesCleartextTraffic: true` in `app.json` — change to false for production HTTPS
- No request authentication/authorization (add if needed)
- No image caching or persistence between requests
