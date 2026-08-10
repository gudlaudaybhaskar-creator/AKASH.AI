import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Share,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { GlassCard, SectionLabel } from '@/components/GlassCard';
import { useMission, MissionReport } from '@/context/MissionContext';

import { Skeleton } from '@/components/Skeleton';

function ReportSection({ title, icon, children }: {
  title: string;
  icon: string;
  children: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <GlassCard style={styles.section}>
      <View style={styles.sectionHeader}>
        <Feather name={icon as 'info'} size={14} color={colors.primary} />
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>{title.toUpperCase()}</Text>
      </View>
      {children}
    </GlassCard>
  );
}

export default function ReportScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { analysisResult, report, generateReport } = useMission();
  const [loading, setLoading] = useState(false);
  const [localReport, setLocalReport] = useState<MissionReport | null>(report);
  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom;

  const activeReport = localReport ?? report;

  async function handleGenerate() {
    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const result = await generateReport();
      if (result) setLocalReport(result);
      else Alert.alert('Error', 'Failed to generate report. Please retry.');
    } finally {
      setLoading(false);
    }
  }

  async function handleShare() {
    if (!activeReport) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const text = [
      `LUNAVISION AI — MISSION REPORT`,
      `Mission ID: ${activeReport.missionId}`,
      `Date: ${new Date(activeReport.timestamp).toLocaleString()}`,
      '',
      `MISSION SUMMARY`,
      activeReport.missionSummary,
      '',
      `DETECTED HAZARDS`,
      ...activeReport.detectedHazards.map(h => `• ${h}`),
      '',
      `LANDING RECOMMENDATION`,
      activeReport.landingRecommendation,
      '',
      `ESTIMATED RISK: ${activeReport.estimatedRisk}`,
      '',
      `AI EXPLANATION`,
      activeReport.aiExplanation,
    ].join('\n');

    await Share.share({ message: text, title: 'LunaVision Mission Report' });
  }

  if (!analysisResult) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <View style={[styles.emptyContainer, { paddingTop: topPad + 60 }]}>
          <View style={[styles.emptyIcon, { backgroundColor: `${colors.primary}15` }]}>
            <Feather name="file-text" size={36} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No Report Available</Text>
          <Text style={[styles.emptyHint, { color: colors.mutedForeground }]}>
            Run an AI analysis first to generate your mission report.
          </Text>
          <TouchableOpacity
            style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/(tabs)/upload')}
            activeOpacity={0.88}
          >
            <Text style={[styles.emptyBtnText, { color: colors.primaryForeground }]}>UPLOAD IMAGE</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: topPad + 8, paddingBottom: bottomPad + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.pageTitle, { color: colors.foreground }]}>Mission Report</Text>
            {activeReport && (
              <Text style={[styles.reportId, { color: colors.primary }]}>
                {activeReport.missionId}
              </Text>
            )}
          </View>
          {activeReport && (
            <TouchableOpacity
              style={[styles.shareBtn, { backgroundColor: colors.surfaceContainer, borderColor: colors.glassBorder }]}
              onPress={handleShare}
              activeOpacity={0.85}
            >
              <Feather name="share-2" size={16} color={colors.primary} />
              <Text style={[styles.shareBtnText, { color: colors.primary }]}>Share</Text>
            </TouchableOpacity>
          )}
        </View>

        {!activeReport ? (
          loading ? (
            <View style={{ gap: 12 }}>
              <Skeleton height={140} borderRadius={16} style={{ marginBottom: 12 }} />
              <Skeleton height={100} borderRadius={16} />
              <Skeleton height={250} borderRadius={16} />
              <Skeleton height={120} borderRadius={16} />
            </View>
          ) : (
            // Generate prompt
            <GlassCard style={styles.generateCard}>
              <View style={[styles.generateIcon, { backgroundColor: `${colors.primary}20` }]}>
                <Feather name="file-plus" size={28} color={colors.primary} />
              </View>
              <Text style={[styles.generateTitle, { color: colors.foreground }]}>Generate Report</Text>
              <Text style={[styles.generateHint, { color: colors.mutedForeground }]}>
                Create a professional mission report from your analysis data including hazard assessment, landing recommendation, and AI explanation.
              </Text>
              <TouchableOpacity
                style={[styles.generateBtn, { backgroundColor: colors.primary }]}
                onPress={handleGenerate}
                disabled={loading}
                activeOpacity={0.88}
              >
                <Feather name="cpu" size={16} color={colors.primaryForeground} />
                <Text style={[styles.generateBtnText, { color: colors.primaryForeground }]}>
                  GENERATE REPORT
                </Text>
              </TouchableOpacity>
            </GlassCard>
          )
        ) : (
          <>
            {/* Mission metadata */}
            <GlassCard style={styles.metaCard} padding={14}>
              <View style={styles.metaRow}>
                <View>
                  <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>MISSION ID</Text>
                  <Text style={[styles.metaValue, { color: colors.primary }]}>{activeReport.missionId}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>DATE / TIME</Text>
                  <Text style={[styles.metaSmall, { color: colors.foreground }]}>
                    {new Date(activeReport.timestamp).toLocaleDateString()}
                  </Text>
                  <Text style={[styles.metaSmall, { color: colors.mutedForeground }]}>
                    {new Date(activeReport.timestamp).toLocaleTimeString()}
                  </Text>
                </View>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.glassBorder }]} />
              <View style={styles.metaRow}>
                <View>
                  <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>ESTIMATED RISK</Text>
                  <Text style={[
                    styles.riskBadge,
                    {
                      color: activeReport.estimatedRisk === 'MINIMAL' ? colors.safe :
                        activeReport.estimatedRisk === 'ACCEPTABLE' ? colors.tertiary : colors.hazard,
                    },
                  ]}>
                    {activeReport.estimatedRisk}
                  </Text>
                </View>
                <View style={[styles.aiCore, { backgroundColor: `${colors.secondary}18`, borderColor: `${colors.secondary}40` }]}>
                  <Text style={[styles.aiCoreText, { color: colors.secondary }]}>LV-NEURAL-09</Text>
                </View>
              </View>
            </GlassCard>

            <ReportSection title="Mission Summary" icon="info">
              <Text style={[styles.bodyText, { color: colors.foreground }]}>{activeReport.missionSummary}</Text>
            </ReportSection>



            <ReportSection title="Detected Hazards" icon="alert-triangle">
              {activeReport.detectedHazards.map((hazard, i) => (
                <View key={i} style={styles.hazardRow}>
                  <View style={[styles.hazardDot, { backgroundColor: colors.hazard }]} />
                  <Text style={[styles.bodyText, { color: colors.foreground, flex: 1 }]}>{hazard}</Text>
                </View>
              ))}
            </ReportSection>

            <ReportSection title="Landing Recommendation" icon="target">
              <Text style={[styles.bodyText, { color: colors.foreground }]}>{activeReport.landingRecommendation}</Text>
            </ReportSection>

            <ReportSection title="AI Explanation" icon="cpu">
              <Text style={[styles.bodyText, { color: colors.mutedForeground, lineHeight: 22 }]}>{activeReport.aiExplanation}</Text>
            </ReportSection>

            {/* Regenerate button */}
            <TouchableOpacity
              style={[styles.regenBtn, { borderColor: colors.glassBorder }]}
              onPress={handleGenerate}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading
                ? <ActivityIndicator size="small" color={colors.primary} />
                : <Feather name="refresh-cw" size={14} color={colors.mutedForeground} />
              }
              <Text style={[styles.regenText, { color: colors.mutedForeground }]}>Regenerate Report</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, gap: 12 },
  emptyContainer: { flex: 1, alignItems: 'center', paddingHorizontal: 32, gap: 14 },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 20, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  emptyHint: { fontSize: 14, textAlign: 'center', lineHeight: 21 },
  emptyBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 8 },
  emptyBtnText: { fontSize: 13, fontWeight: '700' as const, letterSpacing: 1 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  pageTitle: { fontSize: 22, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  reportId: { fontSize: 13, fontWeight: '600' as const, letterSpacing: 0.5, marginTop: 2 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  shareBtnText: { fontSize: 13, fontWeight: '600' as const },
  generateCard: { alignItems: 'center', gap: 14, paddingVertical: 32, paddingHorizontal: 24 },
  generateIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  generateTitle: { fontSize: 20, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  generateHint: { fontSize: 13, textAlign: 'center', lineHeight: 21 },
  generateBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12 },
  generateBtnText: { fontSize: 13, fontWeight: '700' as const, letterSpacing: 1 },
  metaCard: {},
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  metaLabel: { fontSize: 9, fontWeight: '700' as const, letterSpacing: 1, marginBottom: 4 },
  metaValue: { fontSize: 20, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  metaSmall: { fontSize: 12, textAlign: 'right' },
  divider: { height: 1, marginVertical: 12 },
  riskBadge: { fontSize: 16, fontWeight: '700' as const, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  aiCore: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  aiCoreText: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.3 },
  section: { gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  sectionTitle: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 1 },
  bodyText: { fontSize: 13, lineHeight: 21 },
  hazardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  hazardDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  regenBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 10, borderWidth: 1 },
  regenText: { fontSize: 13 },
});
