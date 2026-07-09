/**
 * API service for communicating with the AI Picture Editor backend.
 * Provides typed methods for image upload, processing, and compilation.
 */

import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  ApiConfig,
  ImageUploadResponse,
  PipelineResponse,
  ErrorResponse,
  ProcessingResult,
  VideoPipelineResponse,
  FrameEffect,
} from '../types';

// ---------------------------------------------------------------------------
// Default configuration
// ---------------------------------------------------------------------------

import { Platform } from 'react-native';

/**
 * Android emulator uses 10.0.2.2 to reach host localhost.
 * Physical devices require the LAN IP of the workstation.
 * Falls back to environment variable EXPO_PUBLIC_API_URL if set.
 */
function getDefaultBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl) return envUrl;

  const lanIp = process.env.EXPO_PUBLIC_LAN_IP;
  if (lanIp) return `http://${lanIp}:8000`;

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }
  return 'http://localhost:8000';
}

const DEFAULT_CONFIG: ApiConfig = {
  baseUrl: getDefaultBaseUrl(),
  timeoutMs: 60000,
  maxImageDimension: 2048,
  uploadQuality: 85,
};

// ---------------------------------------------------------------------------
// API Client
// ---------------------------------------------------------------------------

class ApiClient {
  private config: ApiConfig;
  // Tracks every in-flight request's own controller so concurrent requests
  // (e.g. parallel enhance/video calls) don't clobber each other's ability
  // to be cancelled. cancelRequests() aborts all of them.
  private activeControllers: Set<AbortController> = new Set();

