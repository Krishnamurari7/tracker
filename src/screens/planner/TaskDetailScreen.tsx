import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { format, parseISO } from 'date-fns';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Toast from 'react-native-toast-message';

import { supabase } from '@/lib/supabase';
import { navigateToStudyLog } from '@/navigation/navigationRef';
import type { PlannerStackParamList } from '@/navigation/types';
import { useTaskStore } from '@/stores/taskStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Task } from '@/types/database.types';

function formatDateKey(dateKey: string): string {
  return format(parseISO(`${dateKey}T12:00:00`), 'EEE, d MMM yyyy');
}

function formatTime(startMinutes: number | null | undefined): string {
  if (startMinutes == null) return 'Not set';
  const h = Math.floor(startMinutes / 60);
  const m = startMinutes % 60;
  const d = new Date(2000, 0, 1, h, m, 0, 0);
  return format(d, 'h:mm a');
}

function formatDuration(minutes: number | null | undefined): string {
  if (!minutes) return 'Not set';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function TaskDetailScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const navigation = useNavigation<NativeStackNavigationProp<PlannerStackParamList>>();
  const route = useRoute<RouteProp<PlannerStackParamList, 'TaskDetail'>>();
  const taskId = route.params.taskId;

  const weekTasks = useTaskStore((s) => s.weekTasks);
  const toggleComplete = useTaskStore((s) => s.toggleComplete);
  const deleteTask = useTaskStore((s) => s.deleteTask);
  const fetchTasksInRange = useTaskStore((s) => s.fetchTasksInRange);

  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  const localTask = useMemo(() => {
    for (const tasks of weekTasks.values()) {
      const found = tasks.find((t) => t.id === taskId);
      if (found) return found;
    }
    return null;
  }, [taskId, weekTasks]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (localTask) {
        setTask(localTask);
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data, error } = await supabase.from('tasks').select('*').eq('id', taskId).maybeSingle();
      if (!active) return;
      if (error || !data) {
        setTask(null);
      } else {
        setTask(data);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [localTask, taskId]);

  const onToggle = async () => {
    if (!task || working) return;
    const wasCompleted = task.completed;
    setWorking(true);
    const result = await toggleComplete(task.id, !task.completed);
    setWorking(false);
    if (!result.success) {
      Toast.show({ type: 'error', text1: result.error });
      return;
    }
    setTask((prev) =>
      prev
        ? {
            ...prev,
            completed: !prev.completed,
            completed_at: !prev.completed ? new Date().toISOString() : null,
          }
        : prev,
    );
    if (!wasCompleted) {
      Toast.show({
        type: 'success',
        text1: 'Task done',
        text2: 'Tap to log extra study time',
        visibilityTime: 4500,
        onPress: () => {
          navigateToStudyLog({
            initialDate: task.date,
            subject: task.subject?.trim() ? task.subject : undefined,
            chapter: task.chapter,
            topic: task.topic,
          });
        },
      });
    }
  };

  const onDelete = () => {
    if (!task || working) return;
    Alert.alert('Delete task', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setWorking(true);
          const result = await deleteTask(task.id);
          setWorking(false);
          if (!result.success) {
            Toast.show({ type: 'error', text1: result.error });
            return;
          }
          Toast.show({ type: 'success', text1: 'Task deleted' });
          navigation.goBack();
        },
      },
    ]);
  };

  const onEdit = () => {
    if (!task) return;
    navigation.navigate('AddTask', { task });
  };

  const onBackToPlanner = async () => {
    if (!task) {
      navigation.navigate('Planner');
      return;
    }
    const d = parseISO(`${task.date}T12:00:00`);
    const from = format(d, 'yyyy-MM-dd');
    await fetchTasksInRange(from, from);
    navigation.navigate('Planner', { focusDate: task.date, view: 'daily' });
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!task) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, padding: spacing.lg }]}>
        <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '700' }}>Task not found.</Text>
        <Pressable
          onPress={() => navigation.navigate('Planner')}
          style={[styles.btn, { backgroundColor: colors.primary, marginTop: spacing.md }]}
        >
          <Text style={styles.btnText}>Back to planner</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl * 2 }}
    >
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={{ color: colors.text, fontSize: typography.size.xl, fontWeight: '800' }}>{task.title}</Text>
        <Text style={{ color: colors.textMuted, marginTop: spacing.xs }}>
          {task.completed ? 'Completed' : 'Pending'} • {task.priority ?? 'medium'} priority
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, marginTop: spacing.md }]}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Date</Text>
        <Text style={[styles.value, { color: colors.text }]}>{formatDateKey(task.date)}</Text>

        <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>Start time</Text>
        <Text style={[styles.value, { color: colors.text }]}>{formatTime(task.start_minutes)}</Text>

        <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>Duration</Text>
        <Text style={[styles.value, { color: colors.text }]}>{formatDuration(task.duration_minutes)}</Text>

        <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>Subject / Chapter / Topic</Text>
        <Text style={[styles.value, { color: colors.text }]}>
          {task.subject ?? '—'}
          {task.chapter ? ` • ${task.chapter}` : ''}
          {task.topic ? ` • ${task.topic}` : ''}
        </Text>

        {task.notes ? (
          <>
            <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>Notes</Text>
            <Text style={[styles.value, { color: colors.text }]}>{task.notes}</Text>
          </>
        ) : null}
      </View>

      <Pressable
        disabled={working}
        onPress={onToggle}
        style={[
          styles.btn,
          {
            backgroundColor: task.completed ? colors.warning : colors.success,
            marginTop: spacing.lg,
            opacity: working ? 0.65 : 1,
          },
        ]}
      >
        <Text style={styles.btnText}>{task.completed ? 'Mark incomplete' : 'Mark complete'}</Text>
      </Pressable>

      <Pressable
        disabled={working}
        onPress={onEdit}
        style={[styles.btn, { backgroundColor: colors.primary, marginTop: spacing.sm, opacity: working ? 0.65 : 1 }]}
      >
        <Text style={styles.btnText}>Edit task</Text>
      </Pressable>

      <Pressable
        disabled={working}
        onPress={onDelete}
        style={[
          styles.btn,
          { backgroundColor: colors.danger, marginTop: spacing.sm, opacity: working ? 0.65 : 1 },
        ]}
      >
        <Text style={styles.btnText}>Delete task</Text>
      </Pressable>

      <Pressable
        disabled={working}
        onPress={() => void onBackToPlanner()}
        style={[
          styles.btn,
          {
            backgroundColor: 'transparent',
            borderWidth: 1,
            borderColor: colors.border,
            marginTop: spacing.md,
          },
        ]}
      >
        <Text style={[styles.btnText, { color: colors.text }]}>Back to planner day</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: 14, padding: 14 },
  label: { fontSize: 12, fontWeight: '600' },
  value: { fontSize: 15, fontWeight: '600' },
  btn: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  btnText: { color: '#FFFFFF', fontWeight: '800' },
});
