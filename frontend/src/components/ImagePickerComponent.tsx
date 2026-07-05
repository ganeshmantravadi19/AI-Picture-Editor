/**
 * Image Picker Component
 *
 * Wraps expo-image-picker with auto-scaling to prevent network saturation.
 * Captures images from gallery or camera with configurable max dimensions.
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import * as ExpoImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';

import { SelectedImage } from '../types';
import { apiClient } from '../services/api';
import { useTheme } from '../theme/ThemeContext';

import { SelectedImage } from '../types';
import { apiClient } from '../services/api';

interface ImagePickerComponentProps {
  onImageSelected: (image: SelectedImage) => void;
  disabled?: boolean;
}

export const ImagePickerComponent: React.FC<ImagePickerComponentProps> = ({
  onImageSelected,
  disabled = false,
}) => {
  const { colors, borderRadius: br } = useTheme();
  const [isLoading, setIsLoading] = useState(false);

  // ------------------------------------------------------------------
  // Pick from gallery
  // ------------------------------------------------------------------

  const pickFromGallery = useCallback(async () => {
    // Request permission
    const permission = await ExpoImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Permission Required',
        'Gallery access is needed to select images. Please enable it in Settings.',
      );
      return;
    }

    setIsLoading(true);
    try {
      const config = apiClient.getConfig();
      const result = await ExpoImagePicker.launchImageLibraryAsync({
        mediaTypes: ExpoImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: config.uploadQuality / 100,
        exif: false,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        setIsLoading(false);
        return;
      }

      const asset = result.assets[0];

      // Auto-scale if dimensions exceed the max dimension threshold
      let processedUri = asset.uri;
      let processedWidth = asset.width || 0;
      let processedHeight = asset.height || 0;

      if (
        processedWidth > config.maxImageDimension ||
        processedHeight > config.maxImageDimension
      ) {
        const manipResult = await ImageManipulator.manipulateAsync(
          asset.uri,
          [
            {
              resize: {
                width: Math.min(asset.width, config.maxImageDimension),
                height: Math.min(asset.height, config.maxImageDimension),
              },
            },
          ],
          {
            compress: config.uploadQuality / 100,
            format: ImageManipulator.SaveFormat.JPEG,
          },
        );
        processedUri = manipResult.uri;
        processedWidth = manipResult.width;
        processedHeight = manipResult.height;
      }

      const selectedImage: SelectedImage = {
        uri: processedUri,
        fileName: asset.fileName || `photo_${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        width: processedWidth,
        height: processedHeight,
        fileSize: asset.fileSize || 0,
      };

      onImageSelected(selectedImage);
    } catch (error: any) {
      Alert.alert(
        'Selection Failed',
        error?.message || 'Could not select image. Please try again.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [onImageSelected]);

  // ------------------------------------------------------------------
  // Take photo with camera
  // ------------------------------------------------------------------

  const takePhoto = useCallback(async () => {
    const permission = await ExpoImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Permission Required',
        'Camera access is needed to take photos. Please enable it in Settings.',
      );
      return;
    }

    setIsLoading(true);
    try {
      const config = apiClient.getConfig();
      const result = await ExpoImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: config.uploadQuality / 100,
        exif: false,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        setIsLoading(false);
        return;
      }

      const asset = result.assets[0];

      // Auto-scale
      let processedUri = asset.uri;
      let processedWidth = asset.width || 0;
      let processedHeight = asset.height || 0;

      if (
        processedWidth > config.maxImageDimension ||
        processedHeight > config.maxImageDimension
      ) {
        const manipResult = await ImageManipulator.manipulateAsync(
          asset.uri,
          [
            {
              resize: {
                width: Math.min(asset.width, config.maxImageDimension),
                height: Math.min(asset.height, config.maxImageDimension),
              },
            },
          ],
          {
            compress: config.uploadQuality / 100,
            format: ImageManipulator.SaveFormat.JPEG,
          },
        );
        processedUri = manipResult.uri;
        processedWidth = manipResult.width;
        processedHeight = manipResult.height;
      }

      const selectedImage: SelectedImage = {
        uri: processedUri,
        fileName: `camera_${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
        width: processedWidth,
        height: processedHeight,
        fileSize: asset.fileSize || 0,
      };

      onImageSelected(selectedImage);
    } catch (error: any) {
      Alert.alert(
        'Camera Error',
        error?.message || 'Could not take photo. Please try again.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [onImageSelected]);

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: br.lg }]}>
      <Text style={[styles.title, { color: colors.text }]}>Select an Image</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Choose a photo to transform
      </Text>

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.pickButton, { backgroundColor: colors.primary, borderRadius: br.md }]}
          onPress={pickFromGallery}
          disabled={disabled || isLoading}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color={colors.textInverse} size="small" />
          ) : (
            <>
              <Ionicons name="images-outline" size={22} color={colors.textInverse} />
              <Text style={[styles.buttonLabel, { color: colors.textInverse }]}>Gallery</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.pickButton, styles.cameraBtn, { borderColor: colors.primary, borderRadius: br.md }]}
          onPress={takePhoto}
          disabled={disabled || isLoading}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <>
              <Ionicons name="camera-outline" size={22} color={colors.primary} />
              <Text style={[styles.buttonLabel, { color: colors.primary }]}>Camera</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  card: { padding: 20, borderWidth: 1, width: '100%' },
  title: { fontSize: 16, fontWeight: '700', textAlign: 'center', marginBottom: 4 },
  subtitle: { fontSize: 13, textAlign: 'center', marginBottom: 20 },
  buttonRow: { flexDirection: 'row', gap: 12 },
  pickButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  cameraBtn: { backgroundColor: 'transparent', borderWidth: 1.5 },
  buttonLabel: { fontSize: 15, fontWeight: '600' },
});
    gap: 16,
  },
  button: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    borderRadius: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  galleryButton: {
    backgroundColor: '#4361ee',
  },
  cameraButton: {
    backgroundColor: '#3a0ca3',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 8,
  },
});
