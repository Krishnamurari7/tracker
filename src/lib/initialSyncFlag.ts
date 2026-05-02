import AsyncStorage from '@react-native-async-storage/async-storage';

function key(userId: string): string {
  return `examready-initial-pull-v1-${userId}`;
}

export async function needsInitialCloudPull(userId: string): Promise<boolean> {
  const v = await AsyncStorage.getItem(key(userId));
  return v !== 'done';
}

export async function markInitialCloudPullDone(userId: string): Promise<void> {
  await AsyncStorage.setItem(key(userId), 'done');
}
