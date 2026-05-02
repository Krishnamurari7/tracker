import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage, type StateStorage } from 'zustand/middleware';
import { Platform } from 'react-native';

const asyncStateStorage: StateStorage = {
  setItem: (name, value) => AsyncStorage.setItem(name, value),
  getItem: (name) => AsyncStorage.getItem(name),
  removeItem: (name) => AsyncStorage.removeItem(name),
};

type MMKVLike = {
  set: (key: string, value: string) => void;
  getString: (key: string) => string | undefined;
  remove: (key: string) => void;
};

let mmkv: MMKVLike | null = null;

if (Platform.OS !== 'web') {
  try {
    const mmkvModule = require('react-native-mmkv') as {
      createMMKV?: (config: { id: string }) => MMKVLike;
    };
    mmkv = mmkvModule.createMMKV?.({ id: 'examready-zustand' }) ?? null;
  } catch {
    mmkv = null;
  }
}

const mmkvOrAsync: StateStorage =
  mmkv != null
    ? {
        setItem: (name, value) => {
          mmkv!.set(name, value);
        },
        getItem: (name) => mmkv!.getString(name) ?? null,
        removeItem: (name) => {
          mmkv!.remove(name);
        },
      }
    : asyncStateStorage;

/** JSON persist storage: MMKV on native when available, otherwise AsyncStorage (web / fallback). */
export const mmkvPersistStorage = createJSONStorage(() => mmkvOrAsync);
