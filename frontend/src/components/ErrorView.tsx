/**
 * Error View Component
 *
 * Displayed during the CRITICAL_EXCEPTION_RECOVERY state.
 * Shows a structured error message with recovery options.
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ErrorResponse } from '../types';
import { useTheme } from '../theme/ThemeContext';

interface ErrorViewProps {
  error: ErrorResponse;
  onRetry: () => void;
  onReset: () => void;
}

export const ErrorView: React.FC<ErrorViewProps> = ({
  error,
  onRetry,
  onReset,
}) => {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.iconContainer}>
        <Ionicons name="alert-circle-outline" size={64} color={colors.error} />
      </View>

      <Text style={[styles.title, { color: colors.text }]}>Processing Failed</Text>
      <Text style={[styles.message, { color: colors.textSecondary }]}>{error.message}</Text>

      {error.error_code && (
        <View style={styles.codeContainer}>
          <Text style={[styles.codeLabel, { color: colors.textSecondary }]}>Error Code:</Text>
          <Text
            style={[
              styles.codeValue,
              { color: colors.error, backgroundColor: colors.surfaceAlt },
            ]}
          >
            {error.error_code}
          </Text>
        </View>
      )}

      {error.details && (
        <View
          style={[
            styles.detailsContainer,
            { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
          ]}
        >
          <Text style={[styles.detailsTitle, { color: colors.textSecondary }]}>Details:</Text>
          <Text style={[styles.detailsText, { color: colors.textSecondary }]}>
            {JSON.stringify(error.details, null, 2)}
          </Text>
        </View>
      )}

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.retryButton, { backgroundColor: colors.error }]}
          onPress={onRetry}
          activeOpacity={0.7}
        >
          <Ionicons name="refresh-outline" size={18} color="#ffffff" />
          <Text style={[styles.retryButtonText, { color: '#ffffff' }]}>Retry</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.resetButton,
            { backgroundColor: colors.surface, borderColor: colors.primary },
          ]}
          onPress={onReset}
          activeOpacity={0.7}
        >
          <Ionicons name="home-outline" size={18} color={colors.primary} />
          <Text style={[styles.resetButtonText, { color: colors.primary }]}>Start Over</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  iconContainer: {
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
  },
  message: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 16,
  },
  codeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  codeLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  codeValue: {
    fontSize: 13,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }),
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  detailsContainer: {
    width: '100%',
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
  },
  detailsTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  detailsText: {
    fontSize: 11,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }),
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  retryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 12,
  },
  retryButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  resetButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  resetButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
