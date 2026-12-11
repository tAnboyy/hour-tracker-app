import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { exportCsv } from '../src/export';
import { getDay, getStats } from '../src/repo';
import { useApp } from '../src/store';
import { colors, radius, spacing } from '../src/theme';
import { hourLabel, todayKey } from '../src/time';
import type { HourLog } from '../src/types';
import { Button, Card, Label } from '../src/ui';

export default function Dashboard() {
  const settings = useApp((s) => s.settings);
  const version = useApp((s) => s.version);
  const stats = useMemo(() => getStats(settings), [settings, version]);
  const date = todayKey();
  const tasks = useMemo(() => getTaskHours(getDay(date)), [date, version]);
  const [exporting, setExporting] = useState(false);

  const maxDay = Math.max(1, ...stats.days.map((d) => d.active));
  const maxHour = Math.max(1, ...stats.hourCounts.map((h) => h.count));
  const maxTag = Math.max(1, ...stats.tags.map((t) => t.count));

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.statRow}>
        <Card style={styles.stat}>
          <Text style={styles.statValue}>{stats.streak}🔥</Text>
          <Text style={styles.statLabel}>day streak</Text>
        </Card>
        <Card style={styles.stat}>
          <Text style={styles.statValue}>{Math.round(stats.complianceWeek * 100)}%</Text>
          <Text style={styles.statLabel}>logged (7d)</Text>
        </Card>
        <Card style={styles.stat}>
          <Text style={styles.statValue}>{Math.round(stats.backfilledRatio * 100)}%</Text>
          <Text style={styles.statLabel}>backfilled</Text>
        </Card>
      </View>

      <TaskPieChart tasks={tasks} />

      <Card>
        <Label>Hours logged — last 14 days</Label>
        <View style={styles.barChart}>
          {stats.days.map((d) => (
            <View key={d.date} style={styles.barCol}>
              <View style={styles.barTrack}>
                {d.active > 0 && (
                  <>
                    <View style={{ height: `${(d.skipped / maxDay) * 100}%`, backgroundColor: colors.muted }} />
                    <View style={{ height: `${(d.logged / maxDay) * 100}%`, backgroundColor: colors.accent }} />
                  </>
                )}
              </View>
              <Text style={styles.barLabel}>{d.date.slice(8)}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.hint}>
          <Text style={{ color: colors.accent }}>■</Text> logged  <Text style={{ color: colors.muted }}>■ skipped</Text>
        </Text>
      </Card>

      <Card>
        <Label>Top #tags — last 30 days</Label>
        {stats.tags.length === 0 && <Text style={styles.empty}>No tags yet. Write #deepwork, #email… in your logs.</Text>}
        {stats.tags.map((t) => (
          <View key={t.tag} style={styles.tagRow}>
            <Text style={styles.tagName}>#{t.tag}</Text>
            <View style={styles.tagTrack}>
              <View style={[styles.tagFill, { width: `${(t.count / maxTag) * 100}%` }]} />
            </View>
            <Text style={styles.tagCount}>{t.count}h</Text>
          </View>
        ))}
      </Card>

      <Card>
        <Label>Most logged hours — last 30 days</Label>
        {stats.hourCounts.length === 0 && <Text style={styles.empty}>Nothing logged yet.</Text>}
        <View style={styles.heatRow}>
          {stats.hourCounts.map((h) => (
            <View key={h.hour} style={styles.heatCol}>
              <View
                style={[
                  styles.heatCell,
                  { backgroundColor: colors.accent, opacity: 0.15 + 0.85 * (h.count / maxHour) },
                ]}
              />
              <Text style={styles.heatLabel}>{hourLabel(h.hour).split('–')[0]}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Button
        title={exporting ? 'Exporting…' : 'Export CSV'}
        variant="ghost"
        disabled={exporting}
        onPress={async () => {
          setExporting(true);
          try {
            await exportCsv();
          } finally {
            setExporting(false);
          }
        }}
      />
    </ScrollView>
  );
}

const taskColors = [colors.accent, colors.blue, colors.green, '#DA8BFF', '#FF8178', '#57D6C7', '#F1D367', '#AD9BFF'];

function getTaskHours(logs: HourLog[]) {
  const counts = new Map<string, { name: string; hours: number }>();
  for (const log of logs) {
    if (log.status !== 'logged') continue;

    const name = log.did.trim();
    const key = name.toLowerCase();
    const task = counts.get(key);
    if (task) {
      task.hours += 1;
    } else {
      counts.set(key, { name: name || 'No task description', hours: 1 });
    }
  }

  return Array.from(counts, ([key, task]) => ({ key, ...task }))
    .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
}

function pointOnPie(turn: number) {
  const angle = turn * 2 * Math.PI - Math.PI / 2;
  return `${100 + 96 * Math.cos(angle)} ${100 + 96 * Math.sin(angle)}`;
}

function TaskPieChart({ tasks }: { tasks: ReturnType<typeof getTaskHours> }) {
  const total = tasks.reduce((sum, task) => sum + task.hours, 0);
  let elapsed = 0;
  const slices = tasks.map((task, index) => {
    const start = elapsed / total;
    elapsed += task.hours;
    return {
      ...task,
      start,
      end: elapsed / total,
      share: task.hours / total,
      color: taskColors[index % taskColors.length],
    };
  });

  return (
    <Card>
      <Label>Today’s tasks</Label>
      {total === 0 ? (
        <Text style={styles.empty}>No hours logged today.</Text>
      ) : (
        <>
          <Text style={styles.hint}>{total}h logged today</Text>
          <View style={styles.pie} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Svg width="100%" height="100%" viewBox="0 0 200 200">
              {slices.map((slice) => slice.share === 1 ? (
                <Circle key={slice.key} cx={100} cy={100} r={96} fill={slice.color} />
              ) : (
                <Path
                  key={slice.key}
                  d={`M 100 100 L ${pointOnPie(slice.start)} A 96 96 0 ${slice.share > 0.5 ? 1 : 0} 1 ${pointOnPie(slice.end)} Z`}
                  fill={slice.color}
                  stroke={colors.card}
                  strokeWidth={2}
                />
              ))}
            </Svg>
          </View>
          {slices.map((slice) => (
            <View key={slice.key} style={styles.legendRow}>
              <View style={[styles.legendSwatch, { backgroundColor: slice.color }]} />
              <Text style={styles.legendTask}>{slice.name}</Text>
              <Text style={styles.legendValue}>
                {slice.hours}h ({Math.round(slice.share * 100)}%)
              </Text>
            </View>
          ))}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  pie: { width: '100%', maxWidth: 200, aspectRatio: 1, alignSelf: 'center', marginVertical: spacing.md },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  legendSwatch: { width: 10, height: 10, borderRadius: 5 },
  legendTask: { flex: 1, color: colors.text, fontSize: 13 },
  legendValue: { color: colors.muted, fontSize: 13, textAlign: 'right' },
  statRow: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, alignItems: 'center', paddingVertical: spacing.md },
  statValue: { color: colors.text, fontSize: 22, fontWeight: '900' },
  statLabel: { color: colors.muted, fontSize: 11, marginTop: 2 },
  barChart: { flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 4, marginTop: spacing.sm },
  barCol: { flex: 1, alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' },
  barTrack: { width: '100%', flex: 1, justifyContent: 'flex-end', borderRadius: 3, overflow: 'hidden' },
  barLabel: { color: colors.muted, fontSize: 9 },
  hint: { color: colors.muted, fontSize: 11, marginTop: spacing.sm },
  empty: { color: colors.muted, fontSize: 13, marginTop: spacing.xs },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  tagName: { color: colors.text, width: 100, fontSize: 13 },
  tagTrack: { flex: 1, height: 10, backgroundColor: colors.cardAlt, borderRadius: radius.sm },
  tagFill: { height: 10, backgroundColor: colors.blue, borderRadius: radius.sm },
  tagCount: { color: colors.muted, width: 36, fontSize: 12, textAlign: 'right' },
  heatRow: { flexDirection: 'row', gap: 3, marginTop: spacing.sm },
  heatCol: { flex: 1, alignItems: 'center', gap: 4 },
  heatCell: { width: '100%', height: 28, borderRadius: 4 },
  heatLabel: { color: colors.muted, fontSize: 8 },
});
