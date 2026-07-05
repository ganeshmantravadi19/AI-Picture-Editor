/**
 * BeforeAfterSlider — Interactive comparison slider.
 * Drag the divider handle left/right to reveal the original vs processed image.
 *
 * Uses react-native-gesture-handler for the drag gesture and Reanimated
 * for silky-smooth 60fps updates.
 */

import React from 'react';
import { View, StyleSheet, Image, Dimensions } from 'react-native';
import {
  Gesture,
  GestureDetector,
} from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  runOnJS,
  clamp,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';

interface BeforeAfterSliderProps {
  beforeImageUri: string;
  afterImageUri: string; // base64 data URI
  width?: number;
  height?: number;
}

const SCREEN_WIDTH = Dimensions.get('window').width;

export const BeforeAfterSlider: React.FC<BeforeAfterSliderProps> = ({
  beforeImageUri,
  afterImageUri,
  width = SCREEN_WIDTH - 32,
  height = 400,
}) => {
  const { colors, borderRadius: br } = useTheme();

  // The split position: 0.0 = all original, 1.0 = all processed
  const splitPosition = useSharedValue(0.5);
  const isDragging = useSharedValue(false);

  // ------------------------------------------------------------------
  // Pan gesture for the divider
  // ------------------------------------------------------------------

  const panGesture = Gesture.Pan()
    .onStart(() => {
      isDragging.value = true;
    })
    .onUpdate((e) => {
      const newPosition = clamp(e.absoluteX / width, 0.05, 0.95);
      splitPosition.value = newPosition;
    })
    .onEnd(() => {
      isDragging.value = false;
    });

  // ------------------------------------------------------------------
  // Animated clip for the "before" image (left side)
  // ------------------------------------------------------------------

  const beforeClipStyle = useAnimatedStyle(() => ({
    width: width * splitPosition.value,
  }));

  // ------------------------------------------------------------------
  // Divider handle animated style
  // ------------------------------------------------------------------

  const dividerStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: width * splitPosition.value - width / 2 },
    ],
    opacity: withSpring(isDragging.value ? 1 : 0.9),
  }));

  // ------------------------------------------------------------------
  // Labels
  // ------------------------------------------------------------------

  const beforeLabelStyle = useAnimatedStyle(() => ({
    opacity: splitPosition.value > 0.15 ? 1 : 0,
  }));

  const afterLabelStyle = useAnimatedStyle(() => ({
    opacity: splitPosition.value < 0.85 ? 1 : 0,
  }));

  return (
    <View
      style={[
        styles.container,
        {
          width,
          height,
          borderRadius: br.lg,
          borderColor: colors.border,
        },
      ]}
    >
      {/* After image (full) */}
      <Image
        source={{ uri: afterImageUri }}
        style={[styles.fullImage, { borderRadius: br.lg }]}
        resizeMode="cover"
      />

      {/* Before image (clipped) */}
      <Animated.View
        style={[
          styles.clipContainer,
          beforeClipStyle,
          { borderRadius: br.lg, overflow: 'hidden' },
        ]}
      >
        <Image
          source={{ uri: beforeImageUri }}
          style={[styles.fullImage, { width, height, borderRadius: br.lg }]}
          resizeMode="cover"
        />

        {/* BEFORE label */}
        <Animated.View style={[styles.label, styles.beforeLabel, beforeLabelStyle]}>
          <Ionicons name="image-outline" size={14} color="#fff" />
          <Animated.Text style={styles.labelText}>Original</Animated.Text>
        </Animated.View>
      </Animated.View>

      {/* Divider handle */}
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.divider, dividerStyle]}>
          <View style={styles.handleCircle}>
            <Ionicons
              name="swap-horizontal"
              size={20}
              color="#fff"
            />
          </View>
        </Animated.View>
      </GestureDetector>

      {/* AFTER label */}
      <Animated.View style={[styles.label, styles.afterLabel, afterLabelStyle]}>
        <Ionicons name="sparkles" size={14} color="#fff" />
        <Animated.Text style={styles.labelText}>Processed</Animated.Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
    alignSelf: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
    top: 0,
    left: 0,
  },
  clipContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: '100%',
    zIndex: 2,
  },
  divider: {
    position: 'absolute',
    top: 0,
    left: '50%',
    width: 4,
    height: '100%',
    zIndex: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  handleCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#4361ee',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    position: 'absolute',
    zIndex: 4,
  },
  beforeLabel: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    top: 12,
    left: 12,
  },
  afterLabel: {
    backgroundColor: 'rgba(67,97,238,0.8)',
    bottom: 12,
    right: 12,
  },
  labelText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
});
