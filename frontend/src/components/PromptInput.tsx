/**
 * Prompt Input — natural-language edit description with preset chips.
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useTheme } from '../theme/ThemeContext';

interface PromptInputProps {
  onSubmit: (prompt: string) => void;
  disabled?: boolean;
}

const PRESET_PROMPTS = [
  { label: 'Vintage Film', prompt: 'Apply a warm vintage film look with faded colors' },
  { label: 'Cyberpunk', prompt: 'Apply cyberpunk neon style with high contrast and blue/pink tones' },
  { label: 'Bright & Contrasty', prompt: 'Increase brightness and contrast for a punchy look' },
  { label: 'Soft Dreamy', prompt: 'Soft dreamy look with reduced contrast and warm tones' },
];

export const PromptInput: React.FC<PromptInputProps> = ({
  onSubmit,
  disabled = false,
}) => {
  const { colors, borderRadius: br = { sm: 8, md: 12, lg: 16, xl: 24, full: 9999 } } = useTheme();
  const [customPrompt, setCustomPrompt] = useState('');

  const handleSubmit = useCallback(() => {
    const trimmed = customPrompt.trim();
    if (!trimmed) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onSubmit(trimmed);
  }, [customPrompt, onSubmit]);

  const handlePreset = useCallback(
    (prompt: string) => {
      Haptics.selectionAsync();
      onSubmit(prompt);
    },
    [onSubmit],
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.title, { color: colors.text }]}>Describe Your Edit</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Tell Latitude how the image should look
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsContainer}
      >
        {PRESET_PROMPTS.map((preset, idx) => (
          <TouchableOpacity
            key={idx}
            style={[
              styles.chip,
              {
                backgroundColor: colors.primaryLight,
                borderColor: colors.primary,
              },
            ]}
            onPress={() => handlePreset(preset.prompt)}
            disabled={disabled}
            activeOpacity={0.7}
          >
            <Text style={[styles.chipText, { color: colors.primary }]}>
              {preset.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.border,
            color: colors.text,
            borderRadius: br.md,
          },
        ]}
        placeholder="e.g., Warm vintage film with soft contrast..."
        placeholderTextColor={colors.textSecondary}
        value={customPrompt}
        onChangeText={setCustomPrompt}
        multiline
        maxLength={500}
        editable={!disabled}
        returnKeyType="default"
      />

      <TouchableOpacity
        style={[
          styles.submitButton,
          { backgroundColor: colors.primary, borderRadius: br.md },
          (!customPrompt.trim() || disabled) && styles.submitButtonDisabled,
        ]}
        onPress={handleSubmit}
        disabled={!customPrompt.trim() || disabled}
        activeOpacity={0.7}
      >
        <Ionicons name="sparkles-outline" size={20} color={colors.textInverse} />
        <Text style={[styles.submitButtonText, { color: colors.textInverse }]}>
          Apply Edit
        </Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    marginBottom: 16,
  },
  chipsScroll: { marginBottom: 12 },
  chipsContainer: { flexDirection: 'row', gap: 8, paddingRight: 16 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  input: {
    padding: 14,
    fontSize: 15,
    minHeight: 60,
    textAlignVertical: 'top',
    borderWidth: 1,
    marginBottom: 12,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  submitButtonDisabled: { opacity: 0.4 },
  submitButtonText: { fontSize: 16, fontWeight: '600' },
});
