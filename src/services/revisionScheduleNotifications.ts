import {
  cancelRevisionReminderById,
  scheduleRevisionReminder,
} from '@/services/notificationSchedulingService';

type RowSlice = {
  id: string;
  scheduled_date: string;
  chapter_name: string;
  subject: string;
  revision_number: number;
};

export async function cancelRevisionReminder(revisionId: string): Promise<void> {
  await cancelRevisionReminderById(revisionId);
}

export async function cancelRevisionRemindersForIds(revisionIds: string[]): Promise<void> {
  await Promise.all(revisionIds.map((id) => cancelRevisionReminderById(id)));
}

export async function scheduleRevisionRemindersForRows(rows: RowSlice[]): Promise<void> {
  for (const row of rows) {
    await scheduleRevisionReminder({
      id: row.id,
      scheduled_date: row.scheduled_date,
      chapter_name: row.chapter_name,
      subject: row.subject,
      revision_number: row.revision_number,
    });
  }
}
