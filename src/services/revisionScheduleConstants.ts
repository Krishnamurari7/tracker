/** Ebbinghaus-style revision labels (Rev N). */
export const REVISION_TYPE_LABELS: Record<number, string> = {
  1: 'Quick Review',
  2: 'Key Concepts',
  3: 'Problem Solving',
  4: 'Full Revision',
  5: 'Final Review',
};

export const REVISION_DAY_OFFSETS: Record<number, number> = {
  1: 1,
  2: 3,
  3: 7,
  4: 15,
  5: 30,
};

export function getRevisionTypeLabel(revisionNumber: number): string {
  return REVISION_TYPE_LABELS[revisionNumber] ?? `Revision ${revisionNumber}`;
}
