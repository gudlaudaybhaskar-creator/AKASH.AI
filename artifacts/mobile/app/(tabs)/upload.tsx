import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { GlassCard, SectionLabel } from '@/components/GlassCard';
import { useMission } from '@/context/MissionContext';

export default function UploadScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { setImage, imageUri } = useMission();
  const [loading, setLoading] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(4/3);
  const topPad = Platform.OS === 'web' ? 67 : insets.top;

  async function pickFromGallery() {
    setLoading(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission required', 'Please allow access to your photo library.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images' as ImagePicker.MediaType,
        allowsEditing: true,
        quality: 0.6,
        base64: true,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setAspectRatio(asset.width / (asset.height || 1));
        setImage(asset.uri, asset.base64 ?? '');
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } finally {
      setLoading(false);
    }
  }

  async function captureWithCamera() {
    setLoading(true);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission required', 'Please allow camera access.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: 'images' as ImagePicker.MediaType,
        allowsEditing: true,
        quality: 0.6,
        base64: true,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setAspectRatio(asset.width / (asset.height || 1));
        setImage(asset.uri, asset.base64 ?? '');
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } finally {
      setLoading(false);
    }
  }

  function startAnalysis() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push('/analysis');
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: topPad + 16, paddingBottom: Platform.OS === 'web' ? 34 : insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: colors.foreground }]}>Image Upload</Text>
          <View style={[styles.chip, { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}40` }]}>
            <Text style={[styles.chipText, { color: colors.primary }]}>MISSION: LUNA-01</Text>
          </View>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Upload or capture a lunar surface image to begin AI terrain analysis.
        </Text>

        {/* Image preview or picker */}
        {imageUri ? (
          <GlassCard style={[styles.previewCard, { height: undefined, aspectRatio: Math.min(Math.max(aspectRatio, 0.5), 2.5) }] as any} padding={0}>
            {/* Scan corner decoration */}
            <View style={[styles.corner, styles.cTL, { borderColor: colors.primary }]} />
            <View style={[styles.corner, styles.cTR, { borderColor: colors.primary }]} />
            <View style={[styles.corner, styles.cBL, { borderColor: colors.primary }]} />
            <View style={[styles.corner, styles.cBR, { borderColor: colors.primary }]} />
            <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="cover" />
            <View style={styles.previewOverlay}>
              <View style={[styles.hudItem, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
                <Text style={[styles.hudText, { color: colors.primary }]}>LAT: 89.21°S</Text>
              </View>
              <View style={[styles.hudItem, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
                <Text style={[styles.hudText, { color: colors.primary }]}>LON: 167.44°E</Text>
              </View>
            </View>
          </GlassCard>
        ) : (
          <GlassCard style={styles.dropZone}>
            <Feather name="image" size={40} color={colors.mutedForeground} />
            <Text style={[styles.dropTitle, { color: colors.foreground }]}>No image selected</Text>
            <Text style={[styles.dropHint, { color: colors.mutedForeground }]}>
              Choose a source below to upload or capture
            </Text>
          </GlassCard>
        )}

        {/* Source buttons */}
        <SectionLabel title="Select Source" style={styles.sectionLabel} />
        <View style={styles.sourceGrid}>
          <TouchableOpacity
            style={[styles.sourceBtn, { backgroundColor: colors.surfaceContainer, borderColor: colors.glassBorder }]}
            onPress={pickFromGallery}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Feather name="folder" size={28} color={colors.primary} />
            )}
            <Text style={[styles.sourceBtnTitle, { color: colors.foreground }]}>Gallery</Text>
            <Text style={[styles.sourceBtnSub, { color: colors.mutedForeground }]}>Photo library</Text>
          </TouchableOpacity>

          {Platform.OS !== 'web' && (
            <TouchableOpacity
              style={[styles.sourceBtn, { backgroundColor: colors.surfaceContainer, borderColor: colors.glassBorder }]}
              onPress={captureWithCamera}
              disabled={loading}
              activeOpacity={0.8}
            >
              <Feather name="camera" size={28} color={colors.primary} />
              <Text style={[styles.sourceBtnTitle, { color: colors.foreground }]}>Camera</Text>
              <Text style={[styles.sourceBtnSub, { color: colors.mutedForeground }]}>Capture live</Text>
            </TouchableOpacity>
          )}
        </View>

        {imageUri && (
          <TouchableOpacity
            style={[styles.analyseBtn, { backgroundColor: colors.primary }]}
            onPress={startAnalysis}
            activeOpacity={0.88}
          >
            <Feather name="cpu" size={18} color={colors.primaryForeground} />
            <Text style={[styles.analyseBtnText, { color: colors.primaryForeground }]}>
              RUN AI ANALYSIS
            </Text>
          </TouchableOpacity>
        )}

        {imageUri && (
          <TouchableOpacity
            style={[styles.clearBtn, { borderColor: colors.glassBorder }]}
            onPress={() => setImage('', '')}
            activeOpacity={0.8}
          >
            <Feather name="trash-2" size={14} color={colors.mutedForeground} />
            <Text style={[styles.clearBtnText, { color: colors.mutedForeground }]}>Clear Image</Text>
          </TouchableOpacity>
        )}

        {/* Info */}
        <GlassCard style={styles.infoCard} padding={12}>
          <Text style={[styles.infoTitle, { color: colors.mutedForeground }]}>SUPPORTED FORMATS</Text>
          {['High-resolution orbital imagery', 'JPEG / PNG lunar surface photos', 'Grayscale or colour images', 'Minimum 200×200 pixels recommended'].map((item) => (
            <View key={item} style={styles.infoRow}>
              <Feather name="check" size={12} color={colors.safe} />
              <Text style={[styles.infoText, { color: colors.mutedForeground }]}>{item}</Text>
            </View>
          ))}
        </GlassCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, gap: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { fontSize: 22, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, borderWidth: 1 },
  chipText: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 0.8 },
  subtitle: { fontSize: 13, lineHeight: 20 },
  previewCard: { overflow: 'hidden', borderRadius: 16, position: 'relative' },
  corner: { position: 'absolute', width: 20, height: 20, borderWidth: 2, zIndex: 10 },
  cTL: { top: 10, left: 10, borderRightWidth: 0, borderBottomWidth: 0 },
  cTR: { top: 10, right: 10, borderLeftWidth: 0, borderBottomWidth: 0 },
  cBL: { bottom: 10, left: 10, borderRightWidth: 0, borderTopWidth: 0 },
  cBR: { bottom: 10, right: 10, borderLeftWidth: 0, borderTopWidth: 0 },
  preview: { width: '100%', height: '100%' },
  previewOverlay: { position: 'absolute', top: 12, left: 12, gap: 4, zIndex: 5 },
  hudItem: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  hudText: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.3 },
  dropZone: { height: 180, alignItems: 'center', justifyContent: 'center', gap: 10 },
  dropTitle: { fontSize: 16, fontWeight: '600' as const },
  dropHint: { fontSize: 12, textAlign: 'center', paddingHorizontal: 20 },
  sectionLabel: { marginBottom: 4 },
  sourceGrid: { flexDirection: 'row', gap: 12 },
  sourceBtn: { flex: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 20, alignItems: 'center', gap: 8, elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 4 },
  sourceBtnTitle: { fontSize: 14, fontWeight: '600' as const },
  sourceBtnSub: { fontSize: 11 },
  analyseBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 16, borderRadius: 14, elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 5 },
  analyseBtnText: { fontSize: 14, fontWeight: '700' as const, letterSpacing: 1.2 },
  clearBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  clearBtnText: { fontSize: 13 },
  infoCard: {},
  infoTitle: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 1.2, marginBottom: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  infoText: { fontSize: 12 },
});
