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
