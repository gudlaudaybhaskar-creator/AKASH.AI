import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Image,
  Platform,
  Dimensions,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, Rect, Text as SvgText } from 'react-native-svg';
import { useColors } from '@/hooks/useColors';
import { GlassCard, MetricRow, SectionLabel } from '@/components/GlassCard';
import { useMission } from '@/context/MissionContext';

const SCREEN_W = Dimensions.get('window').width - 32;

function ZoneTypeColor(type: string, colors: ReturnType<typeof useColors>) {
  if (type === 'safe') return colors.safe;
  if (type === 'moderate') return colors.moderate;
  return colors.hazard;
}

export default function MissionScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { analysisResult, imageUri } = useMission();
  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  const imgH = (SCREEN_W - 32) * 0.65;

  if (!analysisResult) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <View style={[styles.emptyContainer, { paddingTop: topPad + 60 }]}>
          <View style={[styles.emptyIcon, { backgroundColor: `${colors.primary}15` }]}>
            <Feather name="crosshair" size={40} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No Mission Data</Text>
          <Text style={[styles.emptyHint, { color: colors.mutedForeground }]}>
            Upload a lunar image and run the AI analysis to see results here.
          </Text>
          <TouchableOpacity
            style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/(tabs)/upload')}
            activeOpacity={0.88}
          >
            <Text style={[styles.emptyBtnText, { color: colors.primaryForeground }]}>
              UPLOAD IMAGE
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const hazardColor =
    analysisResult.hazardLevel === 'LOW' ? colors.safe :
    analysisResult.hazardLevel === 'MODERATE' ? colors.moderate :
    colors.hazard;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: topPad + 8, paddingBottom: Platform.OS === 'web' ? 34 : insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <Text style={[styles.pageTitle, { color: colors.foreground }]}>Mission Results</Text>
          <View style={[styles.hazardChip, { backgroundColor: `${hazardColor}20`, borderColor: `${hazardColor}50` }]}>
            <Text style={[styles.hazardLabel, { color: hazardColor }]}>{analysisResult.hazardLevel}</Text>
          </View>
        </View>

        {/* Image with zone overlays */}
        <GlassCard style={styles.mapCard} padding={0}>
          <View style={{ position: 'relative', height: imgH }}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={styles.mapImage} resizeMode="cover" />
            ) : (
              <View style={[styles.mapPlaceholder, { backgroundColor: colors.surfaceContainer }]}>
                <Feather name="image" size={32} color={colors.mutedForeground} />
              </View>
            )}

            {/* SVG overlay for zones */}
            <Svg
              style={StyleSheet.absoluteFill}
              width="100%"
              height="100%"
              viewBox={`0 0 ${SCREEN_W} ${imgH}`}
            >
              {analysisResult.zones.map(zone => {
                const cx = zone.x * SCREEN_W;
                const cy = zone.y * imgH;
                const r = zone.radius * Math.min(SCREEN_W, imgH);
                const zoneColor = ZoneTypeColor(zone.type, colors);
                return (
                  <React.Fragment key={zone.id}>
                    <Circle
                      cx={cx} cy={cy} r={r}
                      fill={`${zoneColor}25`}
                      stroke={zoneColor}
                      strokeWidth={1.5}
                      strokeDasharray={zone.type === 'hazard' ? '4 2' : undefined}
                    />
                    <SvgText
                      x={cx} y={cy - r - 4}
                      fill={zoneColor}
                      fontSize="9"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      {zone.name.toUpperCase()}
                    </SvgText>
                  </React.Fragment>
                );
              })}
            </Svg>

            {/* HUD coordinates */}
            <View style={styles.hudOverlay}>
              <View style={[styles.hudItem, { backgroundColor: 'rgba(0,0,0,0.65)' }]}>
                <Text style={[styles.hudText, { color: colors.primary }]}>LAT: 89.21°S</Text>
              </View>
              <View style={[styles.hudItem, { backgroundColor: 'rgba(0,0,0,0.65)' }]}>
                <Text style={[styles.hudText, { color: colors.primary }]}>LON: 167.44°E</Text>
              </View>
            </View>

            {/* Corner brackets */}
            {['TL','TR','BL','BR'].map(pos => (
              <View
                key={pos}
                style={[
                  styles.corner,
                  pos === 'TL' && styles.cTL,
                  pos === 'TR' && styles.cTR,
                  pos === 'BL' && styles.cBL,
                  pos === 'BR' && styles.cBR,
                  { borderColor: colors.primary },
                ]}
              />
            ))}
          </View>

          {/* Zone legend */}
          <View style={[styles.legend, { borderTopColor: colors.glassBorder }]}>
            {[
              { label: 'Safe Zone', color: colors.safe },
              { label: 'Moderate', color: colors.moderate },
              { label: 'Hazard', color: colors.hazard },
            ].map(({ label, color }) => (
              <View key={label} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: color }]} />
                <Text style={[styles.legendText, { color: colors.mutedForeground }]}>{label}</Text>
              </View>
            ))}
          </View>
        </GlassCard>

        {/* Key scores */}
        <View style={styles.scoreGrid}>
          <GlassCard style={styles.scoreCard}>
            <Text style={[styles.scoreLabel, { color: colors.mutedForeground }]}>SAFETY SCORE</Text>
            <Text style={[styles.scoreValue, { color: colors.primary }]}>
              {analysisResult.safetyScore.toFixed(1)}
              <Text style={[styles.scoreUnit, { color: colors.mutedForeground }]}>%</Text>
            </Text>
            <View style={[styles.scoreBar, { backgroundColor: colors.surfaceContainerHigh }]}>
              <View style={[styles.scoreBarFill, { width: `${analysisResult.safetyScore}%`, backgroundColor: colors.primary }]} />
            </View>
          </GlassCard>
          <GlassCard style={styles.scoreCard}>
            <Text style={[styles.scoreLabel, { color: colors.mutedForeground }]}>CONFIDENCE</Text>
            <Text style={[styles.scoreValue, { color: colors.tertiary }]}>
              {analysisResult.landingConfidence.toFixed(1)}
              <Text style={[styles.scoreUnit, { color: colors.mutedForeground }]}>%</Text>
            </Text>
            <View style={[styles.scoreBar, { backgroundColor: colors.surfaceContainerHigh }]}>
              <View style={[styles.scoreBarFill, { width: `${analysisResult.landingConfidence}%`, backgroundColor: colors.tertiary }]} />
            </View>
          </GlassCard>
        </View>

        {/* Recommended zone */}
        <GlassCard style={[styles.recCard, { borderColor: `${colors.safe}40` }]}>
          <View style={styles.recRow}>
            <Feather name="target" size={16} color={colors.safe} />
            <Text style={[styles.recLabel, { color: colors.mutedForeground }]}>RECOMMENDED LANDING ZONE</Text>
          </View>
          <Text style={[styles.recValue, { color: colors.foreground }]}>{analysisResult.recommendedZone}</Text>
        </GlassCard>

        {/* Detailed metrics */}
        <SectionLabel title="Terrain Metrics" style={{ marginTop: 8 }} />
        <GlassCard>
          <MetricRow label="Crater Count" value={`${analysisResult.craterCount}`} />
          <MetricRow label="Rock Density" value={`${(analysisResult.rockDensity * 100).toFixed(1)}%`} />
          <MetricRow label="Average Slope" value={`${analysisResult.averageSlope.toFixed(1)}°`} />
          <MetricRow label="Terrain Roughness" value={analysisResult.terrainRoughness.toFixed(3)} />
          <MetricRow label="Dust Level" value={`${(analysisResult.dustLevel * 100).toFixed(1)}%`} borderBottom={false} />
        </GlassCard>

        {/* Actions */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.surfaceContainer, borderColor: colors.glassBorder }]}
            onPress={() => router.push('/(tabs)/assistant')}
            activeOpacity={0.85}
          >
            <Feather name="message-circle" size={16} color={colors.primary} />
            <Text style={[styles.actionBtnText, { color: colors.foreground }]}>Ask Nova AI</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/(tabs)/report')}
            activeOpacity={0.85}
          >
            <Feather name="file-text" size={16} color={colors.primaryForeground} />
            <Text style={[styles.actionBtnText, { color: colors.primaryForeground }]}>View Report</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, gap: 12 },
  emptyContainer: { flex: 1, alignItems: 'center', paddingHorizontal: 32, gap: 14 },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyTitle: { fontSize: 20, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  emptyHint: { fontSize: 14, textAlign: 'center', lineHeight: 21 },
  emptyBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 8 },
  emptyBtnText: { fontSize: 13, fontWeight: '700' as const, letterSpacing: 1 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  pageTitle: { fontSize: 22, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  hazardChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  hazardLabel: { fontSize: 11, fontWeight: '700' as const, letterSpacing: 0.8 },
  mapCard: { overflow: 'hidden' },
  mapImage: { width: '100%', height: '100%' },
  mapPlaceholder: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  hudOverlay: { position: 'absolute', top: 10, left: 10, gap: 4 },
  hudItem: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  hudText: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.3 },
  corner: { position: 'absolute', width: 18, height: 18, borderWidth: 2 },
  cTL: { top: 8, left: 8, borderRightWidth: 0, borderBottomWidth: 0 },
  cTR: { top: 8, right: 8, borderLeftWidth: 0, borderBottomWidth: 0 },
  cBL: { bottom: 44, left: 8, borderRightWidth: 0, borderTopWidth: 0 },
  cBR: { bottom: 44, right: 8, borderLeftWidth: 0, borderTopWidth: 0 },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 20, paddingVertical: 10, borderTopWidth: 1 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11 },
  scoreGrid: { flexDirection: 'row', gap: 12 },
  scoreCard: { flex: 1, gap: 4 },
  scoreLabel: { fontSize: 9, fontWeight: '700' as const, letterSpacing: 1 },
  scoreValue: { fontSize: 28, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  scoreUnit: { fontSize: 16, fontWeight: '400' as const },
  scoreBar: { height: 3, borderRadius: 2, overflow: 'hidden', marginTop: 4 },
  scoreBarFill: { height: '100%', borderRadius: 2 },
  recCard: { borderWidth: 1 },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  recLabel: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 0.8 },
  recValue: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20 },
  actionRow: { flexDirection: 'row', gap: 12 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  actionBtnText: { fontSize: 14, fontWeight: '600' as const },
});
