import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { mmkvPersistStorage } from '@/lib/zustandStorage';

export type NotificationInboxItem = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  unread: boolean;
  target?: string;
};

type NotificationInboxState = {
  items: NotificationInboxItem[];
  unreadCount: number;
  upsertItem: (item: NotificationInboxItem) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearAll: () => void;
};

const MAX_ITEMS = 50;

export const useNotificationInboxStore = create<NotificationInboxState>()(
  persist(
    immer((set) => ({
      items: [],
      unreadCount: 0,

      upsertItem: (item) => {
        set((d) => {
          const idx = d.items.findIndex((x) => x.id === item.id);
          if (idx >= 0) {
            d.items[idx] = item;
          } else {
            d.items.unshift(item);
            if (d.items.length > MAX_ITEMS) d.items = d.items.slice(0, MAX_ITEMS);
          }
          d.unreadCount = d.items.filter((x) => x.unread).length;
        });
      },

      markRead: (id) => {
        set((d) => {
          const row = d.items.find((x) => x.id === id);
          if (row) row.unread = false;
          d.unreadCount = d.items.filter((x) => x.unread).length;
        });
      },

      markAllRead: () => {
        set((d) => {
          for (const row of d.items) row.unread = false;
          d.unreadCount = 0;
        });
      },

      clearAll: () => {
        set((d) => {
          d.items = [];
          d.unreadCount = 0;
        });
      },
    })),
    {
      name: 'examready-notification-inbox',
      storage: mmkvPersistStorage,
    },
  ),
);
