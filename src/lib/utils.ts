import { format } from 'date-fns';

export function formatDisplayDate(date: Date | number): string {
  return format(date, 'PPP');
}
