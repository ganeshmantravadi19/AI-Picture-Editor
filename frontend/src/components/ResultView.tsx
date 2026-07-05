/**
 * Result View — displays a processed image (fresh or replayed from history)
 * with before/after slider, pinch-zoom, save-to-gallery, and share.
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
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { useTheme } from '../theme/ThemeContext';
import { BeforeAfterSlider } from './superpowers/BeforeAfterSlider';
import { ZoomableView } from './superpowers/ZoomableView';

interface ResultViewProps {
  /** data:image/jpeg;base64,... (fresh result) or file:// URI (replay). */
  resultImageUri: string;
  /** Original image URI; enables the before/after slider when present. */
  beforeImageUri?: string;
  processingTimeMs: number;
  operationsApplied: string[];
  onReset: () => void;
  /** Button label; defaults to "Edit Another Image". */
  resetLabel?: string;
}

const { width: screenWidth } = Dimensions.get('window');
const IMAGE_MAX_WIDTH = screenWidth - 32;
const SLIDER_HEIGHT = 380;

/**
 * Returns a shareable/saveable file:// URI for the result. A data: URI is
 * materialized into the cache directory; a file:// URI is returned as-is.
 */
async function toFileUri(resultImageUri: string): Promise<string> {
  if (!resultImageUri.startsWith('data:')) return resultImageUri;
  const base64 = resultImageUri.split(',')[1] ?? '';
  const fileUri = `${FileSystem.cacheDirectory}latitude_${Date.now()}.jpg`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return fileUri;
}

export const ResultView: React.FC<ResultViewProps> = ({
  resultImageUri,
  beforeImageUri,
  processingTimeMs,
  operationsApplied,
  onReset,
  resetLabel = 'Edit Another Image',
}) => {
  const { colors, spacing: sp = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 }, borderRadius: br = { sm: 8, md: 12, lg: 16, xl: 24, full: 9999 } } = useTheme();
  const [comparisonMode, setComparisonMode] = useState<'slider' | 'zoom'>(
    beforeImageUri ? 'slider' : 'zoom',
  );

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
      const fileUri = await toFileUri(resultImageUri);
      await MediaLibrary.saveToLibraryAsync(fileUri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Saved', 'Image has been saved to your gallery.');
    } catch (error: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        'Save Failed',
        error?.message || 'Could not save the image. Please try again.',
      );
    }
  }, [resultImageUri]);

  const shareImage = useCallback(async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const fileUri = await toFileUri(resultImageUri);
      await Share.share({
        url: Platform.OS === 'ios' ? fileUri : `file://${fileUri.replace('file://', '')}`,
        title: 'Latitude',
      });
    } catch (error: any) {
      Alert.alert('Share Failed', error?.message || 'Could not share the image.');
    }
  }, [resultImageUri]);

  const toggleMode = useCallback(() => {
    Haptics.selectionAsync();
    setComparisonMode((m) => (m === 'slider' ? 'zoom' : 'slider'));
  }, []);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { padding: sp.md }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.title, { color: colors.text }]}>Result</Text>

      {beforeImageUri && (
        <TouchableOpacity
          style={[
            styles.modeToggle,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
          onPress={toggleMode}
          activeOpacity={0.7}
        >
          <Ionicons
            name={comparisonMode === 'slider' ? 'search-outline' : 'swap-horizontal-outline'}
            size={16}
            color={colors.primary}
          />
          <Text style={[styles.modeToggleText, { color: colors.primary }]}>
            {comparisonMode === 'slider' ? 'Tap to zoom' : 'Tap to compare'}
          </Text>
        </TouchableOpacity>
      )}

      {comparisonMode === 'slider' && beforeImageUri ? (
        <BeforeAfterSlider
          beforeImageUri={beforeImageUri}
          afterImageUri={resultImageUri}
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
          <ZoomableView source={{ uri: resultImageUri }} />
        </View>
      )}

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
            Processed in{' '}
            <Text style={{ fontWeight: '700', color: colors.text }}>
              {(processingTimeMs / 1000).toFixed(2)}s
            </Text>
          </Text>
        </View>

        {operationsApplied.length > 0 && (
          <View style={{ marginTop: 8 }}>
            <Text
              style={[
                styles.operationsLabel,
                { color: colors.textSecondary },
              ]}
            >
              APPLIED OPERATIONS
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

      <View style={[styles.actionRow, { marginTop: 16, gap: 8 }]}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={saveToGallery}
          activeOpacity={0.7}
        >
          <LinearGradient
            colors={[colors.primaryDark, colors.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: br.md }]}
          />
          <Ionicons name="download-outline" size={20} color={colors.textInverse} />
          <Text style={[styles.actionButtonText, { color: colors.textInverse }]}>
            Save
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={shareImage}
          activeOpacity={0.7}
        >
          <LinearGradient
            colors={[colors.primary, colors.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: br.md }]}
          />
          <Ionicons name="share-outline" size={20} color={colors.textInverse} />
          <Text style={[styles.actionButtonText, { color: colors.textInverse }]}>
            Share
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[
          styles.resetButton,
          {
            borderColor: colors.primary,
            marginTop: sp.md,
            paddingVertical: 8,
            paddingHorizontal: sp.lg,
            borderRadius: br.md,
          },
        ]}
        onPress={onReset}
        activeOpacity={0.7}
      >
        <Ionicons name="arrow-back-outline" size={18} color={colors.primary} />
        <Text style={[styles.resetButtonText, { color: colors.primary }]}>
          {resetLabel}
        </Text>
      </TouchableOpacity>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { alignItems: 'center' },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.5,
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
  modeToggleText: { fontSize: 13, fontWeight: '600' },
  zoomContainer: { overflow: 'hidden' },
  metadataContainer: { width: '100%', borderWidth: 1 },
  metadataRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metadataText: { fontSize: 14 },
  operationsLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  operationTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  operationTag: { paddingVertical: 4, paddingHorizontal: 12, borderRadius: 16 },
  operationTagText: { fontSize: 12, fontWeight: '500' },
  actionRow: { flexDirection: 'row', width: '100%' },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 12,
    overflow: 'hidden',
  },
  actionButtonText: { fontSize: 15, fontWeight: '600', zIndex: 1 },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
  },
  resetButtonText: { fontSize: 14, fontWeight: '600' },
});