  constructor(config: Partial<ApiConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Update configuration at runtime (e.g., after user changes server).
   */
  updateConfig(partial: Partial<ApiConfig>): void {
    this.config = { ...this.config, ...partial };
  }

  getConfig(): Readonly<ApiConfig> {
    return this.config;
  }

  // ------------------------------------------------------------------
  // Upload an image
  // ------------------------------------------------------------------

  async uploadImage(
    imageUri: string,
    fileName: string,
    mimeType: string,
  ): Promise<ImageUploadResponse> {
    const formData = new FormData();
    await this._appendImage(formData, 'file', imageUri, fileName, mimeType);

    const response = await this.fetch('/api/v1/upload', {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorBody: ErrorResponse = await response.json();
      throw new ApiError(
        errorBody.message || 'Upload failed',
        errorBody.error_code,
        response.status,
        errorBody,
      );
    }

    return response.json();
  }

  // ------------------------------------------------------------------
  // Process an uploaded image with a pipeline JSON
  // ------------------------------------------------------------------

  async processImage(
    requestId: string,
    pipelineJson: string,
  ): Promise<PipelineResponse> {
    const formData = new FormData();
    formData.append('pipeline_json', pipelineJson);

    const response = await this.fetch(`/api/v1/process/${requestId}`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorBody: ErrorResponse = await response.json();
      throw new ApiError(
        errorBody.message || 'Processing failed',
        errorBody.error_code,
        response.status,
        errorBody,
      );
    }

    return response.json();
  }

  // ------------------------------------------------------------------
  // Upload + process in single request
  // ------------------------------------------------------------------

  async uploadAndProcess(
    imageUri: string,
    fileName: string,
    mimeType: string,
    pipelineJson: string,
  ): Promise<PipelineResponse> {
    const formData = new FormData();
    await this._appendImage(formData, 'file', imageUri, fileName, mimeType);
    formData.append('pipeline_json', pipelineJson);

    const response = await this.fetch('/api/v1/process-upload', {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorBody: ErrorResponse = await response.json();
      throw new ApiError(
        errorBody.message || 'Upload & process failed',
        errorBody.error_code,
        response.status,
        errorBody,
      );
    }

    return response.json();
  }

  // ------------------------------------------------------------------
  // Compile natural language prompt to pipeline JSON
  // ------------------------------------------------------------------

  async compilePrompt(prompt: string): Promise<object> {
    const formData = new FormData();
    formData.append('prompt', prompt);

    const response = await this.fetch('/api/v1/compile', {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorBody: ErrorResponse = await response.json();
      throw new ApiError(
        errorBody.message || 'Compilation failed',
        errorBody.error_code,
        response.status,
        errorBody,
      );
    }

    return response.json();
  }

  // ------------------------------------------------------------------
  // Helper: append image to FormData in a cross-platform way.
  // On web, we must fetch the blob first (native FormData doesn't
  // understand {uri,name,type}). On RN/Expo, that object works directly.
  // ------------------------------------------------------------------

  private async _appendImage(
    formData: FormData,
    fieldName: string,
    imageUri: string,
    fileName: string,
    mimeType: string,
  ): Promise<void> {
    // On web: native FormData needs a Blob/File, not {uri,name,type}
    if (Platform.OS === 'web') {
      try {
        const response = await fetch(imageUri);
        const blob = await response.blob();
        formData.append(fieldName, blob, fileName || 'photo.jpg');
      } catch {
        // Absolute fallback
        formData.append(fieldName, {
          uri: imageUri,
          name: fileName || 'photo.jpg',
          type: mimeType || 'image/jpeg',
        } as any);
      }
    } else {
      // React Native / Expo — canonical {uri, name, type} format
      formData.append(fieldName, {
        uri: imageUri,
        name: fileName || 'photo.jpg',
        type: mimeType || 'image/jpeg',
      } as any);
    }
  }

  // ------------------------------------------------------------------
  // Full NL → process pipeline (single request)
  // ------------------------------------------------------------------

  async nlpProcess(
    imageUri: string,
    fileName: string,
    mimeType: string,
    prompt: string,
    abortSignal?: AbortSignal,
  ): Promise<PipelineResponse> {
    const formData = new FormData();
    await this._appendImage(formData, 'file', imageUri, fileName, mimeType);
    formData.append('prompt', prompt);

    const response = await this.fetch('/api/v1/nlp-process', {
      method: 'POST',
      body: formData,
      signal: abortSignal,
    });

    if (!response.ok) {
      const errorBody: ErrorResponse = await response.json();
      throw new ApiError(
        errorBody.message || 'NL processing failed',
        errorBody.error_code,
        response.status,
        errorBody,
      );
    }

    return response.json();
  }

  // ------------------------------------------------------------------
  // Agentic auto-enhance — AI analyzes image, decides best edits
  // ------------------------------------------------------------------

  async autoEnhance(
    imageUri: string,
    fileName: string,
    mimeType: string,
    abortSignal?: AbortSignal,
  ): Promise<PipelineResponse> {
    const formData = new FormData();
    await this._appendImage(formData, 'file', imageUri, fileName, mimeType);
    const response = await this.fetch('/api/v1/auto-enhance', { method: 'POST', body: formData, signal: abortSignal });
    if (!response.ok) {
      const err: ErrorResponse = await response.json();
      throw new ApiError(err.message || 'Auto-enhance failed', err.error_code, response.status, err);
    }
    return response.json();
  }

  // ------------------------------------------------------------------
  // AI Describe + Enhance — agentic: describe image then enhance
  // ------------------------------------------------------------------

  async aiDescribe(
    imageUri: string, fileName: string, mimeType: string, abortSignal?: AbortSignal,
  ): Promise<PipelineResponse> {
    const formData = new FormData();
    await this._appendImage(formData, 'file', imageUri, fileName, mimeType);
    const response = await this.fetch('/api/v1/ai-describe', { method: 'POST', body: formData, signal: abortSignal });
    if (!response.ok) { const err: ErrorResponse = await response.json(); throw new ApiError(err.message || 'AI Describe failed', err.error_code, response.status, err); }
    return response.json();
  }

  // ------------------------------------------------------------------
  // Style Transfer — apply an artistic style
  // ------------------------------------------------------------------

  async styleTransfer(
    imageUri: string, fileName: string, mimeType: string, style: string, abortSignal?: AbortSignal,
  ): Promise<PipelineResponse> {
    const formData = new FormData();
    await this._appendImage(formData, 'file', imageUri, fileName, mimeType);
    formData.append('style', style);
    const response = await this.fetch('/api/v1/style-transfer', { method: 'POST', body: formData, signal: abortSignal });
    if (!response.ok) { const err: ErrorResponse = await response.json(); throw new ApiError(err.message || 'Style transfer failed', err.error_code, response.status, err); }
    return response.json();
  }

  // ------------------------------------------------------------------
  // Health check
  // ------------------------------------------------------------------

  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.fetch('/health', { method: 'GET' });
      return response.ok;
    } catch {
      return false;
    }
  }

  // ------------------------------------------------------------------
  // Generate video from images with effects
  // ------------------------------------------------------------------

  async generateVideoFromImages(
    imageUris: { uri: string; fileName: string; mimeType: string }[],
    effects: FrameEffect[],
    fps: number = 10,
    transitionFrames: number = 15,
    abortSignal?: AbortSignal,
  ): Promise<VideoPipelineResponse> {
    const formData = new FormData();

    for (const img of imageUris) {
      // Convert HEIC/any format to JPEG for reliable multipart upload
      const isHeic = img.mimeType?.includes('heic') || img.mimeType?.includes('heif');
      const uploadUri = isHeic
        ? (await ImageManipulator.manipulateAsync(img.uri, [], { format: ImageManipulator.SaveFormat.JPEG, compress: 0.85 })).uri
        : img.uri;
      await this._appendImage(formData, 'files', uploadUri, img.fileName?.replace(/\.heic$/i, '.jpg') || 'frame.jpg', 'image/jpeg');
    }

    formData.append('effects_json', JSON.stringify(effects));
    formData.append('fps', String(fps));
    formData.append('transition_frames', String(transitionFrames));

    const response = await this.fetch('/api/v1/video/generate-from-images', {
      method: 'POST',
      body: formData,
      signal: abortSignal,
    }, 300000); // 5 min timeout for video

    if (!response.ok) {
      const errorBody: ErrorResponse = await response.json();
      throw new ApiError(
        errorBody.message || 'Video generation failed',
        errorBody.error_code,
        response.status,
        errorBody,
      );
    }

    return response.json();
  }

  // ------------------------------------------------------------------
  // Process a video with effects
  // ------------------------------------------------------------------

  async processVideo(
    videoUri: string,
    fileName: string,
    mimeType: string,
    effects: FrameEffect[],
    abortSignal?: AbortSignal,
  ): Promise<VideoPipelineResponse> {
    const formData = new FormData();

    if (Platform.OS === 'web') {
      try {
        const resp = await fetch(videoUri);
        const blob = await resp.blob();
        formData.append('file', blob, fileName || 'video.mp4');
      } catch {
        formData.append('file', { uri: videoUri, name: fileName || 'video.mp4', type: mimeType || 'video/mp4' } as any);
      }
    } else {
      formData.append('file', { uri: videoUri, name: fileName || 'video.mp4', type: mimeType || 'video/mp4' } as any);
    }

    formData.append('effects_json', JSON.stringify(effects));

    const response = await this.fetch('/api/v1/video/process', {
      method: 'POST',
      body: formData,
      signal: abortSignal,
    });

    if (!response.ok) {
      const errorBody: ErrorResponse = await response.json();
      throw new ApiError(
        errorBody.message || 'Video processing failed',
        errorBody.error_code,
        response.status,
        errorBody,
      );
    }

    return response.json();
  }

  // ------------------------------------------------------------------
  // Cancel any in-flight request
  // ------------------------------------------------------------------

  cancelRequests(): void {
    for (const controller of this.activeControllers) {
      controller.abort();
    }
    this.activeControllers.clear();
  }

  // ------------------------------------------------------------------
  // Internal fetch wrapper with timeout + abort
  // ------------------------------------------------------------------

  private async fetch(
    path: string,
    options: RequestInit & { signal?: AbortSignal } = {},
    timeoutMs?: number,
  ): Promise<Response> {
    const url = `${this.config.baseUrl}${path}`;
    const abortController = new AbortController();
    this.activeControllers.add(abortController);

    const timeoutId = setTimeout(() => {
      abortController.abort();
    }, timeoutMs ?? this.config.timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: options.signal || abortController.signal,
      });
      return response;
    } finally {
      clearTimeout(timeoutId);
      this.activeControllers.delete(abortController);
    }
  }
}

// ---------------------------------------------------------------------------
// Custom error class
// ---------------------------------------------------------------------------

export class ApiError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly errorResponse: ErrorResponse;

  constructor(
    message: string,
    code: string,
    statusCode: number,
    errorResponse: ErrorResponse,
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.statusCode = statusCode;
    this.errorResponse = errorResponse;
  }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

export const apiClient = new ApiClient();
