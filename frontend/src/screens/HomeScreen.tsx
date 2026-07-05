/**
 * Home Screen — Latitude entry point.
 *
 * Shows edit history grid or empty state, plus a "New Edit" CTA.
 * Uses theme tokens, haptics, and Reanimated for cross-fade transitions.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';

import { useTheme } from '../theme/ThemeContext';
import {
  HistoryEntry,
  listEntries,
  getHistoryImageUri,
} from '../services/historyStore';

const { width: screenWidth } = Dimensions.get('window');
const CARD_GAP = 12;
const CARD_WIDTH = (screenWidth - 48 - CARD_GAP) / 2;

export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, spacing: sp, borderRadius: br, typography: typo } = useTheme();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Reload entries every time the screen is focused
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const result = await listEntries();
        if (active) {
          setEntries(result);
          setLoading(false);
        }
      })();
      return () => { active = false; };
    }, []),
  );

  const handleNewEdit = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate('Editor');
  }, [navigation]);

  const handleOpenEntry = useCallback(
    (entry: HistoryEntry) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      navigation.navigate('Editor', {
        replayEntry: {
          id: entry.id,
          beforeUri: getHistoryImageUri(entry.beforeFileName),
          afterBase64: null, // will be loaded in Editor
          afterFileName: entry.afterFileName,
          prompt: entry.prompt,
          operationsApplied: entry.operationsApplied,
          processingTimeMs: entry.processingTimeMs,
        },
      });
    },
    [navigation],
  );

  // ------------------------------------------------------------------
  // Empty state
  // ------------------------------------------------------------------

  if (!loading && entries.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.wordmark}>
          <Ionicons name="aperture-outline" size={24} color={colors.primary} />
          <Text style={[styles.wordmarkText, { color: colors.text }]}>Latitude</Text>
        </View>
        <View style={styles.emptyState}>
          <View style={[styles.emptyIconCircle, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="images-outline" size={48} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>No edits yet</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Your editing history will appear here.{'\n'}Start by creating your first edit.
          </Text>
          <TouchableOpacity
            style={[
              styles.newEditButton,
              { backgroundColor: colors.primary, borderRadius: br.md },
            ]}
            onPress={handleNewEdit}
            activeOpacity={0.85}
          >
            <Ionicons name="add-circle-outline" size={20} color={colors.textInverse} />
            <Text style={[styles.newEditText, { color: colors.textInverse }]}>
              New Edit
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ------------------------------------------------------------------
  // History grid
  // ------------------------------------------------------------------

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={entries}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerStyle={{ padding: 16, paddingTop: 8 }}
        columnWrapperStyle={{ gap: CARD_GAP, marginBottom: CARD_GAP }}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.wordmark}>
              <Ionicons name="aperture-outline" size={24} color={colors.primary} />
              <Text style={[styles.wordmarkText, { color: colors.text }]}>Latitude</Text>
            </View>
            <TouchableOpacity
              style={[
                styles.newEditButton,
                { backgroundColor: colors.primary, borderRadius: br.md },
              ]}
              onPress={handleNewEdit}
              activeOpacity={0.85}
            >
              <Ionicons name="add" size={18} color={colors.textInverse} />
              <Text style={[styles.newEditText, { color: colors.textInverse }]}>
                New
              </Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderRadius: br.md,
                borderColor: colors.border,
              },
            ]}
            onPress={() => handleOpenEntry(item)}
            activeOpacity={0.85}
          >
            <Image
              source={{ uri: getHistoryImageUri(item.afterFileName) }}
              style={styles.cardImage}
              resizeMode="cover"
            />
            <View style={styles.cardMeta}>
              <Text
                style={[styles.cardPrompt, { color: colors.text }]}
                numberOfLines={2}
              >
                {item.prompt}
              </Text>
              <Text style={[styles.cardTime, { color: colors.textSecondary }]}>
                {formatRelativeTime(item.timestamp)}
              </Text>
            </View>
          </TouchableOpacity>
        )}
        ListFooterComponent={loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : null}
      />
    </View>
  );
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatRelativeTime(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diffMs = now - then;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 16, paddingHorizontal: 4, marginBottom: 4,
  },
  wordmark: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  wordmarkText: {
    fontSize: 22, fontWeight: '700', letterSpacing: -0.3,
  },
  newEditButton: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: 10, paddingHorizontal: 18,
  },
  newEditText: { fontSize: 14, fontWeight: '600' },

  // Empty state
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  emptyIconCircle: {
    width: 100, height: 100, borderRadius: 50,
    justifyContent: 'center', alignItems: 'center', marginBottom: 20,
  },
  emptyTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  emptySubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 28 },

  // Grid cards
  card: { width: CARD_WIDTH, borderWidth: 1, overflow: 'hidden' },
  cardImage: { width: '100%', height: CARD_WIDTH, backgroundColor: '#262628' },
  cardMeta: { padding: 10, gap: 4 },
  cardPrompt: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
  cardTime: { fontSize: 11 },
});
