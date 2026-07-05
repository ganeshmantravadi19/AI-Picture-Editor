/**
 * Custom hook implementing the strict 5-phase state machine for the
 * AI Picture Editor mobile application.
 *
 * Phases:
 *   IDLE → IMAGE_SELECTED → UPLOADING_AND_PROCESSING
 *       ↘                    ↙              ↘
 *        CRITICAL_EXCEPTION_RECOVERY    RENDERING_RESULT
 *              ↘                            ↙
 *                     IDLE (reset)
 *
 * Uses useReducer for predictable state transitions and AbortController
 * for safe cleanup on unmount.
 */

import { useReducer, useCallback, useRef, useEffect } from 'react';
import {
  AppState,
  AppAction,
  AppContextValue,
  SelectedImage,
  PipelineResponse,
  ErrorResponse,
} from '../types';

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------

const initialState: Omit<AppContextValue, 'dispatch'> = {
  state: AppState.IDLE,
  selectedImage: null,
  resultImageBase64: null,
  processingTimeMs: null,
  operationsApplied: [],
  error: null,
  isLoading: false,
};

// ---------------------------------------------------------------------------
// Reducer — pure state transitions
// ---------------------------------------------------------------------------

function appReducer(
  state: Omit<AppContextValue, 'dispatch'>,
  action: AppAction,
): Omit<AppContextValue, 'dispatch'> {
  switch (action.type) {
    case 'SELECT_IMAGE':
      return {
        ...state,
        state: AppState.IMAGE_SELECTED,
        selectedImage: action.payload,
        resultImageBase64: null,
        processingTimeMs: null,
        operationsApplied: [],
        error: null,
        isLoading: false,
      };

    case 'START_PROCESSING':
      return {
        ...state,
        state: AppState.UPLOADING_AND_PROCESSING,
        isLoading: true,
        error: null,
      };

    case 'PROCESSING_SUCCESS':
      return {
        ...state,
        state: AppState.RENDERING_RESULT,
        resultImageBase64: action.payload.image_base64,
        processingTimeMs: action.payload.processing_time_ms,
        operationsApplied: action.payload.operations_applied,
        isLoading: false,
        error: null,
      };

    case 'PROCESSING_ERROR':
      return {
        ...state,
        state: AppState.CRITICAL_EXCEPTION_RECOVERY,
        error: action.payload,
        isLoading: false,
      };

    case 'CANCEL_PROCESSING':
      return {
        ...state,
        state: AppState.IDLE,
        isLoading: false,
        error: null,
      };

    case 'RESET':
      return { ...initialState };

    case 'RECOVER_FROM_ERROR':
      return {
        ...state,
        state: AppState.IMAGE_SELECTED,
        error: null,
      };

    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAppState(): AppContextValue {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Cleanup on unmount — abort any in-flight request
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, []);

  return {
    ...state,
    dispatch,
  };
}
