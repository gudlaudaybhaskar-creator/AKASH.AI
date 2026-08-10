import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useMission } from '@/context/MissionContext';

const STEPS = [
  'Initializing AI systems...',
  'Detecting craters...',
  'Detecting rocks & boulders...',
  'Calculating terrain slope...',
  'Estimating roughness index...',
  'Mapping shadow regions...',
  'Finding hazard zones...',
  'Calculating safe landing area...',
  'Generating mission report...',
];

const STEP_DURATION = 600; // ms per step
const TOTAL_ANIM_MS = STEPS.length * STEP_DURATION;

export default function AnalysisScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { runAnalysis, analysisResult } = useMission();

  const [currentStep, setCurrentStep] = useState(0);
  const [error, setError] = useState(false);
  const [done, setDone] = useState(false);

  const progress = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const apiDone = useRef(false);
  const animDone = useRef(false);

  // Pulse animation
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 900, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [pulseAnim]);

  // Step ticker
  useEffect(() => {
    let idx = 0;
    const interval = setInterval(() => {
      idx += 1;
      if (idx < STEPS.length) {
        setCurrentStep(idx);
      } else {
        clearInterval(interval);
        animDone.current = true;
        if (apiDone.current) navigateAway();
      }
    }, STEP_DURATION);
    return () => clearInterval(interval);
  }, []);

  // Progress bar animation
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 100,
      duration: TOTAL_ANIM_MS,
      useNativeDriver: false,
    }).start();
  }, [progress]);

  // API call
  useEffect(() => {
    runAnalysis()
      .then(() => {
        apiDone.current = true;
        if (animDone.current) navigateAway();
      })
      .catch((err) => {
        console.error("Analysis API failed:", err);
        setError(true);
        // Do not hang! Even on error, we proceed so the UI doesn't get permanently stuck
        apiDone.current = true;
        if (animDone.current) navigateAway();
      });
  }, []);

  function navigateAway() {
    setDone(true);
    setTimeout(() => {
      router.replace('/(tabs)/mission');
    }, 600);
  }

  const progressWidth = progress.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const topPad = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: topPad }]}>
      {/* Corner brackets */}
      <View style={[styles.corner, styles.cornerTL, { borderColor: colors.primary }]} />
      <View style={[styles.corner, styles.cornerTR, { borderColor: colors.primary }]} />
      <View style={[styles.corner, styles.cornerBL, { borderColor: colors.primary }]} />
      <View style={[styles.corner, styles.cornerBR, { borderColor: colors.primary }]} />

      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.missionLabel, { color: colors.mutedForeground }]}>MISSION: LUNA-01</Text>
        <View style={[styles.liveChip, { backgroundColor: `${colors.primary}22`, borderColor: `${colors.primary}44` }]}>
          <View style={[styles.liveDot, { backgroundColor: colors.primary }]} />
          <Text style={[styles.liveText, { color: colors.primary }]}>ANALYSING</Text>
        </View>
      </View>

      {/* Central scan visual */}
      <View style={styles.center}>
        <Animated.View style={[styles.scanRing, { borderColor: `${colors.primary}55`, transform: [{ scale: pulseAnim }] }]}>
          <View style={[styles.scanRingInner, { borderColor: `${colors.primary}88` }]}>
            <View style={[styles.scanRingCore, { borderColor: colors.primary }]}>
              <Feather
                name={done ? 'check-circle' : error ? 'alert-circle' : 'crosshair'}
                size={36}
                color={done ? colors.safe : error ? colors.hazard : colors.primary}
              />
            </View>
          </View>
        </Animated.View>

        <Text style={[styles.title, { color: colors.foreground }]}>
          {error ? 'Analysis Failed' : done ? 'Analysis Complete' : 'AI Analysis'}
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {error
            ? 'Unable to process image. Please retry.'
            : done
            ? 'Navigating to results...'
            : 'LunaVision neural network processing'}
        </Text>
      </View>

      {/* Steps */}
      <View style={[styles.stepsCard, { backgroundColor: colors.glassBackground, borderColor: colors.glassBorder }]}>
        <Text style={[styles.stepsLabel, { color: colors.mutedForeground }]}>PROCESSING PIPELINE</Text>
        {STEPS.map((step, i) => {
          const isActive = i === currentStep;
          const isComplete = i < currentStep || done;
          return (
            <View key={step} style={styles.stepRow}>
              <View style={[
                styles.stepDot,
                {
                  backgroundColor: isComplete
                    ? colors.safe
                    : isActive
                    ? colors.primary
                    : colors.surfaceContainerHigh,
                },
              ]} />
              <Text style={[
                styles.stepText,
                {
                  color: isComplete
                    ? colors.safe
                    : isActive
                    ? colors.foreground
                    : colors.mutedForeground,
                  fontWeight: isActive ? '600' : '400',
                },
              ]}>
                {step}
              </Text>
              {isComplete && (
                <Feather name="check" size={12} color={colors.safe} />
              )}
            </View>
          );
        })}
      </View>

      {/* Progress bar */}
      <View style={styles.progressSection}>
        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceContainerHigh }]}>
          <Animated.View
            style={[styles.progressFill, { width: progressWidth, backgroundColor: colors.primary }]}
          />
        </View>
        <Text style={[styles.progressLabel, { color: colors.mutedForeground }]}>
          LUNA_SVC_STABLE_1.0.0
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 24,
    paddingBottom: 32,
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderWidth: 2,
  },
  cornerTL: { top: 60, left: 24, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 4 },
  cornerTR: { top: 60, right: 24, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 4 },
  cornerBL: { bottom: 32, left: 24, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 4 },
  cornerBR: { bottom: 32, right: 24, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 4 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 32,
    marginTop: 8,
  },
  missionLabel: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 1.2,
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
    borderWidth: 1,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 0.8 },
  center: { alignItems: 'center', marginBottom: 32 },
  scanRing: {
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  scanRingInner: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanRingCore: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700' as const,
    fontFamily: 'Inter_700Bold',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    letterSpacing: 0.2,
  },
  stepsCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 24,
    flex: 1,
  },
  stepsLabel: {
    fontSize: 10,
    fontWeight: '700' as const,
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  stepDot: { width: 6, height: 6, borderRadius: 3 },
  stepText: { flex: 1, fontSize: 13, letterSpacing: 0.1 },
  progressSection: { gap: 8 },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressLabel: {
    fontSize: 10,
    fontWeight: '600' as const,
    letterSpacing: 0.5,
    textAlign: 'right',
  },
});
