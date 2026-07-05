/**
 * Result View Component — SUPERPOWER EDITION
 *
 * Features:
 *  - Before/After comparison slider
 *  - Pinch-to-zoom + double-tap-to-zoom on result image
 *  - Haptic feedback on save/share
 *  - Skeleton loading state
 *  - Dark mode aware via ThemeContext
 *  - Share + Save to gallery with Expo
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Share,
  Platform,
  Alert,
  Dimensions,
  Animated as RNAnimated,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { useTheme } from '../theme/ThemeContext';
import { BeforeAfterSlider } from './superpowers/BeforeAfterSlider';
import { ZoomableView } from './superpowers/ZoomableView';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ResultViewProps {
  imageBase64: string;
  originalImageUri?: string;
  processingTimeMs: number;
  operationsApplied: string[];
  onReset: () => void;
  isReplay?: boolean;
}

const { width: screenWidth } = Dimensions.get('window');
const IMAGE_MAX_WIDTH = screenWidth - 32;
const SLIDER_HEIGHT = 380;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const ResultView: React.FC<ResultViewProps> = ({
  imageBase64,
  originalImageUri,
  processingTimeMs,
  operationsApplied,
  onReset,
}) => {
  const { colors, spacing: sp, borderRadius: br, typography: typo, isDark } = useTheme();
  const [comparisonMode, setComparisonMode] = useState<'slider' | 'zoom'>('slider');

  const imageUri = `data:image/jpeg;base64,${imageBase64}`;

  // ------------------------------------------------------------------
  // Save to Gallery with haptics
  // ------------------------------------------------------------------

  const saveToGallery = useCallback(async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Storage permission is needed to save images to your gallery.',
        );
        return;
      }

      const timestamp = Date.now();
      const fileName = `edited_${timestamp}.jpg`;
      const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, imageBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      await MediaLibrary.saveToLibraryAsync(fileUri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Saved ✓', 'Image has been saved to your gallery.');
    } catch (error: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        'Save Failed',
        error?.message || 'Could not save the image. Please try again.',
      );
    }
  }, [imageBase64]);

  // ------------------------------------------------------------------
  // Share with haptics
  // ------------------------------------------------------------------

  const shareImage = useCallback(async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const timestamp = Date.now();
      const fileName = `edited_${timestamp}.jpg`;
      const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, imageBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      await Share.share({
        url: Platform.OS === 'ios' ? fileUri : `file://${fileUri}`,
        title: 'AI Picture Editor',
      });
    } catch (error: any) {
      Alert.alert(
        'Share Failed',
        error?.message || 'Could not share the image.',
      );
    }
  }, [imageBase64]);

  // ------------------------------------------------------------------
  // Toggle comparison mode
  // ------------------------------------------------------------------

  const toggleMode = useCallback(() => {
    Haptics.selectionAsync();
    setComparisonMode((m) => (m === 'slider' ? 'zoom' : 'slider'));
  }, []);

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { padding: sp.md }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <Text style={[styles.title, { color: colors.text }]}>
        ✨ Your Edited Image
      </Text>

      {/* Comparison toggle */}
      <TouchableOpacity
        style={[styles.modeToggle, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
        onPress={toggleMode}
        activeOpacity={0.7}
      >
        <Ionicons
          name={comparisonMode === 'slider' ? 'search' : 'swap-horizontal'}
          size={16}
          color={colors.primary}
        />
        <Text style={[styles.modeToggleText, { color: colors.primary }]}>
          {comparisonMode === 'slider' ? 'Tap to zoom' : 'Tap to compare'}
        </Text>
      </TouchableOpacity>

      {/* Image region */}
      {comparisonMode === 'slider' && originalImageUri ? (
        <BeforeAfterSlider
          beforeImageUri={originalImageUri}
          afterImageUri={imageUri}
          width={IMAGE_MAX_WIDTH}
          height={SLIDER_HEIGHT}
        />
      ) : (
        <View
          style={[
            styles.zoomContainer,
            {
              width: IMAGE_MAX_WIDTH,
              height: SLIDER_HEIGHT,
              borderRadius: br.lg,
              backgroundColor: colors.surfaceAlt,
            },
          ]}
        >
          <ZoomableView source={{ uri: imageUri }} />
        </View>
      )}

      {/* Metadata card */}
      <View
        style={[
          styles.metadataContainer,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: br.lg,
            padding: sp.md,
            marginTop: sp.md,
          },
        ]}
      >
        <View style={styles.metadataRow}>
          <Ionicons name="timer-outline" size={16} color={colors.textSecondary} />
          <Text style={[styles.metadataText, { color: colors.textSecondary }]}>
            Processing time: {(processingTimeMs / 1000).toFixed(2)}s
          </Text>
        </View>

        {operationsApplied.length > 0 && (
          <View style={[styles.operationsContainer, { marginTop: sp.sm }]}>
            <Text style={[styles.operationsLabel, { color: colors.textSecondary }]}>
              Applied filters:
            </Text>
            <View style={styles.operationTags}>
              {operationsApplied.map((op, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.operationTag,
                    { backgroundColor: colors.primaryLight },
                  ]}
                >
                  <Text style={[styles.operationTagText, { color: colors.primary }]}>
                    {op}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>

      {/* Action buttons */}
      <View style={[styles.actionRow, { marginTop: sp.md, gap: sp.sm }]}>
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: colors.primary }]}
          onPress={saveToGallery}
          activeOpacity={0.7}
        >
          <LinearGradient
            colors={['#4361ee', '#3a0ca3']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: br.md }]}
          />
          <Ionicons name="download-outline" size={20} color="#FFFFFF" />
          <Text style={styles.actionButtonText}>Save</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: colors.primaryDark }]}
          onPress={shareImage}
          activeOpacity={0.7}
        >
          <LinearGradient
            colors={['#3a0ca3', '#4361ee']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: br.md }]}
          />
          <Ionicons name="share-outline" size={20} color="#FFFFFF" />
          <Text style={styles.actionButtonText}>Share</Text>
        </TouchableOpacity>
      </View>

      {/* Reset */}
      <TouchableOpacity
        style={[
          styles.resetButton,
          {
            borderColor: colors.primary,
            marginTop: sp.md,
            paddingVertical: sp.sm,
            paddingHorizontal: sp.lg,
            borderRadius: br.md,
          },
        ]}
        onPress={onReset}
        activeOpacity={0.7}
      >
        <Ionicons name="refresh-outline" size={18} color={colors.primary} />
        <Text style={[styles.resetButtonText, { color: colors.primary }]}>
          Edit Another Image
        </Text>
      </TouchableOpacity>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  modeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 12,
  },
  modeToggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  zoomContainer: {
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  metadataContainer: {
    width: '100%',
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metadataText: {
    fontSize: 14,
  },
  operationsContainer: {},
  operationsLabel: {
    fontSize: 13,
    marginBottom: 8,
  },
  operationTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  operationTag: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  operationTagText: {
    fontSize: 12,
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    width: '100%',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#4361ee',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    zIndex: 1,
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
  },
  resetButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
