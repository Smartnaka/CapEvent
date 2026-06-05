import React from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors, Radius, Shadow, Spacing, Typography } from '@/src/design/tokens';
import { useMoments } from '@/src/hooks/useMoments';
import { Moment } from '@/src/types/moment';

function groupMomentsByDate(moments: Moment[]) {
  return moments.reduce<Record<string, Moment[]>>((acc, moment) => {
    const day = moment.createdAt.slice(0, 10);
    acc[day] = [...(acc[day] ?? []), moment];
    return acc;
  }, {});
}

export function DailySummaryScreen() {
  const { moments, isLoading, error } = useMoments();
  const grouped = Object.entries(groupMomentsByDate(moments));

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <Feather name="chevron-left" size={22} color={Colors.textMuted} />
          <Text style={styles.title}>Timeline & Gallery</Text>
          <Feather name="more-horizontal" size={20} color={Colors.textMuted} />
        </View>

        <View style={styles.tabRow}>
          <Text style={[styles.tab, styles.activeTab]}>Timeline</Text>
          <Text style={styles.tab}>Gallery</Text>
        </View>

        {isLoading ? <ActivityIndicator color={Colors.accent} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!isLoading && !error && moments.length === 0 ? (
          <Text style={styles.empty}>No moments captured yet. Save a photo from Capture Moment to build your gallery.</Text>
        ) : null}

        {grouped.map(([day, dayMoments], index) => (
          <View key={day} style={styles.daySection}>
            <View style={styles.dayHeader}>
              <Text style={styles.dayTitle}>{new Date(day).toLocaleDateString()}</Text>
              <Text style={styles.dayMeta}>Day {index + 1}</Text>
            </View>

            <View style={styles.grid3}>
              {dayMoments.slice(0, 3).map((moment) => (
                <View key={moment.id} style={styles.tile}>
                  {moment.mediaUri ? <Image source={{ uri: moment.mediaUri }} style={styles.tileImage} /> : null}
                  <View style={styles.tileOverlay}>
                    <Text style={styles.tileCaption} numberOfLines={2}>{moment.content}</Text>
                  </View>
                </View>
              ))}
              {dayMoments.length > 3 ? (
                <View style={[styles.tile, styles.moreTile]}>
                  <Text style={styles.moreText}>+{dayMoments.length - 3}</Text>
                </View>
              ) : null}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md, paddingBottom: 120 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  title: { ...Typography.heading, fontSize: 24 },
  tabRow: { flexDirection: 'row', gap: 32, borderBottomColor: Colors.border, borderBottomWidth: 1, marginBottom: 12 },
  tab: { ...Typography.subheadline, color: Colors.textMuted, paddingBottom: 10 },
  activeTab: { color: Colors.accent, borderBottomWidth: 3, borderBottomColor: Colors.accent },
  daySection: { marginBottom: 16 },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, marginTop: 4 },
  dayTitle: { ...Typography.subheadline, color: Colors.textMuted },
  dayMeta: { ...Typography.subheadline, color: Colors.textFaint },
  grid3: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  tile: { width: '31.8%', aspectRatio: 1, borderRadius: Radius.lg, ...Shadow.soft, backgroundColor: '#2B5CAA', overflow: 'hidden' },
  tileImage: { width: '100%', height: '100%' },
  tileOverlay: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 6, backgroundColor: 'rgba(18, 23, 45, 0.5)' },
  tileCaption: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  moreTile: { alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.accent },
  moreText: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  empty: { color: Colors.textMuted, lineHeight: 22 },
  error: { color: Colors.danger },
});
