/**
 * ZoomableView — Pinch-to-zoom + double-tap-to-zoom + pan gesture.
 * Built with react-native-gesture-handler and react-native-reanimated.
 */

import React, { useCallback } from 'react';
import { StyleSheet, Image, ImageStyle } from 'react-native';
import {
  Gesture,
  GestureDetector,
} from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  clamp,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';

interface ZoomableViewProps {
  source: { uri: string };
  style?: ImageStyle;
  maxZoom?: number;
  minZoom?: number;
  onLongPress?: () => void;
}

export const ZoomableView: React.FC<ZoomableViewProps> = ({
  source,
  style,
  maxZoom = 5,
  minZoom = 1,
  onLongPress,
}) => {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const focalX = useSharedValue(0);
  const focalY = useSharedValue(0);

  // ------------------------------------------------------------------
  // Pinch gesture
  // ------------------------------------------------------------------

  const pinchGesture = Gesture.Pinch()
    .onStart((e) => {
      savedScale.value = scale.value;
      focalX.value = e.focalX;
      focalY.value = e.focalY;
    })
    .onUpdate((e) => {
      const newScale = clamp(
        savedScale.value * e.scale,
        minZoom,
        maxZoom,
      );
      scale.value = newScale;

      // Adjust translation to keep focal point stationary
      const scaleDiff = newScale / savedScale.value;
      translateX.value = savedTranslateX.value + 
        (1 - scaleDiff) * (focalX.value - savedTranslateX.value / savedScale.value);
      translateY.value = savedTranslateY.value +
        (1 - scaleDiff) * (focalY.value - savedTranslateY.value / savedScale.value);
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  // ------------------------------------------------------------------
  // Pan gesture (two-finger pan only when zoomed)
  // ------------------------------------------------------------------

  const panGesture = Gesture.Pan()
    .minPointers(2)
    .maxPointers(2)
    .onStart(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    })
    .onUpdate((e) => {
      if (scale.value > 1) {
        translateX.value = savedTranslateX.value + e.translationX;
        translateY.value = savedTranslateY.value + e.translationY;
      }
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  // ------------------------------------------------------------------
  // Double-tap to zoom in/out
  // ------------------------------------------------------------------

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      if (scale.value > 1.5) {
        // Zoom out
        scale.value = withSpring(1);
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
        savedScale.value = 1;
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      } else {
        // Zoom in centered on tap
        scale.value = withSpring(2.5);
        savedScale.value = 2.5;
      }
    });

  // ------------------------------------------------------------------
  // Long press
  // ------------------------------------------------------------------

  const longPressGesture = Gesture.LongPress()
    .minDuration(500)
    .onEnd(() => {
      if (onLongPress) {
        runOnJS(onLongPress)();
      }
    });

  // ------------------------------------------------------------------
  // Composed gesture
  // ------------------------------------------------------------------

  const composed = Gesture.Simultaneous(
    pinchGesture,
    panGesture,
  );
  const allGestures = Gesture.Race(composed, doubleTapGesture, longPressGesture);

  // ------------------------------------------------------------------
  // Animated styles
  // ------------------------------------------------------------------

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={allGestures}>
      <Animated.View style={[styles.container, style]}>
        <Animated.Image
          source={source}
          style={[styles.image, animatedStyle]}
          resizeMode="contain"
        />
      </Animated.View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
