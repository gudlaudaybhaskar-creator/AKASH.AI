import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Image,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, Rect, Text as SvgText, Polyline } from 'react-native-svg';
import { useColors } from '@/hooks/useColors';
import { GlassCard, MetricRow, SectionLabel } from '@/components/GlassCard';
import { useMission } from '@/context/MissionContext';
import { Skeleton } from '@/components/Skeleton';



function ZoneTypeColor(type: string, colors: ReturnType<typeof useColors>) {
  if (type === 'safe') return colors.safe;
  if (type === 'moderate') return colors.moderate;
  return colors.hazard;
}

export default function MissionScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { analysisResult, imageUri, targetPin, setTargetPin, routes, fetchRoutes, recommendedRouteId, isAnalyzing } = useMission();
  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  
  const { width } = useWindowDimensions();
  const maxW = 720;
  const contentW = Math.min(width, maxW);
  const SCREEN_W = contentW - 32;
  const imgH = SCREEN_W * 0.65;

  const handleMapPress = (evt: any) => {
    if (evt.nativeEvent) {
      // Use offsetX/Y for Web, locationX/Y for Native
      const ex = evt.nativeEvent.offsetX ?? evt.nativeEvent.locationX;
      const ey = evt.nativeEvent.offsetY ?? evt.nativeEvent.locationY;
      if (ex !== undefined && ey !== undefined) {
        setTargetPin({ 
          x: Math.max(0, Math.min(1, ex / SCREEN_W)), 
          y: Math.max(0, Math.min(1, ey / imgH)) 
        });
      }
    }
  };

  if (!analysisResult) {
    if (isAnalyzing) {
      return (
        <View style={[styles.root, { backgroundColor: colors.background }]}>
          <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: topPad + 8 }]}>
            <View style={[styles.contentWrapper, { width: '100%', maxWidth: maxW, alignSelf: 'center' }]}>
              <View style={styles.headerRow}>
                <Skeleton width={180} height={28} />
                <Skeleton width={60} height={24} borderRadius={8} />
              </View>
              <Skeleton width="100%" height={imgH} borderRadius={16} />
              <View style={styles.scoreGrid}>
                <Skeleton style={{ flex: 1 }} height={100} borderRadius={16} />
                <Skeleton style={{ flex: 1 }} height={100} borderRadius={16} />
              </View>
              <Skeleton width="100%" height={80} borderRadius={16} />
              <Skeleton width="100%" height={200} borderRadius={16} />
            </View>
          </ScrollView>
        </View>
      );
    }
    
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
        <View style={[styles.contentWrapper, { width: '100%', maxWidth: maxW, alignSelf: 'center' }]}>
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

            {/* SVG overlay for zones and interactable map */}
            <TouchableOpacity 
              activeOpacity={1} 
              onPress={handleMapPress} 
              style={StyleSheet.absoluteFill}
            >
              <Svg
                style={StyleSheet.absoluteFill}
                width="100%"
                height="100%"
                viewBox={`0 0 ${SCREEN_W} ${imgH}`}
                pointerEvents="none"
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

              {/* Draw hazard/crater regions */}
              {analysisResult.hazardRegion && (
                <Circle 
                  cx={analysisResult.hazardRegion.x * SCREEN_W} 
                  cy={analysisResult.hazardRegion.y * imgH} 
                  r={analysisResult.hazardRegion.radius * Math.min(SCREEN_W, imgH)} 
                  fill={`${colors.hazard}15`}
                  stroke={colors.hazard}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              )}
              {analysisResult.rockRegion && (
                <Circle 
                  cx={analysisResult.rockRegion.x * SCREEN_W} 
                  cy={analysisResult.rockRegion.y * imgH} 
                  r={analysisResult.rockRegion.radius * Math.min(SCREEN_W, imgH)} 
                  fill={`${colors.tertiary}15`}
                  stroke={colors.tertiary}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              )}

              {/* Target pin has been moved outside SVG for Feather icon support */}

              {/* Draw routes */}
              {routes?.map(route => {
                const isRec = route.id === recommendedRouteId;
                const points = route.path.map(p => `${p.x * SCREEN_W},${p.y * imgH}`).join(' ');
                let strokeColor = colors.primary;
                if (route.difficulty === 'LOW') strokeColor = colors.safe;
                if (route.difficulty === 'HIGH') strokeColor = colors.hazard;

                return (
                  <Polyline
                    key={route.id}
                    points={points}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isRec ? 3 : 1.5}
                    strokeDasharray={isRec ? '' : '6 4'}
                    opacity={isRec ? 1 : 0.6}
                  />
                );
              })}
              {/* Draw start (lander) pin */}
              {routes && routes[0]?.path[0] && (
                <Circle 
                  cx={routes[0].path[0].x * SCREEN_W} 
                  cy={routes[0].path[0].y * imgH} 
                  r={6} 
                  fill={colors.safe} 
                  stroke={colors.background}
                  strokeWidth={2}
                />
              )}
            </Svg>
          </TouchableOpacity>

            {/* Feather Target Pin Overlay */}
            {targetPin && (
              <View
                style={{
                  position: 'absolute',
                  left: targetPin.x * SCREEN_W - 14,
                  top: targetPin.y * imgH - 28, // Offset tip to coordinate
                  width: 28,
                  height: 28,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                pointerEvents="none"
              >
                <Feather 
                  name="map-pin" 
                  size={28} 
                  color={colors.primary} 
                  style={{ 
                    textShadowColor: 'rgba(0,0,0,0.8)', 
                    textShadowRadius: 6,
                    textShadowOffset: { width: 0, height: 2 } 
                  }} 
                />
              </View>
            )}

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

        {targetPin && !routes && (
          <GlassCard style={{ alignItems: 'center' }}>
            <Text style={[styles.recLabel, { color: colors.foreground, marginBottom: 8 }]}>TARGET COORDINATES: {`(${(targetPin.x * 100).toFixed(1)}, ${(targetPin.y * 100).toFixed(1)})`}</Text>
            <TouchableOpacity
              style={[styles.emptyBtn, { backgroundColor: colors.primary, width: '100%' }]}
              onPress={() => fetchRoutes(targetPin.x, targetPin.y)}
              activeOpacity={0.88}
            >
              <Text style={[styles.emptyBtnText, { color: colors.primaryForeground, textAlign: 'center' }]}>
                CONFIRM TARGET & GENERATE ROUTES
              </Text>
            </TouchableOpacity>
          </GlassCard>
        )}

        {routes && (
          <>
            <SectionLabel title="Route Recommendations" style={{ marginTop: 8 }} />
            {routes.map(route => {
              const isRec = route.id === recommendedRouteId;
              let color = colors.primary;
              if (route.difficulty === 'LOW') color = colors.safe;
              if (route.difficulty === 'HIGH') color = colors.hazard;

              return (
                <GlassCard key={route.id} style={isRec ? { borderColor: color, borderWidth: 1 } : undefined}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={{ color, fontWeight: '700', fontSize: 14 }}>{route.name}</Text>
                    {isRec && <Text style={{ color, fontSize: 10, fontWeight: '700' }}>RECOMMENDED</Text>}
                  </View>
                  <Text style={{ color: colors.mutedForeground, fontSize: 12, marginBottom: 8 }}>{route.description}</Text>
                  <MetricRow label="Distance" value={`${route.distanceKm} km`} />
                  <MetricRow label="Est. Time" value={route.estimatedTime} borderBottom={false} />
                </GlassCard>
              );
            })}
          </>
        )}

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
        <GlassCard style={{ ...styles.recCard, borderColor: `${colors.safe}40` }}>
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
            style={[
              styles.actionBtn, 
              { backgroundColor: routes ? colors.primary : colors.surfaceContainerHigh }
            ]}
            onPress={() => {
              if (routes) router.push('/(tabs)/report');
            }}
            activeOpacity={0.85}
            disabled={!routes}
          >
            <Feather name="file-text" size={16} color={routes ? colors.primaryForeground : colors.mutedForeground} />
            <Text style={[styles.actionBtnText, { color: routes ? colors.primaryForeground : colors.mutedForeground }]}>
              {routes ? 'Generate Report' : 'Select Target First'}
            </Text>
          </TouchableOpacity>
        </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, gap: 12 },
  contentWrapper: { gap: 12 },
  emptyContainer: { flex: 1, alignItems: 'center', paddingHorizontal: 32, gap: 14 },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyTitle: { fontSize: 20, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  emptyHint: { fontSize: 14, textAlign: 'center', lineHeight: 21 },
  emptyBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 8, elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 5 },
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
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 12, borderWidth: 1, elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 4 },
  actionBtnText: { fontSize: 14, fontWeight: '600' as const },
});
