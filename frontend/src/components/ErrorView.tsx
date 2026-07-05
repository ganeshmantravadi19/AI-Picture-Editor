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
  return (
    <View style={styles.container}>
      <View style={styles.iconContainer}>
        <Ionicons name="alert-circle" size={64} color="#e63946" />
      </View>

      <Text style={styles.title}>Processing Failed</Text>
      <Text style={styles.message}>{error.message}</Text>

      {error.error_code && (
        <View style={styles.codeContainer}>
          <Text style={styles.codeLabel}>Error Code:</Text>
          <Text style={styles.codeValue}>{error.error_code}</Text>
        </View>
      )}

      {error.details && (
        <View style={styles.detailsContainer}>
          <Text style={styles.detailsTitle}>Details:</Text>
          <Text style={styles.detailsText}>
            {JSON.stringify(error.details, null, 2)}
          </Text>
        </View>
      )}

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={onRetry}
          activeOpacity={0.7}
        >
          <Ionicons name="refresh" size={18} color="#FFFFFF" />
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.resetButton}
          onPress={onReset}
          activeOpacity={0.7}
        >
          <Ionicons name="home-outline" size={18} color="#4361ee" />
          <Text style={styles.resetButtonText}>Start Over</Text>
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
    backgroundColor: '#f8f9fa',
  },
  iconContainer: {
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 8,
  },
  message: {
    fontSize: 15,
    color: '#6c757d',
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
    color: '#6c757d',
    fontWeight: '600',
  },
  codeValue: {
    fontSize: 13,
    color: '#e63946',
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }),
    backgroundColor: '#fce4e4',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  detailsContainer: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  detailsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6c757d',
    marginBottom: 4,
  },
  detailsText: {
    fontSize: 11,
    color: '#495057',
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
    backgroundColor: '#e63946',
    paddingVertical: 14,
    borderRadius: 12,
    elevation: 3,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  resetButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#4361ee',
  },
  resetButtonText: {
    fontSize: 15,
    color: '#4361ee',
    fontWeight: '600',
  },
});


