import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@examready/task-ads/free_task_completion_count';

async function readCount(): Promise<number> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw == null) return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export async function getTaskCompletionCount(): Promise<number> {
  return readCount();
}

/** Increments persisted counter; returns new total (after increment). */
export async function incrementTaskCompletionCount(): Promise<number> {
  const current = await readCount();
  const next = current + 1;
  await AsyncStorage.setItem(KEY, String(next));
  return next;
}

export async function resetTaskCompletionCount(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
