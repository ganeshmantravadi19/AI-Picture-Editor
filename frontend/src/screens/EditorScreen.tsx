/**
 * Editor Screen
 *
 * Primary screen of the AI Picture Editor.
 * Orchestrates the complete user flow: pick image → describe edit →
 * upload & process → view result.
 *
 * The state machine (AppState) ensures strict phase isolation.
 * AbortController provides safe cleanup on unmount.
 */

/**
 * Editor Screen — core edit flow.
 *
 * Route params (optional):
 *   replayEntry: { id, beforeUri, afterFileName, prompt, operationsApplied, processingTimeMs }
 *
 * Normal flow: pick image → describe edit → upload & process → view result.
 * Replay mode:   directly shows result (read-only, data from history store).
 */

import React, { useCallback, useRef, useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  SafeAreaView,
  Image,
  Text,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { AppState, SelectedImage, ErrorResponse } from '../types';
import { useAppState } from '../hooks/useAppState';
import { apiClient, ApiError } from '../services/api';
import { saveEntry, getHistoryImageUri } from '../services/historyStore';
import { useTheme } from '../theme/ThemeContext';
import { ImagePickerComponent } from '../components/ImagePickerComponent';
import { PromptInput } from '../components/PromptInput';
import { ProcessingOverlay } from '../components/ProcessingOverlay';
import { ResultView } from '../components/ResultView';
import { ErrorView } from '../components/ErrorView';

export const EditorScreen: React.FC<{ navigation: any; route: any }> = ({
  navigation,
  route,
}) => {
  const { colors } = useTheme();
  const replayEntry = route.params?.replayEntry;

  const {
    state,
    selectedImage,
    resultImageBase64,
    processingTimeMs,
    operationsApplied,
    error,
    isLoading,
    dispatch,
  } = useAppState();

  const abortRef = useRef<AbortController | null>(null);
  const [replayAfterBase64, setReplayAfterBase64] = useState<string | null>(null);

  // Load replay after-image on mount if in replay mode
  useEffect(() => {
    if (replayEntry?.afterFileName) {
      (async () => {
        try {
          const { readAsStringAsync } = require('expo-file-system');
          const b64 = await readAsStringAsync(
            getHistoryImageUri(replayEntry.afterFileName),
            { encoding: require('expo-file-system').EncodingType.Base64 },
          );
          setReplayAfterBase64(b64);
        } catch {
          // fallback: show before-only
        }
      })();
    }
  }, [replayEntry]);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      apiClient.cancelRequests();
    };
  }, []);

  // ------------------------------------------------------------------
  // Image selected
  // ------------------------------------------------------------------

  const handleImageSelected = useCallback(
    (image: SelectedImage) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      dispatch({ type: 'SELECT_IMAGE', payload: image });
    },
    [dispatch],
  );

  // ------------------------------------------------------------------
  // Prompt submitted
  // ------------------------------------------------------------------

  const handlePromptSubmit = useCallback(
    async (prompt: string) => {
      if (!selectedImage) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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

          // Save to history (fire-and-forget)
          const entryId = response.request_id;
          saveEntry(
            {
              id: entryId,
              prompt,
              timestamp: new Date().toISOString(),
              processingTimeMs: response.processing_time_ms,
              operationsApplied: response.operations_applied || [],
            },
            selectedImage.uri,
            response.image_base64,
          );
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
            message: err?.message || 'Could not connect to the server.',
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

  // ------------------------------------------------------------------
  // Retry / reset
  // ------------------------------------------------------------------

  const handleRetry = useCallback(() => {
    dispatch({ type: 'RECOVER_FROM_ERROR' });
  }, [dispatch]);

  const handleReset = useCallback(() => {
    apiClient.cancelRequests();
    dispatch({ type: 'RESET' });
  }, [dispatch]);

  const handleGoHome = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  // ------------------------------------------------------------------
  // Replay mode — render result directly
  // ------------------------------------------------------------------

  if (replayEntry) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <View style={styles.replayHeader}>
          <TouchableOpacity onPress={handleGoHome} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={24} color={colors.primary} />
          </TouchableOpacity>
          <Text style={[styles.replayTitle, { color: colors.textSecondary }]}>
            {replayEntry.prompt}
          </Text>
          <View style={{ width: 24 }} />
        </View>
        {replayAfterBase64 ? (
          <ResultView
            imageBase64={replayAfterBase64}
            originalImageUri={replayEntry.beforeUri}
            processingTimeMs={replayEntry.processingTimeMs}
            operationsApplied={replayEntry.operationsApplied}
            onReset={handleGoHome}
            isReplay
          />
        ) : (
          <View style={[styles.replayLoading, { backgroundColor: colors.background }]}>
            <Ionicons name="image-outline" size={48} color={colors.textSecondary} />
          </View>
        )}
      </SafeAreaView>
    );
  }

  // ------------------------------------------------------------------
  // Normal edit flow
  // ------------------------------------------------------------------

  const renderContent = () => {
    switch (state) {
      case AppState.IDLE:
        return (
          <View style={[styles.idleWrap, { backgroundColor: colors.background }]}>
            {/* Back button */}
            <SafeAreaView>
              <TouchableOpacity
                style={styles.backButton}
                onPress={handleGoHome}
                activeOpacity={0.7}
              >
                <Ionicons name="chevron-back" size={24} color={colors.primary} />
                <Text style={[styles.backText, { color: colors.primary }]}>Library</Text>
              </TouchableOpacity>
            </SafeAreaView>

            {/* Picker */}
            <View style={styles.idleCenter}>
              <ImagePickerComponent onImageSelected={handleImageSelected} />
            </View>
          </View>
        );

      case AppState.IMAGE_SELECTED:
        return (
          <View style={styles.flexContainer}>
            <SafeAreaView>
              <TouchableOpacity
                style={styles.backButton}
                onPress={handleReset}
                activeOpacity={0.7}
              >
                <Ionicons name="chevron-back" size={24} color={colors.primary} />
                <Text style={[styles.backText, { color: colors.primary }]}>Change photo</Text>
              </TouchableOpacity>
            </SafeAreaView>
            <View style={styles.previewContainer}>
              <Image
                source={{ uri: selectedImage?.uri }}
                style={styles.previewImage}
                resizeMode="contain"
              />
              <View style={[styles.imageInfo, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                <Text style={[styles.imageInfoText, { color: colors.primaryDark }]}>
                  {selectedImage?.fileName} — {selectedImage?.width}×{selectedImage?.height}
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
            imageBase64={resultImageBase64 || ''}
            processingTimeMs={processingTimeMs || 0}
            operationsApplied={operationsApplied || []}
            onReset={handleReset}
          />
        );

      case AppState.CRITICAL_EXCEPTION_RECOVERY:
        return error ? (
          <ErrorView error={error} onRetry={handleRetry} onReset={handleReset} />
        ) : (
          <View style={[styles.idleWrap, { backgroundColor: colors.background }]}>
            <ImagePickerComponent onImageSelected={handleImageSelected} />
          </View>
        );

      default:
        return (
          <View style={[styles.idleWrap, { backgroundColor: colors.background }]}>
            <ImagePickerComponent onImageSelected={handleImageSelected} />
          </View>
        );
    }
  };

  return <View style={styles.container}>{renderContent()}</View>;
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },

  // IDLE / picker view
  idleWrap: { flex: 1 },
  idleCenter: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  backButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingVertical: 12 },
  backText: { fontSize: 15, fontWeight: '500' },

  // Image selected
  flexContainer: { flex: 1 },
  previewContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  previewImage: { width: '100%', height: '75%', borderRadius: 12 },
  imageInfo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8 },
  imageInfoText: { fontSize: 12, fontWeight: '500' },
  blurredBackground: { opacity: 0.6 },

  // Replay mode
  replayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  replayTitle: { fontSize: 14, fontWeight: '500', flex: 1, textAlign: 'center', paddingHorizontal: 12 },
  replayLoading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
