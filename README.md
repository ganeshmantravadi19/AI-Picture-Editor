# AI Picture Editor

Enterprise-grade AI-powered mobile image editing application.

**Backend**: Python 3.11+ / FastAPI / OpenCV / Pillow / NumPy / Pydantic v2  
**Frontend**: React Native / Expo SDK 51 / TypeScript  
**AI**: DeepSeek API — natural language to image processing pipeline compiler

## Architecture

```
┌─────────────────────┐       HTTP/1.1 multipart      ┌──────────────────────┐
│  React Native App   │ ──────────────────────────▶   │   FastAPI Backend    │
│  (Expo SDK 51)      │ ◀──────────────────────────   │   (Async Uvicorn)    │
│  Standalone APK     │     Base64 JSON response       │                      │
└─────────────────────┘                                └──────────────────────┘
                                                               │
                                                               ▼
                                                        ┌──────────────┐
                                                        │  DeepSeek    │
                                                        │  API (NLP→   │
                                                        │  Pipeline)   │
                                                        └──────────────┘
                                                               │
                                                               ▼
                                                        ┌──────────────┐
                                                        │  Vision      │
                                                        │  Engine      │
                                                        │  (OpenCV +   │
                                                        │   Pillow)    │
                                                        └──────────────┘
```

### Zero-Disk IO Pipeline

1. Image bytes are received as `multipart/form-data` → `UploadFile.read()` → `io.BytesIO`
2. PIL decodes via `Image.open(BytesIO)` → converts to `np.ndarray` (RGB)
3. `cv2.cvtColor(RGB2BGR)` for OpenCV operations
4. All processing happens in NumPy/OpenCV memory space — **no disk writes**
5. Result: `cv2.imencode('.jpg')` → `base64` → JSON response

### Color-Space Safety

| Library | Native Order | Conversion |
|---------|-------------|------------|
| Pillow  | RGB         | → RGB ndarray |
| OpenCV  | BGR         | ← cv2.COLOR_RGB2BGR |
| OpenCV output | BGR | → cv2.COLOR_BGR2RGB → JPEG encode |

### State Machine (Mobile)

```
IDLE → IMAGE_SELECTED → UPLOADING_AND_PROCESSING → RENDERING_RESULT → IDLE
                         ↕                              ↕
                   AbortController              CRITICAL_EXCEPTION_RECOVERY
                                                       ↕
                                                     IDLE
```

---

## Backend Setup

### Prerequisites
- Python 3.11+
- pip

### Installation

```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate

# macOS/Linux
source venv/bin/activate

pip install -r requirements.txt
```

### Configuration

Copy `.env` and edit:

```bash
cp .env.example .env
# Edit DEEPSEEK_API_KEY if using DeepSeek (optional — mock pipelines work without it)
```

### Run

```bash
python -m app.main
# OR
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Server starts at `http://localhost:8000`.  
Interactive docs at `http://localhost:8000/docs`.

### Docker

```bash
docker build -t ai-picture-editor-backend .
docker run -p 8000:8000 --env-file .env ai-picture-editor-backend
```

### API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/api/v1/upload` | Upload image → get `request_id` |
| POST | `/api/v1/process/{request_id}` | Process with JSON pipeline |
| POST | `/api/v1/process-upload` | Upload + process (single request) |
| POST | `/api/v1/compile` | NL prompt → pipeline JSON |
| POST | `/api/v1/nlp-process` | Upload + NL prompt → processed result |
| GET | `/api/v1/image/{request_id}` | Download processed image |

---

## Frontend Setup (React Native / Expo)

### Prerequisites
- Node.js 18+
- npm or yarn
- Expo CLI: `npm install -g expo-cli`
- EAS CLI: `npm install -g eas-cli`
- Android Studio (for emulator) or physical Android device

### Installation

```bash
cd frontend
npm install
```

### Configuration

Edit `src/services/api.ts` or set environment variables:

```bash
# For Android emulator (default — works out of the box)
EXPO_PUBLIC_API_URL=http://10.0.2.2:8000

# For physical device on same LAN
EXPO_PUBLIC_LAN_IP=192.168.1.100   # Your workstation's LAN IP
```

