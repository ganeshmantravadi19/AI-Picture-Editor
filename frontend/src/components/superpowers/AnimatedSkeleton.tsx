/**
 * AnimatedSkeleton — Shimmer loading placeholder.
 * Uses Reanimated for smooth, performant shimmer animation.
 */

import React, { useEffect } from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  interpolateColor,
} from 'react-native-reanimated';

import { useTheme } from '../../theme/ThemeContext';

interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = 20,
  borderRadius: radius = 8,
  style,
}) => {
  const { colors } = useTheme();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 0.5, 1],
      colors.shimmer,
    ),
  }));

  return (
    <Animated.View
      style={[
        {
          width: width as any,
          height,
          borderRadius: radius,
        },
        animatedStyle,
        style,
      ]}
    />
  );
};

// ---------------------------------------------------------------------------
// Composed skeletons for common layouts
// ---------------------------------------------------------------------------

export const ImageSkeleton: React.FC = () => {
  const { borderRadius: br } = useTheme();
  return (
    <Skeleton
      width="100%"
      height={300}
      borderRadius={br.lg}
      style={{ marginBottom: 16 }}
    />
  );
};

export const TextSkeleton: React.FC<{ lines?: number }> = ({ lines = 3 }) => {
  return (
    <View style={{ gap: 8 }}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          width={i === lines - 1 ? '60%' : '100%'}
          height={14}
          borderRadius={4}
        />
      ))}
    </View>
  );
};

export const CardSkeleton: React.FC = () => {
  const { spacing: sp } = useTheme();
  return (
    <View style={{ padding: sp.md, gap: sp.sm }}>
      <ImageSkeleton />
      <TextSkeleton lines={2} />
    </View>
  );
};
