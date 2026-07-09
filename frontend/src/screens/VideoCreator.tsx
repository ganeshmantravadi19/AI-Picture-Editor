/**
 * Video Creator — pick multiple images, choose effects, generate a video.
 */

import React, { useCallback, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  ActivityIndicator, Alert, Image,
} from 'react-native';
import * as ExpoImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useTheme } from '../theme/ThemeContext';
import { apiClient, ApiError } from '../services/api';
import type { FrameEffect, VideoPipelineResponse } from '../types';
import type { RootStackParamList } from '../navigation/types';

const EFFECT_PRESETS: { label: string; effects: FrameEffect[] }[] = [
  { label: 'Vintage Film', effects: [{ operation: 'vintage_tone', params: { warmth: 15, saturation: 0.7 }, start_frame: 0, end_frame: 99999 }] },
  { label: 'Cyberpunk', effects: [{ operation: 'cyberpunk_neon', params: { bilateral_diameter: 9, bilateral_sigma_color: 75, bilateral_sigma_space: 75, contrast_alpha: 1.4, contrast_beta: -20, red_multiplier: 1.2, blue_multiplier: 1.4 }, start_frame: 0, end_frame: 99999 }] },
  { label: 'Bright Pop', effects: [{ operation: 'contrast', params: { exposure: 1.3 }, start_frame: 0, end_frame: 99999 }] },
  { label: 'None', effects: [] },
];

type Props = NativeStackScreenProps<RootStackParamList, 'VideoCreator'>;

export const VideoCreator: React.FC<Props> = ({ navigation }) => {
  const { colors, borderRadius: br } = useTheme();
  const [images, setImages] = useState<{ uri: string; fileName: string; mimeType: string }[]>([]);
  const [selectedEffect, setSelectedEffect] = useState(EFFECT_PRESETS[0]);
  const [fps, setFps] = useState(10);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VideoPipelineResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pickImages = useCallback(async () => {
    const perm = await ExpoImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permission Required'); return; }
    const res = await ExpoImagePicker.launchImageLibraryAsync({
      mediaTypes: ExpoImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (!res.canceled && res.assets?.length) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setImages(res.assets.map(a => ({ uri: a.uri, fileName: a.fileName || 'frame.jpg', mimeType: a.mimeType || 'image/jpeg' })));
      setResult(null);
      setError(null);
    }
  }, []);

  const [statusMsg, setStatusMsg] = useState('');

  const generate = useCallback(async () => {
    if (images.length < 2) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setLoading(true);
    setError(null);
    setResult(null);
    setStatusMsg('Uploading images...');
    try {
      setStatusMsg('Generating video...');
      const res = await apiClient.generateVideoFromImages(images, selectedEffect.effects, fps);
      console.log('Video response:', JSON.stringify({ status: res.status, frames: res.total_frames, duration: res.duration_seconds, videoUrl: res.video_url }));
      if (res.video_url) {
        setStatusMsg('Downloading video...');
        setResult(res);
        setStatusMsg('Video ready!');
      } else {
        setError('Video processed but no download URL returned.');
      }
    } catch (e: any) {
      console.error('Video gen error:', e);
      setError(e instanceof ApiError ? e.message : 'Failed: ' + (e?.message || 'unknown error'));
    } finally {
      setLoading(false);
    }
  }, [images, selectedEffect, fps]);

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}><Ionicons name="close" size={24} color={colors.text} /></TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Create Video</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* Image picker */}
      <TouchableOpacity style={[styles.pickBtn, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={pickImages}>
        <Ionicons name="images-outline" size={28} color={colors.primary} />
        <Text style={[styles.pickText, { color: colors.primary }]}>
          {images.length ? `${images.length} images selected` : 'Select Images (2+)'}
        </Text>
      </TouchableOpacity>

      {images.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.previewRow}>
          {images.map((img, i) => (
            <Image key={i} source={{ uri: img.uri }} style={[styles.thumb, { borderRadius: br.sm }]} />
          ))}
        </ScrollView>
      )}

      {/* Effects */}
      <Text style={[styles.label, { color: colors.textSecondary }]}>Effect</Text>
      <View style={styles.effectRow}>
        {EFFECT_PRESETS.map((p) => (
          <TouchableOpacity
            key={p.label}
            style={[styles.effectChip, selectedEffect.label === p.label ? { backgroundColor: colors.primary } : { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
            onPress={() => { setSelectedEffect(p); setResult(null); }}
          >
            <Text style={{ color: selectedEffect.label === p.label ? colors.textInverse : colors.text, fontSize: 12, fontWeight: '600' }}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* FPS */}
      <Text style={[styles.label, { color: colors.textSecondary }]}>FPS: {fps}</Text>
      <View style={styles.fpsRow}>
        {[5, 10, 15, 24, 30].map((f) => (
          <TouchableOpacity key={f} style={[styles.fpsBtn, fps === f ? { backgroundColor: colors.primary } : { backgroundColor: colors.surfaceAlt }]} onPress={() => setFps(f)}>
            <Text style={{ color: fps === f ? colors.textInverse : colors.text }}>{f}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Generate */}
      <TouchableOpacity
        style={[styles.genBtn, { backgroundColor: colors.primary, opacity: images.length < 2 || loading ? 0.5 : 1 }]}
        onPress={generate}
        disabled={images.length < 2 || loading}
      >
        {loading ? <ActivityIndicator color={colors.textInverse} /> : <><Ionicons name="videocam" size={20} color={colors.textInverse} /><Text style={styles.genText}>Generate Video</Text></>}
      </TouchableOpacity>

      {loading && <Text style={[styles.statusText, { color: colors.textSecondary }]}>{statusMsg}</Text>}
      {error && <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>}

      {/* Result */}
      {result?.video_url && (
        <View style={[styles.resultCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.resultTitle, { color: colors.text }]}>Video Ready</Text>
          <Text style={{ color: colors.textSecondary }}>{result.total_frames} frames · {(result.duration_seconds ?? 0).toFixed(1)}s · {result.processing_time_ms}ms</Text>
          <video
            src={`${apiClient.getConfig().baseUrl}${result.video_url}`}
            controls
            style={{ width: '100%', maxHeight: 240, marginTop: 8, borderRadius: 8 }}
          />
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 48 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 20, fontWeight: '700' },
  pickBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderRadius: 12, borderWidth: 1, marginBottom: 12 },
  pickText: { fontSize: 15, fontWeight: '600' },
  previewRow: { marginBottom: 20 },
  thumb: { width: 64, height: 64, marginRight: 8 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 8, marginTop: 4 },
  effectRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  effectChip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1 },
  fpsRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  fpsBtn: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8 },
  genBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 12, marginBottom: 12 },
  genText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  errorText: { textAlign: 'center', marginTop: 8 },
  statusText: { textAlign: 'center', marginTop: 8, fontSize: 13 },
  resultCard: { padding: 12, borderRadius: 12, borderWidth: 1, marginTop: 8 },
  resultTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
});
