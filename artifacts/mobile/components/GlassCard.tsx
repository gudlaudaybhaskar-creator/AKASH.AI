import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { useColors } from '@/hooks/useColors';

// --- GlassCard ---
interface GlassCardProps {
  style?: ViewStyle;
  children: React.ReactNode;
  padding?: number;
}

export function GlassCard({ style, children, padding = 16 }: GlassCardProps) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.glassBackground,
          borderColor: colors.glassBorder,
          padding,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// --- StatusBadge ---
interface StatusBadgeProps {
  label: string;
  status: 'online' | 'offline' | 'warning';
}

export function StatusBadge({ label, status }: StatusBadgeProps) {
  const colors = useColors();
  const dotColor =
    status === 'online' ? colors.safe :
    status === 'warning' ? colors.tertiary :
    colors.hazard;
  return (
    <View style={[styles.badge, { borderColor: `${dotColor}40`, backgroundColor: `${dotColor}18` }]}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={[styles.badgeText, { color: dotColor }]}>{label}</Text>
    </View>
  );
}

// --- MetricRow ---
interface MetricRowProps {
  label: string;
  value: string;
  borderBottom?: boolean;
}

export function MetricRow({ label, value, borderBottom = true }: MetricRowProps) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.metricRow,
        borderBottom && { borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
      ]}
    >
      <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>{label.toUpperCase()}</Text>
      <Text style={[styles.metricValue, { color: colors.primary }]}>{value}</Text>
    </View>
  );
}

// --- SectionLabel ---
interface SectionLabelProps {
  title: string;
  style?: TextStyle;
}

export function SectionLabel({ title, style }: SectionLabelProps) {
  const colors = useColors();
  return (
    <Text style={[styles.sectionLabel, { color: colors.mutedForeground }, style]}>
      {title.toUpperCase()}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700' as const,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600' as const,
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.3,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700' as const,
    letterSpacing: 1.2,
    marginBottom: 12,
  },
});
