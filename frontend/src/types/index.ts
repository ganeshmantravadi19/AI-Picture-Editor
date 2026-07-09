/**
 * Core type definitions for the AI Picture Editor mobile application.
 */

/**
 * State machine phases for the mobile UI.
 * Mirrors the backend's AppState enum for strict synchronization.
 */
export enum AppState {
  IDLE = 'IDLE',
  IMAGE_SELECTED = 'IMAGE_SELECTED',
  UPLOADING_AND_PROCESSING = 'UPLOADING_AND_PROCESSING',
  RENDERING_RESULT = 'RENDERING_RESULT',
  CRITICAL_EXCEPTION_RECOVERY = 'CRITICAL_EXCEPTION_RECOVERY',
}

/**
 * Represents an image selected from the device gallery or camera.
 */
export interface SelectedImage {
  /** Local URI from the image picker (content:// or file://). */
  uri: string;
  /** Original filename if available from the picker. */
  fileName: string | null;
  /** MIME type (image/jpeg, image/png, etc.). */
  mimeType: string;
  /** Image dimensions in pixels. */
  width: number;
  /** Image dimensions in pixels. */
  height: number;
  /** File size in bytes. */
  fileSize: number;
}

/**
 * Response from the upload endpoint.
 */
export interface ImageUploadResponse {
  filename: string;
  content_type: string;
  size_bytes: number;
  dimensions: [number, number];
  request_id: string;
  upload_timestamp: string;
}

/**
 * Response from the image processing endpoint.
 */
export interface PipelineResponse {
  request_id: string;
  status: string;
  image_base64: string;
  original_dimensions: [number, number];
  result_dimensions: [number, number];
  processing_time_ms: number;
  operations_applied: string[];
}

/**
 * Standardized error response from the backend.
 */
export interface ErrorResponse {
  error_code: string;
  message: string;
  request_id?: string;
  details?: Record<string, unknown>;
  timestamp: string;
}

/**
 * Result of processing — either success (base64 image) or error.
 */
export type ProcessingResult =
  | { kind: 'success'; data: PipelineResponse }
  | { kind: 'error'; error: ErrorResponse }
  | { kind: 'cancelled' };

// ---------------------------------------------------------------------------
// Video types
// ---------------------------------------------------------------------------

export interface FrameEffect {
  operation: string;
  params: Record<string, unknown>;
  start_frame: number;
  end_frame: number;
}

export interface VideoPipelineResponse {
  request_id: string;
  status: 'completed' | 'failed' | 'queued' | 'processing';
  video_base64: string | null;
  video_url: string | null;
  total_frames: number;
  duration_seconds: number;
  processing_time_ms: number;
  original_dimensions: [number, number] | null;
  result_dimensions: [number, number] | null;
  effects_applied: string[];
  error_message: string | null;
}

/**
 * Configuration for the API client.
 */
export interface ApiConfig {
  /** Base URL of the FastAPI backend. */
  baseUrl: string;
  /** Request timeout in milliseconds. */
  timeoutMs: number;
  /** Max image dimension for auto-scaling before upload. */
  maxImageDimension: number;
  /** JPEG quality for auto-scaling before upload. */
  uploadQuality: number;
}

/**
 * Application-wide state context value.
 */
export interface AppContextValue {
  state: AppState;
  selectedImage: SelectedImage | null;
  resultImageBase64: string | null;
  processingTimeMs: number | null;
  operationsApplied: string[];
  error: ErrorResponse | null;
  isLoading: boolean;
  dispatch: React.Dispatch<AppAction>;
}

/**
 * Actions for the application state reducer.
 */
export type AppAction =
  | { type: 'SELECT_IMAGE'; payload: SelectedImage }
  | { type: 'START_PROCESSING' }
  | { type: 'PROCESSING_SUCCESS'; payload: PipelineResponse }
  | { type: 'PROCESSING_ERROR'; payload: ErrorResponse }
  | { type: 'CANCEL_PROCESSING' }
  | { type: 'RESET' }
  | { type: 'RECOVER_FROM_ERROR' };
