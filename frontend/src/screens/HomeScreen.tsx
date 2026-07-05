/**
 * Home Screen — Latitude's entry point.
 * Wordmark header, grid of past edits from the history store, empty state,
 * and the "New Edit" call to action.
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  Dimensions,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useTheme } from '../theme/ThemeContext';
import { historyStore, HistoryEntry } from '../services/historyStore';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

const { width: screenWidth } = Dimensions.get('window');
const GRID_GAP = 12;
const H_PADDING = 16;
const TILE_WIDTH = (screenWidth - H_PADDING * 2 - GRID_GAP) / 2;

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { colors, spacing: sp = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 }, borderRadius: br = { sm: 8, md: 12, lg: 16, xl: 24, full: 9999 } } = useTheme();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      historyStore
        .listEntries()
        .then((list) => {
          if (active) setEntries(list);
        })
        .catch((e) => console.warn('history load failed', e));
      return () => {
        active = false;
      };
    }, []),
  );

  const startVideo = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate('VideoCreator');
  }, [navigation]);

  const startNewEdit = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate('Editor');
  }, [navigation]);

  const openEntry = useCallback(
    (entry: HistoryEntry) => {
      Haptics.selectionAsync();
      navigation.navigate('Editor', { replayEntry: entry });
    },
    [navigation],
  );

  const renderTile = useCallback(
    ({ item }: { item: HistoryEntry }) => (
      <TouchableOpacity
        style={[
          styles.tile,
          {
            width: TILE_WIDTH,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: br.md,
          },
        ]}
        onPress={() => openEntry(item)}
        activeOpacity={0.8}
      >
        <Image
          source={{ uri: item.afterPath }}
          style={[styles.tileImage, { backgroundColor: colors.surfaceAlt }]}
          resizeMode="cover"
        />
        <View style={styles.tileMeta}>
          <Text
            style={[styles.tilePrompt, { color: colors.text }]}
            numberOfLines={2}
          >
            {item.prompt}
          </Text>
          <Text style={[styles.tileDate, { color: colors.textSecondary }]}>
            {formatDate(item.timestamp)}
          </Text>
        </View>
      </TouchableOpacity>
    ),
    [colors, br, openEntry],
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[styles.wordmark, { color: colors.text }]}>LATITUDE</Text>
        <Text style={[styles.tagline, { color: colors.textSecondary }]}>
          AI-powered photo grading
        </Text>
      </View>

      {entries.length === 0 ? (
        <View style={styles.emptyState}>
          <View
            style={[
              styles.emptyIcon,
              { backgroundColor: colors.primaryLight, borderRadius: br.full },
            ]}
          >
            <Ionicons name="aperture-outline" size={56} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            No edits yet
          </Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            Your finished edits will appear here.{'\n'}Start by creating your first one.
          </Text>
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => item.id}
          renderItem={renderTile}
          numColumns={2}
          columnWrapperStyle={{ gap: GRID_GAP }}
          contentContainerStyle={{
            paddingHorizontal: H_PADDING,
            paddingBottom: 120,
            gap: GRID_GAP,
          }}
          showsVerticalScrollIndicator={false}
        />
      )}

      <View style={[styles.ctaContainer, { paddingHorizontal: sp.md }]}>
        <TouchableOpacity
          style={[styles.ctaButton, { backgroundColor: colors.primary, borderRadius: br.md }]}
          onPress={startNewEdit}
          activeOpacity={0.8}
        >
          <Ionicons name="add-outline" size={22} color={colors.textInverse} />
          <Text style={[styles.ctaText, { color: colors.textInverse }]}>New Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.ctaButton, { backgroundColor: colors.surfaceAlt, borderRadius: br.md, borderWidth: 1, borderColor: colors.border }]}
          onPress={startVideo}
          activeOpacity={0.8}
        >
          <Ionicons name="videocam-outline" size={22} color={colors.primary} />
          <Text style={[styles.ctaText, { color: colors.primary }]}>Create Video</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 20,
  },
  wordmark: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 6,
  },
  tagline: {
    fontSize: 13,
    letterSpacing: 0.5,
    marginTop: 4,
  },
  tile: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  tileImage: {
    width: '100%',
    aspectRatio: 1,
  },
  tileMeta: { padding: 10 },
  tilePrompt: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  tileDate: {
    fontSize: 11,
    marginTop: 4,
    letterSpacing: 0.5,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  ctaContainer: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 12,
  },
  ctaButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
