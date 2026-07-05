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
  ScrollView,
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
  const { colors, borderRadius: br = { sm: 8, md: 12, lg: 16, xl: 24, full: 9999 } } = useTheme();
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
          selectedImage.uri, selectedImage.fileName || 'photo.jpg',
          selectedImage.mimeType, prompt, abortController.signal,
        );
        if (!abortController.signal.aborted) {
          dispatch({ type: 'PROCESSING_SUCCESS', payload: response });
          historyStore.saveEntry({ prompt, processingTimeMs: response.processing_time_ms, operationsApplied: response.operations_applied, beforeUri: selectedImage.uri, afterBase64: response.image_base64 }).catch(() => {});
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

  const handleAutoEnhance = useCallback(async () => {
    if (!selectedImage) return;
    dispatch({ type: 'START_PROCESSING' });
    const abortController = new AbortController();
    abortRef.current = abortController;
    try {
      const response = await apiClient.autoEnhance(
        selectedImage.uri, selectedImage.fileName || 'photo.jpg',
        selectedImage.mimeType, abortController.signal,
      );
      if (!abortController.signal.aborted) {
        dispatch({ type: 'PROCESSING_SUCCESS', payload: response });
        historyStore.saveEntry({ prompt: 'Auto Enhance', processingTimeMs: response.processing_time_ms, operationsApplied: response.operations_applied, beforeUri: selectedImage.uri, afterBase64: response.image_base64 }).catch(() => {});
      }
    } catch (err: any) {
      if (abortController.signal.aborted) { dispatch({ type: 'CANCEL_PROCESSING' }); return; }
      dispatch({ type: 'PROCESSING_ERROR', payload: { error_code: 'auto_enhance_failed', message: err?.message || 'Auto-enhance failed', timestamp: new Date().toISOString() } });
    } finally { abortRef.current = null; }
  }, [selectedImage, dispatch]);

  const handleAiDescribe = useCallback(async () => {
    if (!selectedImage) return;
    dispatch({ type: 'START_PROCESSING' });
    const abortController = new AbortController(); abortRef.current = abortController;
    try {
      const r = await apiClient.aiDescribe(selectedImage.uri, selectedImage.fileName || 'photo.jpg', selectedImage.mimeType, abortController.signal);
      if (!abortController.signal.aborted) { dispatch({ type: 'PROCESSING_SUCCESS', payload: r }); historyStore.saveEntry({ prompt: 'AI Describe', processingTimeMs: r.processing_time_ms, operationsApplied: r.operations_applied, beforeUri: selectedImage.uri, afterBase64: r.image_base64 }).catch(() => {}); }
    } catch (err: any) {
      if (abortController.signal.aborted) { dispatch({ type: 'CANCEL_PROCESSING' }); return; }
      dispatch({ type: 'PROCESSING_ERROR', payload: { error_code: 'ai_describe_failed', message: err?.message || 'Failed', timestamp: new Date().toISOString() } });
    } finally { abortRef.current = null; }
  }, [selectedImage, dispatch]);

  const handleStyleTransfer = useCallback(async (style: string) => {
    if (!selectedImage) return;
    dispatch({ type: 'START_PROCESSING' });
    const abortController = new AbortController(); abortRef.current = abortController;
    try {
      const r = await apiClient.styleTransfer(selectedImage.uri, selectedImage.fileName || 'photo.jpg', selectedImage.mimeType, style, abortController.signal);
      if (!abortController.signal.aborted) { dispatch({ type: 'PROCESSING_SUCCESS', payload: r }); historyStore.saveEntry({ prompt: `Style: ${style}`, processingTimeMs: r.processing_time_ms, operationsApplied: r.operations_applied, beforeUri: selectedImage.uri, afterBase64: r.image_base64 }).catch(() => {}); }
    } catch (err: any) {
      if (abortController.signal.aborted) { dispatch({ type: 'CANCEL_PROCESSING' }); return; }
      dispatch({ type: 'PROCESSING_ERROR', payload: { error_code: 'style_transfer_failed', message: err?.message || 'Failed', timestamp: new Date().toISOString() } });
    } finally { abortRef.current = null; }
  }, [selectedImage, dispatch]);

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
                  { backgroundColor: colors.surfaceAlt, borderRadius: 8 },
                ]}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color={colors.success} />
                <Text style={[styles.imageInfoText, { color: colors.textSecondary }]}>
                  {selectedImage?.fileName || 'Image selected'} —{' '}
                  {selectedImage?.width}×{selectedImage?.height}
                </Text>
              </View>
            </View>

            {/* Agentic Auto Enhance */}
            <TouchableOpacity
              style={[styles.autoBtn, { backgroundColor: colors.primaryLight, borderColor: colors.primary, borderRadius: br.md }]}
              onPress={handleAutoEnhance}
              activeOpacity={0.85}
            >
              <Ionicons name="flash" size={18} color={colors.primary} />
              <Text style={[styles.autoBtnText, { color: colors.primary }]}>Auto Enhance — AI decides best edit</Text>
            </TouchableOpacity>

            {/* AI Describe */}
            <TouchableOpacity
              style={[styles.autoBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderRadius: br.md }]}
              onPress={handleAiDescribe}
              activeOpacity={0.85}
            >
              <Ionicons name="eye-outline" size={18} color={colors.text} />
              <Text style={[styles.autoBtnText, { color: colors.text }]}>AI Describe + Enhance</Text>
            </TouchableOpacity>

            {/* Quick Style Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.styleRow} contentContainerStyle={{ gap: 6, paddingRight: 16 }}>
              {['Watercolor', 'Oil Painting', 'Sketch', 'Noir', 'Cyberpunk', 'Pop Art'].map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.styleChip, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                  onPress={() => handleStyleTransfer(s.toLowerCase().replace(' ', '-'))}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.styleChipText, { color: colors.text }]}>{s}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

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
  autoBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, marginHorizontal: 16, marginBottom: 8, borderWidth: 1 },
  autoBtnText: { fontSize: 14, fontWeight: '600' },
  styleRow: { marginBottom: 8 },
  styleChip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1 },
  styleChipText: { fontSize: 13, fontWeight: '500' },
});
