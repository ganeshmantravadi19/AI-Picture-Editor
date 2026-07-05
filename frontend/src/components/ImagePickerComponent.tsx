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
import * as Haptics from 'expo-haptics';

import { SelectedImage } from '../types';
import { apiClient } from '../services/api';
import { useTheme } from '../theme/ThemeContext';

interface ImagePickerComponentProps {
  onImageSelected: (image: SelectedImage) => void;
  disabled?: boolean;
}

export const ImagePickerComponent: React.FC<ImagePickerComponentProps> = ({
  onImageSelected,
  disabled = false,
}) => {
  const { colors, borderRadius: br = { sm: 8, md: 12, lg: 16, xl: 24, full: 9999 } } = useTheme();
  const [isLoading, setIsLoading] = useState(false);

  // ------------------------------------------------------------------
  // Pick from gallery
  // ------------------------------------------------------------------

  const pickFromGallery = useCallback(async () => {
    Haptics.selectionAsync();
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
    Haptics.selectionAsync();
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
    <View style={styles.container}>
      <Text style={[styles.title, { color: colors.text }]}>New Edit</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Start from your library or the camera
      </Text>

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[
            styles.button,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: br.lg,
            },
          ]}
          onPress={pickFromGallery}
          disabled={disabled || isLoading}
          activeOpacity={0.7}
        >
          {isLoading ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <>
              <Ionicons name="images-outline" size={28} color={colors.primary} />
              <Text style={[styles.buttonText, { color: colors.text }]}>Library</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.button,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: br.lg,
            },
          ]}
          onPress={takePhoto}
          disabled={disabled || isLoading}
          activeOpacity={0.7}
        >
          {isLoading ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <>
              <Ionicons name="camera-outline" size={28} color={colors.primary} />
              <Text style={[styles.buttonText, { color: colors.text }]}>Camera</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    width: '100%',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    marginBottom: 24,
    textAlign: 'center',
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 16,
    width: '100%',
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8,
  },
});
