/**
 * Prompt Input Component
 *
 * Text input for the user to describe desired edits in natural language.
 * Includes preset suggestion chips for quick selection.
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
  const { colors, borderRadius: br } = useTheme();
  const [customPrompt, setCustomPrompt] = useState('');

  const handleSubmit = useCallback(() => {
    const trimmed = customPrompt.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  }, [customPrompt, onSubmit]);

  const handlePreset = useCallback(
    (prompt: string) => {
      onSubmit(prompt);
    },
    [onSubmit],
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: colors.surface, borderTopColor: colors.border }]}
    >
      <Text style={[styles.title, { color: colors.text }]}>Describe Your Edit</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Tell the AI how you want your image transformed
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
            style={[styles.chip, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
            onPress={() => handlePreset(preset.prompt)}
            disabled={disabled}
            activeOpacity={0.7}
          >
            <Text style={[styles.chipText, { color: colors.primary }]}>{preset.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, { backgroundColor: colors.surfaceAlt, color: colors.text, borderColor: colors.border }]}
          placeholder="e.g., Make it look like a vintage film photo..."
          placeholderTextColor={colors.textSecondary}
          value={customPrompt}
          onChangeText={setCustomPrompt}
          multiline
          maxLength={500}
          editable={!disabled}
          returnKeyType="default"
        />
      </View>

      <TouchableOpacity
        style={[
          styles.submitButton,
          { backgroundColor: colors.primary, borderRadius: br.md },
          (!customPrompt.trim() || disabled) && { opacity: 0.5 },
        ]}
        onPress={handleSubmit}
        disabled={!customPrompt.trim() || disabled}
        activeOpacity={0.85}
      >
        <Ionicons name="sparkles" size={18} color={colors.textInverse} />
        <Text style={[styles.submitButtonText, { color: colors.textInverse }]}>
          Apply AI Filter
        </Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#6c757d',
    marginBottom: 16,
  },
  chipsScroll: {
    marginBottom: 12,
  },
  chipsContainer: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 16,
  },
  chip: {
    backgroundColor: '#eef2ff',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#c7d2fe',
  },
  chipText: {
    fontSize: 13,
    color: '#4361ee',
    fontWeight: '600',
  },
  inputRow: {
    marginBottom: 12,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: '#1a1a2e',
    minHeight: 60,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#4361ee',
    paddingVertical: 14,
    borderRadius: 12,
    elevation: 3,
    shadowColor: '#4361ee',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  submitButtonDisabled: {
    backgroundColor: '#a5b4fc',
    elevation: 1,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
