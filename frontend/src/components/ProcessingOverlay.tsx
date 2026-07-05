/**
 * Processing Overlay Component
 *
 * Animated full-screen overlay shown during the UPLOADING_AND_PROCESSING state.
 * Displays a pulsating animation with contextual status text.
 */

import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeContext';

interface ProcessingOverlayProps {
  visible: boolean;
  statusText?: string;
}

export const ProcessingOverlay: React.FC<ProcessingOverlayProps> = ({
  visible,
  statusText = 'Developing your image...',
}) => {
  const { colors } = useTheme();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    // Pulsating circle animation
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.15,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    // Spinning animation
    const spin = Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 2000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    pulse.start();
    spin.start();

    return () => {
      pulse.stop();
      spin.stop();
    };
  }, [visible, pulseAnim, rotateAnim]);

  const rotateInterpolation = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  if (!visible) return null;

  return (
    <Modal transparent animationType="fade" visible={visible}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Animated.View
            style={[
              styles.iconContainer,
              { backgroundColor: colors.primaryLight },
              { transform: [{ scale: pulseAnim }] },
            ]}
          >
            <Animated.View
              style={{ transform: [{ rotate: rotateInterpolation }] }}
            >
              <Ionicons name="sparkles-outline" size={48} color={colors.primary} />
            </Animated.View>
          </Animated.View>

          <Text style={[styles.title, { color: colors.text }]}>Processing</Text>
          <Text style={[styles.statusText, { color: colors.textSecondary }]}>
            {statusText}
          </Text>

          <View style={styles.stepsRow}>
            <View style={[styles.stepDot, { backgroundColor: colors.divider }]} />
            <View
              style={[
                styles.stepDot,
                styles.stepDotActive,
                { backgroundColor: colors.primary },
              ]}
            />
            <View style={[styles.stepDot, { backgroundColor: colors.divider }]} />
          </View>

          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Compiling and applying your edit...
          </Text>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    borderRadius: 24,
    paddingVertical: 40,
    paddingHorizontal: 32,
    alignItems: 'center',
    marginHorizontal: 32,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  statusText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  stepsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stepDotActive: {
    width: 24,
  },
  hint: {
    fontSize: 12,
  },
});