### Run on Android

```bash
# Start the Metro bundler
npx expo start

# Press 'a' to open on Android emulator
# OR scan QR code with Expo Go app on physical device
```

### Build Standalone APK

```bash
# Install EAS CLI if not already installed
npm install -g eas-cli

# Login to Expo
eas login

# Build development APK
eas build --platform android --profile development

# Build production APK
eas build --platform android --profile production
```

The production APK will be available for download from the Expo dashboard.

### app.json — Android Permissions

```json
{
  "android": {
    "permissions": [
      "android.permission.CAMERA",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.INTERNET",
      "android.permission.ACCESS_NETWORK_STATE"
    ],
    "usesCleartextTraffic": true
  }
}
```

`usesCleartextTraffic: true` is critical for development — it allows HTTP connections to your local backend. For production, use HTTPS.

---

## Android Network Resolution

| Scenario | Backend URL |
|----------|-------------|
| Android Emulator | `http://10.0.2.2:8000` |
| Physical device (same LAN) | `http://<WORKSTATION_LAN_IP>:8000` |
| Production | `https://api.yourdomain.com` |

The app auto-detects `Platform.OS === 'android'` and defaults to `10.0.2.2`.  
Override via `EXPO_PUBLIC_API_URL` or `EXPO_PUBLIC_LAN_IP` env vars.

---

## Image Processing Operations

| Operation | Parameters | Description |
|-----------|------------|-------------|
| `contrast` | `exposure: 0.05-5.0` | Multiply pixel values |
| `brightness` | `offset: -255-255` | Add offset to pixel values |
| `convolve` | `kernel: [[float]]` | Custom convolution filter |
| `bilateral_filter` | `diameter, sigma_color, sigma_space` | Edge-preserving blur |
| `lut_grading` | `alpha, beta, channel_multipliers` | Look-up table color grading |
| `vintage_tone` | `warmth, saturation` | Cinematic vintage matrix |
| `cyberpunk_neon` | Multiple params | Bilateral → LUT → color shift |
| `crop` | `center_x/y, width/height` | Normalized bounding box crop |
| `resize` | `width, height, maintain_aspect_ratio` | Image resizing |

---

## Project Structure

```
AI Picture Editor/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py              # FastAPI entry point
│   │   ├── config.py             # Environment configuration
│   │   ├── models/
│   │   │   ├── schemas.py        # Pydantic v2 validation (discriminated unions)
│   │   │   └── types.py          # Domain enumerations & dataclasses
│   │   ├── engine/
│   │   │   ├── vision.py         # VisionEngine orchestrator
│   │   │   ├── pipeline.py       # Pipeline executor + operation registry
│   │   │   └── transforms.py     # Pixel-level transformations
│   │   ├── router/
│   │   │   ├── health.py         # Health check endpoint
│   │   │   └── process.py        # Image processing endpoints
│   │   ├── services/
│   │   │   ├── deepseek.py       # DeepSeek API client
│   │   │   └── orchestrator.py   # JSON→Execution compiler
│   │   └── utils/
│   │       ├── io_utils.py       # Zero-disk IO utilities
│   │       └── memory.py         # Deterministic GC management
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env
├── frontend/
│   ├── App.tsx                   # Application entry point
│   ├── app.json                  # Expo configuration (Android APK)
│   ├── eas.json                  # EAS Build profiles
│   ├── package.json
│   ├── tsconfig.json
│   ├── babel.config.js
│   ├── .env
│   ├── assets/                   # Icons & splash
│   └── src/
│       ├── types/index.ts        # TypeScript type definitions
│       ├── services/api.ts       # API client (AbortController)
│       ├── hooks/useAppState.ts  # State machine reducer
│       ├── components/
│       │   ├── ImagePickerComponent.tsx
│       │   ├── ProcessingOverlay.tsx
│       │   ├── PromptInput.tsx
│       │   ├── ResultView.tsx
│       │   └── ErrorView.tsx
│       └── screens/
│           └── EditorScreen.tsx  # Main editor screen
└── README.md
```
