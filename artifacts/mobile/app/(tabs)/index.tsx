import React, { useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { GlassCard, StatusBadge, SectionLabel } from '@/components/GlassCard';
import { useMission } from '@/context/MissionContext';
import Moon3D from '@/components/Moon3D';


export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { recentAnalyses, loadRecentAnalyses } = useMission();
  const topPad = Platform.OS === 'web' ? 67 : insets.top;

  useEffect(() => { loadRecentAnalyses(); }, []);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: topPad + 16, paddingBottom: Platform.OS === 'web' ? 34 : insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.logo, { color: colors.primary }]}>LunaVision AI</Text>
            <Text style={[styles.logoSub, { color: colors.mutedForeground }]}>DEEP SPACE OPS</Text>
          </View>
          <View style={[styles.liveChip, { backgroundColor: `${colors.primary}20`, borderColor: `${colors.primary}40` }]}>
            <View style={[styles.liveDot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.liveText, { color: colors.primary }]}>LIVE TELEMETRY</Text>
          </View>
        </View>

        {/* Mission card */}
        <GlassCard style={styles.missionCard}>
          <View style={styles.missionRow}>
            <View>
              <Text style={[styles.missionId, { color: colors.foreground }]}>Mission: LUNA-01</Text>
              <Text style={[styles.missionPhase, { color: colors.mutedForeground }]}>Orbital Analysis Phase</Text>
            </View>
            <Feather name="activity" size={20} color={colors.primary} />
          </View>
          <View style={styles.statusRow}>
            <StatusBadge label="AI Ready" status="online" />
            <StatusBadge label="OpenRouter" status="online" />
            <StatusBadge label="System OK" status="online" />
          </View>
        </GlassCard>

        {/* Quick Actions */}
        <SectionLabel title="Quick Actions" style={styles.sectionLabel} />
        <View style={styles.actionGrid}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/(tabs)/upload')}
            activeOpacity={0.85}
          >
            <Feather name="upload-cloud" size={24} color={colors.primaryForeground} />
            <Text style={[styles.actionBtnText, { color: colors.primaryForeground }]}>Upload Image</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.glassBorder }]}
            onPress={() => router.push('/(tabs)/upload')}
            activeOpacity={0.85}
          >
            <Feather name="camera" size={24} color={colors.primary} />
            <Text style={[styles.actionBtnText, { color: colors.foreground }]}>Take Photo</Text>
          </TouchableOpacity>
        </View>

        {/* 3D Lunar Globe */}
        <SectionLabel title="3D Lunar Globe" style={styles.sectionLabel} />
        <View style={[styles.globeWrapper, { borderColor: `${colors.primary}25`, backgroundColor: colors.surfaceContainer }]}>
          <View style={styles.globeHeader}>
            <View style={styles.globeTitleRow}>
              <Feather name="globe" size={13} color={colors.primary} />
              <Text style={[styles.globeTitle, { color: colors.primary }]}>INTERACTIVE 3D TERRAIN</Text>
            </View>
            <View style={[styles.globeLiveDot, { backgroundColor: colors.safe }]} />
          </View>
          <Moon3D compact />
          <Text style={[styles.globeHint, { color: colors.mutedForeground }]}>
            Drag to orbit · Pinch to zoom · NASA GLB Dataset
          </Text>
        </View>

        {/* System Health */}
        <GlassCard style={styles.healthCard} padding={14}>

          <View style={styles.healthHeader}>
            <SectionLabel title="System Health" style={{ marginBottom: 0 }} />
            <Text style={[styles.healthAll, { color: colors.safe }]}>ALL NOMINAL</Text>
          </View>
          {[
            { label: 'AI Neural Core', value: 99, color: colors.safe },
            { label: 'Signal Uplink', value: 87, color: colors.primary },
            { label: 'Storage', value: 62, color: colors.tertiary },
            { label: 'OpenRouter API', value: 100, color: colors.safe },
          ].map(({ label, value, color }) => (
            <View key={label} style={styles.healthRow}>
              <Text style={[styles.healthLabel, { color: colors.mutedForeground }]}>{label}</Text>
              <View style={[styles.healthTrack, { backgroundColor: colors.surfaceContainerHigh }]}>
                <View style={[styles.healthFill, { width: `${value}%`, backgroundColor: color }]} />
              </View>
              <Text style={[styles.healthPct, { color }]}>{value}%</Text>
            </View>
          ))}
        </GlassCard>

        {/* Recent Analyses */}
        <SectionLabel title="Recent Analyses" style={styles.sectionLabel} />
        {recentAnalyses.length === 0 ? (
          <GlassCard style={styles.emptyCard}>
            <Feather name="moon" size={28} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>No analyses yet</Text>
            <Text style={[styles.emptyHint, { color: colors.outline }]}>Upload a lunar image to begin</Text>
          </GlassCard>
        ) : (
          recentAnalyses.map((a) => (
            <TouchableOpacity
              key={a.id}
              onPress={() => router.push('/(tabs)/mission')}
              activeOpacity={0.8}
            >
              <GlassCard style={styles.recentCard} padding={12}>
                <View style={[styles.recentIcon, { backgroundColor: `${colors.primary}22` }]}>
                  <Feather name="activity" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.recentZone, { color: colors.foreground }]} numberOfLines={1}>
                    {a.recommendedZone}
                  </Text>
                  <Text style={[styles.recentTime, { color: colors.mutedForeground }]}>
                    {new Date(a.timestamp).toLocaleString()}
                  </Text>
                </View>
                <View style={[styles.recentScore, { backgroundColor: `${colors.safe}20`, borderColor: `${colors.safe}40` }]}>
                  <Text style={[styles.recentScoreText, { color: colors.safe }]}>
                    {a.safetyScore.toFixed(0)}%
                  </Text>
                </View>
              </GlassCard>
            </TouchableOpacity>
          ))
        )}

        {/* Status footer */}
        <View style={styles.footer}>
          <View style={[styles.footerDot, { backgroundColor: colors.primary }]} />
          <Text style={[styles.footerText, { color: colors.mutedForeground }]}>
            LUNA_SVC_STABLE_1.0.0 · OpenRouter AI
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, gap: 8 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  logo: { fontSize: 20, fontFamily: 'Inter_700Bold', fontWeight: '700' as const, letterSpacing: 0.2 },
  logoSub: { fontSize: 10, fontWeight: '600' as const, letterSpacing: 1.5, marginTop: 2 },
  liveChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100, borderWidth: 1 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveText: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 0.8 },
  missionCard: { marginBottom: 8 },
  missionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  missionId: { fontSize: 18, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  missionPhase: { fontSize: 12, marginTop: 2 },
  statusRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  sectionLabel: { marginTop: 12, marginBottom: 8 },
  actionGrid: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  actionBtn: { flex: 1, borderRadius: 14, paddingVertical: 18, alignItems: 'center', gap: 8 },
  actionBtnText: { fontSize: 13, fontWeight: '600' as const },
  healthCard: { marginBottom: 8 },
  healthHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  healthAll: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 0.8 },
  healthRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  healthLabel: { fontSize: 12, width: 120 },
  healthTrack: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  healthFill: { height: '100%', borderRadius: 2 },
  healthPct: { fontSize: 11, fontWeight: '600' as const, width: 36, textAlign: 'right' },
  emptyCard: { alignItems: 'center', gap: 8, paddingVertical: 28 },
  emptyText: { fontSize: 15, fontWeight: '600' as const },
  emptyHint: { fontSize: 12 },
  recentCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  recentIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  recentZone: { fontSize: 13, fontWeight: '600' as const },
  recentTime: { fontSize: 11, marginTop: 2 },
  recentScore: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  recentScoreText: { fontSize: 12, fontWeight: '700' as const },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, justifyContent: 'center' },
  footerDot: { width: 6, height: 6, borderRadius: 3 },
  footerText: { fontSize: 10, fontWeight: '500' as const, letterSpacing: 0.3 },
  globeWrapper: {
    borderRadius: 16, borderWidth: 1, overflow: 'hidden', marginBottom: 4,
  },
  globeHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 12, paddingVertical: 8,
  },
  globeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  globeTitle: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 1.2 },
  globeLiveDot: { width: 7, height: 7, borderRadius: 4 },
  globeHint: {
    fontSize: 10, textAlign: 'center', paddingVertical: 6, letterSpacing: 0.3,
  },
});
