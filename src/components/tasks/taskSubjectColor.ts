const SUBJECT_COLORS = ['#6C63FF', '#00C48C', '#FF8C00', '#FF6584', '#00B2FF'];

export function taskSubjectColor(subject: string | null | undefined): string {
  if (!subject) return SUBJECT_COLORS[0];
  const hash = [...subject].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return SUBJECT_COLORS[hash % SUBJECT_COLORS.length];
}
