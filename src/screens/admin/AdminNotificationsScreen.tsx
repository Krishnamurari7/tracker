import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import Toast from 'react-native-toast-message';

import type { AdminNotificationSegment } from '@/lib/adminConstants';
import { NOTIFICATION_SEGMENT_LABELS } from '@/lib/adminConstants';
import {
  adminCreateBroadcast,
  adminInvokeDispatchNotification,
  adminListBroadcasts,
} from '@/services/adminService';
import { supabase } from '@/lib/supabase';
import { AdminAccessDeniedFallback, useAdminAccessGuard } from '@/screens/admin/useAdminAccessGuard';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { AdminNotificationBroadcast } from '@/types/database.types';

const SEGMENTS: AdminNotificationSegment[] = ['all_users', 'premium', 'free', 'pro_only'];

export function AdminNotificationsScreen() {
  const isStaff = useAdminAccessGuard();
  const { colors, spacing } = useAppTheme();
  const fieldStyle = {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 10,
    color: colors.text,
    backgroundColor: colors.background,
    marginBottom: 12,
  } as const;
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [segment, setSegment] = useState<AdminNotificationSegment>('all_users');
  const [schedule, setSchedule] = useState(false);
  const [scheduleAt, setScheduleAt] = useState(() => new Date(Date.now() + 3_600_000));
  const [showPicker, setShowPicker] = useState(false);
  const [history, setHistory] = useState<AdminNotificationBroadcast[]>([]);
  const [segModal, setSegModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const rows = await adminListBroadcasts();
      setHistory(rows);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'History failed' });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadHistory();
    }, [loadHistory]),
  );

  const submit = async () => {
    if (!title.trim() || !body.trim()) {
      Toast.show({ type: 'error', text1: 'Title and body required' });
      return;
    }
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id ?? null;
      const isFutureSchedule = schedule && scheduleAt.getTime() > Date.now();

      const row = await adminCreateBroadcast({
        title: title.trim(),
        body: body.trim(),
        target_segment: segment,
        scheduled_for: schedule ? scheduleAt.toISOString() : null,
        status: isFutureSchedule ? 'scheduled' : 'pending',
        created_by: uid,
      });

      if (isFutureSchedule) {
        Toast.show({ type: 'success', text1: 'Scheduled' });
      } else {
        const inv = await adminInvokeDispatchNotification({ broadcast_id: row.id, force: true });
        if (inv.error) {
          Toast.show({ type: 'error', text1: inv.error });
        } else {
          Toast.show({ type: 'success', text1: 'Sent' });
        }
      }

      setTitle('');
      setBody('');
      void loadHistory();
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Failed' });
    } finally {
      setBusy(false);
    }
  };

  const processDue = async () => {
    setBusy(true);
    try {
      const inv = await adminInvokeDispatchNotification({ process_due: true });
      if (inv.error) Toast.show({ type: 'error', text1: inv.error });
      else Toast.show({ type: 'success', text1: 'Processed due broadcasts' });
      void loadHistory();
    } finally {
      setBusy(false);
    }
  };

  const sendOne = async (id: string) => {
    setBusy(true);
    try {
      const inv = await adminInvokeDispatchNotification({ broadcast_id: id, force: true });
      if (inv.error) Toast.show({ type: 'error', text1: inv.error });
      else Toast.show({ type: 'success', text1: 'Sent' });
      void loadHistory();
    } finally {
      setBusy(false);
    }
  };

  if (!isStaff) {
    return <AdminAccessDeniedFallback />;
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.md }}>
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 18, marginBottom: spacing.md }}>
        Broadcast push
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>Title</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Title"
        placeholderTextColor={colors.textMuted}
        style={fieldStyle}
      />
      <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>Body</Text>
      <TextInput
        value={body}
        onChangeText={setBody}
        multiline
        placeholder="Message"
        placeholderTextColor={colors.textMuted}
        style={[fieldStyle, { minHeight: 100 }]}
      />

      <Pressable
        onPress={() => setSegModal(true)}
        style={[fieldStyle, { marginBottom: 12 }]}
      >
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>Audience</Text>
        <Text style={{ color: colors.text, fontWeight: '600' }}>{NOTIFICATION_SEGMENT_LABELS[segment]}</Text>
      </Pressable>

      <Pressable
        onPress={() => setSchedule((s) => !s)}
        style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}
      >
        <Text style={{ color: colors.text, flex: 1 }}>Schedule for later</Text>
        <Text style={{ color: colors.primary, fontWeight: '700' }}>{schedule ? 'On' : 'Off'}</Text>
      </Pressable>

      {schedule ? (
        <>
          <Pressable onPress={() => setShowPicker(true)} style={[fieldStyle, { marginBottom: 8 }]}>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>Send at</Text>
            <Text style={{ color: colors.text }}>{scheduleAt.toLocaleString()}</Text>
          </Pressable>
          {showPicker ? (
            <DateTimePicker
              value={scheduleAt}
              mode="datetime"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(e, date) => {
                if (Platform.OS === 'android') setShowPicker(false);
                if (e.type === 'dismissed' || !date) return;
                setScheduleAt(date);
              }}
            />
          ) : null}
          {Platform.OS === 'ios' && showPicker ? (
            <Pressable onPress={() => setShowPicker(false)}>
              <Text style={{ color: colors.primary, fontWeight: '700', marginBottom: 12 }}>Done</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      <Pressable
        onPress={() => void submit()}
        disabled={busy}
        style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 }]}
      >
        <Text style={{ color: '#fff', fontWeight: '800', textAlign: 'center' }}>
          {schedule && scheduleAt.getTime() > Date.now() ? 'Schedule' : 'Send now'}
        </Text>
      </Pressable>

      <Pressable
        onPress={() => void processDue()}
        disabled={busy}
        style={[styles.primaryBtn, { borderWidth: 1, borderColor: colors.border, marginTop: 8 }]}
      >
        <Text style={{ color: colors.text, fontWeight: '700', textAlign: 'center' }}>Process due scheduled</Text>
      </Pressable>

      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 24, marginBottom: 8 }}>History</Text>
      {history.map((item) => (
        <View
          key={item.id}
          style={[styles.histRow, { borderColor: colors.border, backgroundColor: colors.card }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '600' }}>{item.title}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 11 }} numberOfLines={2}>
              {item.body}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
              {item.status} · {item.target_segment} · rcpt:{item.recipient_count ?? '—'}{' '}
              {item.sent_at ? new Date(item.sent_at).toLocaleString() : ''}
            </Text>
            {item.error_message ? (
              <Text style={{ color: colors.danger, fontSize: 11, marginTop: 4 }}>{item.error_message}</Text>
            ) : null}
          </View>
          {item.status === 'scheduled' || item.status === 'pending' || item.status === 'failed' ? (
            <Pressable onPress={() => void sendOne(item.id)} disabled={busy}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Send</Text>
            </Pressable>
          ) : null}
        </View>
      ))}

      <Modal visible={segModal} transparent animationType="fade">
        <Pressable style={styles.overlay} onPress={() => setSegModal(false)}>
          <View style={[styles.pickerCard, { backgroundColor: colors.card }]}>
            {SEGMENTS.map((s) => (
              <Pressable
                key={s}
                onPress={() => {
                  setSegment(s);
                  setSegModal(false);
                }}
                style={{ padding: 14 }}
              >
                <Text style={{ color: colors.text }}>{NOTIFICATION_SEGMENT_LABELS[s]}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  primaryBtn: {
    padding: 14,
    borderRadius: 10,
    marginTop: 8,
  },
  histRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  pickerCard: {
    maxHeight: 320,
    borderRadius: 12,
    overflow: 'hidden',
  },
});
