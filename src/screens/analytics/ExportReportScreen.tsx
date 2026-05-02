import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Linking from 'expo-linking';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

import { Button } from '@/components/ui/Button';
import { PremiumAnalyticsGate } from '@/components/premium/PremiumAnalyticsGate';
import {
  buildExportReportPayload,
  type ExportReportPayload,
  type ExportReportRange,
} from '@/services/premiumAnalyticsService';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

function reportHtml(payload: ExportReportPayload, userName: string): string {
  const rangeLabel = payload.range === 'week' ? 'Weekly' : 'Monthly';
  const maxH = Math.max(0.0001, ...payload.subjectLines.map((s) => s.hours));
  const chartBars = payload.subjectLines
    .map((s) => {
      const pct = Math.round((s.hours / maxH) * 100);
      return `<div style="margin-bottom:10px"><div style="font-size:13px;margin-bottom:4px">${escapeHtml(s.subject)} <span style="color:#6b7280">(${s.hours}h)</span></div><div style="height:10px;background:#e5e7eb;border-radius:5px;overflow:hidden"><div style="height:10px;background:#6c63ff;width:${pct}%;border-radius:5px"></div></div></div>`;
    })
    .join('');
  const rows = payload.subjectLines
    .map((s) => `<tr><td>${escapeHtml(s.subject)}</td><td style="text-align:right">${s.hours}h</td></tr>`)
    .join('');
  const recs = payload.recommendations.map((r) => `<li>${escapeHtml(r)}</li>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>ExamReady Report</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; padding: 24px; color: #111; }
    h1 { font-size: 22px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    td { border-bottom: 1px solid #e5e7eb; padding: 8px 0; }
    .muted { color: #6b7280; font-size: 14px; }
  </style></head><body>
  <h1>${rangeLabel} study report</h1>
  <p class="muted">${escapeHtml(userName)} · Generated ${escapeHtml(new Date(payload.generatedAt).toLocaleString())}</p>
  <p><strong>Total study:</strong> ${payload.totalStudyHours}h · <strong>Streak:</strong> ${payload.streakDays} days</p>
  <h2>Study time chart</h2>
  ${chartBars || '<p class="muted">No logs in this range.</p>'}
  <h2>Subject breakdown</h2>
  <table>${rows || '<tr><td colspan="2">No logs in this range.</td></tr>'}</table>
  <h2>Recommendations</h2>
  <ul>${recs || '<li>Keep logging sessions to unlock tailored tips.</li>'}</ul>
  </body></html>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function ExportReportScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const userId = useAuthStore((s) => s.user?.id);
  const userName = useAuthStore((s) => s.user?.name ?? 'Student');
  const userEmail = useAuthStore((s) => s.user?.email ?? '');
  const streakDays = useAuthStore((s) => s.user?.streak_count ?? 0);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const shotRef = useRef<View>(null);
  const [range, setRange] = useState<ExportReportRange>('week');
  const [payload, setPayload] = useState<ExportReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const p = await buildExportReportPayload(userId, range, streakDays);
      setPayload(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build report');
    } finally {
      setLoading(false);
    }
  }, [userId, range, streakDays]);

  useEffect(() => {
    void load();
  }, [load]);

  const rangeTabs = useMemo(
    () =>
      (
        [
          { key: 'week' as const, label: 'Weekly' },
          { key: 'month' as const, label: 'Monthly' },
        ] satisfies { key: ExportReportRange; label: string }[]
      ).map((t) => (
        <Pressable
          key={t.key}
          onPress={() => setRange(t.key)}
          style={[
            styles.tab,
            {
              backgroundColor: t.key === range ? colors.primary : colors.card,
              borderColor: t.key === range ? colors.primary : colors.border,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
            },
          ]}
        >
          <Text
            style={{
              color: t.key === range ? '#FFFFFF' : colors.text,
              fontWeight: '600',
              fontSize: typography.size.sm,
            }}
          >
            {t.label}
          </Text>
        </Pressable>
      )),
    [colors, range, spacing.md, spacing.sm, typography.size.sm],
  );

  const onPdf = async () => {
    if (!payload || !isPremium) return;
    setBusy(true);
    try {
      const html = reportHtml(payload, userName);
      const { uri } = await Print.printToFileAsync({ html });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Save or share report' });
      } else {
        Alert.alert('Report ready', uri);
      }
    } catch (e) {
      Alert.alert('Export failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setBusy(false);
    }
  };

  const onEmail = async () => {
    if (!payload || !isPremium) return;
    const subject = encodeURIComponent(
      `ExamReady ${payload.range === 'week' ? 'Weekly' : 'Monthly'} report`,
    );
    const bodyLines = [
      `Hi,`,
      '',
      `Study summary (${payload.range === 'week' ? 'last 7 days' : 'this calendar month'}):`,
      `Total: ${payload.totalStudyHours}h`,
      `Streak: ${payload.streakDays} days`,
      ``,
      `Subjects:`,
      ...payload.subjectLines.map((s) => `· ${s.subject}: ${s.hours}h`),
      ``,
      `Tips:`,
      ...payload.recommendations.map((r) => `· ${r}`),
      '',
      `— Sent from ExamReady`,
    ];
    const body = encodeURIComponent(bodyLines.join('\n'));
    const trimmed = userEmail?.trim() ?? '';
    const mailto = trimmed
      ? `mailto:${encodeURIComponent(trimmed)}?subject=${subject}&body=${body}`
      : `mailto:?subject=${subject}&body=${body}`;
    const supported = await Linking.canOpenURL(mailto);
    if (!supported) {
      Alert.alert('Email', 'No mail app available. Copy stats from the preview below.');
      return;
    }
    await Linking.openURL(mailto);
  };

  const onShareImage = async () => {
    if (!isPremium) return;
    try {
      const uri = await captureRef(shotRef, { format: 'png', quality: 0.92 });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your study report' });
      } else {
        Alert.alert('Image ready', uri);
      }
    } catch (e) {
      Alert.alert('Share failed', e instanceof Error ? e.message : 'Unknown error');
    }
  };

  if (!userId) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.text }}>Sign in to export reports.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}
    >
      <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '800' }}>Export report</Text>
      <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
        PDF summary, email draft, or shareable image — premium export.
      </Text>

      <View style={[styles.tabRow, { marginTop: spacing.md, gap: spacing.xs }]}>{rangeTabs}</View>

      {loading && !payload ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
      {error ? <Text style={{ color: colors.danger, marginTop: spacing.md }}>{error}</Text> : null}

      {payload ? (
        <PremiumAnalyticsGate
          isPremium={isPremium}
          subtitle="Upgrade to export reports — PDF, email, and social-ready image."
        >
          <View ref={shotRef} collapsable={false} style={{ marginTop: spacing.lg }}>
            <View
              style={[
                styles.previewCard,
                { borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
              ]}
            >
              <Text style={{ color: colors.text, fontWeight: '800' }}>
                {payload.range === 'week' ? 'Weekly' : 'Monthly'} snapshot
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
                Total {payload.totalStudyHours}h · Streak {payload.streakDays} days
              </Text>
              <Text style={{ color: colors.text, fontWeight: '700', marginTop: spacing.md }}>Subjects</Text>
              {payload.subjectLines.length === 0 ? (
                <Text style={{ color: colors.textMuted, marginTop: spacing.xs }}>No study logs in this range.</Text>
              ) : (
                payload.subjectLines.map((s) => (
                  <View key={s.subject} style={styles.subjectRow}>
                    <Text style={{ color: colors.text, flex: 1 }}>{s.subject}</Text>
                    <Text style={{ color: colors.textMuted, fontWeight: '600' }}>{s.hours}h</Text>
                  </View>
                ))
              )}
              <Text style={{ color: colors.text, fontWeight: '700', marginTop: spacing.md }}>Recommendations</Text>
              {payload.recommendations.slice(0, 4).map((r, i) => (
                <Text key={i} style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: 6 }}>
                  · {r}
                </Text>
              ))}
            </View>
          </View>

          <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
            <Button
              title={busy ? 'Preparing PDF…' : 'Generate PDF & share'}
              onPress={() => void onPdf()}
            />
            <Button title="Email report" onPress={() => void onEmail()} />
            <Button title="Share as image" onPress={() => void onShareImage()} />
          </View>
        </PremiumAnalyticsGate>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  tabRow: { flexDirection: 'row', flexWrap: 'wrap' },
  tab: { borderRadius: 999, borderWidth: 1 },
  previewCard: { borderRadius: 16, borderWidth: 1 },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingVertical: 4,
  },
});
