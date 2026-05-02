import { StyleSheet } from 'react-native';

type AddTaskColors = {
  background: string;
  text: string;
  textMuted: string;
  border: string;
  card: string;
  primary: string;
  danger: string;
};

type AddTaskSpacing = {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
};

type AddTaskTypography = {
  size: {
    xs: number;
    sm: number;
    md: number;
  };
};

export function createAddTaskScreenStyles(
  colors: AddTaskColors,
  spacing: AddTaskSpacing,
  typography: AddTaskTypography,
  insetBottom: number,
) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    scroll: { padding: spacing.lg, paddingBottom: spacing.xl + insetBottom },
    label: { fontSize: typography.size.sm, fontWeight: '600', color: colors.textMuted, marginBottom: spacing.xs },
    fieldGap: { marginBottom: spacing.md },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: typography.size.md,
      color: colors.text,
      backgroundColor: colors.card,
    },
    multiline: { minHeight: 88, textAlignVertical: 'top' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    chipOn: { borderColor: colors.primary, backgroundColor: `${colors.primary}22` },
    chipLabel: { fontSize: typography.size.sm, color: colors.text, fontWeight: '600' },
    select: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: spacing.md,
      backgroundColor: colors.card,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    selectText: { fontSize: typography.size.md, color: colors.text, flex: 1 },
    countPill: {
      alignSelf: 'flex-start',
      marginTop: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: `${colors.border}55`,
    },
    countText: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: '600' },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingVertical: spacing.md,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: spacing.lg,
    },
    primaryLabel: { color: '#FFFFFF', fontSize: typography.size.md, fontWeight: '700' },
    dangerBtn: {
      marginTop: spacing.sm,
      paddingVertical: spacing.md,
      borderRadius: 12,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.danger,
    },
    dangerLabel: { color: colors.danger, fontSize: typography.size.md, fontWeight: '700' },
    modalOverlay: {
      flex: 1,
      backgroundColor: '#00000088',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      paddingBottom: insetBottom + spacing.md,
      maxHeight: '70%',
    },
    sheetHeader: {
      padding: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    sheetTitle: { fontSize: typography.size.md, fontWeight: '700', color: colors.text },
    sheetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      gap: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    dot: { width: 10, height: 10, borderRadius: 5 },
    lockRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
    muted: { fontSize: typography.size.sm, color: colors.textMuted },
    sectionCard: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    sectionTitle: {
      fontSize: typography.size.md,
      color: colors.text,
      fontWeight: '700',
      marginBottom: spacing.sm,
    },
    weeklyPlanButton: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    weeklyPlanButtonTitle: { fontSize: typography.size.md, color: colors.text, fontWeight: '700' },
    weeklyDayBlock: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: spacing.md,
      backgroundColor: colors.background,
      marginBottom: spacing.sm,
    },
    helper: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 4 },
    subjectQuickChipInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    coverageTrack: {
      height: 10,
      borderRadius: 999,
      backgroundColor: `${colors.border}66`,
      overflow: 'hidden',
    },
    coverageFill: {
      height: '100%',
      backgroundColor: colors.primary,
      borderRadius: 999,
      minWidth: 4,
    },
    subjectStatusChip: {
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.sm,
      borderRadius: 999,
      borderWidth: 1,
    },
    subjectStatusChipMissing: {
      borderColor: `${colors.danger}55`,
      backgroundColor: `${colors.danger}11`,
    },
    subjectStatusChipCovered: {
      borderColor: `${colors.primary}55`,
      backgroundColor: `${colors.primary}11`,
    },
    subjectStatusLabel: {
      fontSize: typography.size.sm,
      color: colors.text,
      fontWeight: '600',
    },
    editingNotice: {
      borderWidth: 1,
      borderColor: `${colors.primary}66`,
      backgroundColor: `${colors.primary}11`,
      borderRadius: 12,
      padding: spacing.sm,
      marginBottom: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    editingCancelText: {
      color: colors.primary,
      fontSize: typography.size.sm,
      fontWeight: '700',
    },
    weekGridRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingBottom: spacing.xs,
    },
    weekGridDayColumn: {
      width: 150,
      minHeight: 180,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.background,
      padding: spacing.sm,
      gap: spacing.xs,
    },
    weekGridDayHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 2,
    },
    weekGridDayTitle: {
      fontSize: typography.size.sm,
      color: colors.text,
      fontWeight: '700',
    },
    weekGridDayCount: {
      minWidth: 20,
      textAlign: 'center',
      fontSize: typography.size.xs,
      color: colors.textMuted,
      fontWeight: '700',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      paddingHorizontal: 6,
      paddingVertical: 2,
      backgroundColor: colors.card,
    },
    weekGridEmpty: {
      fontSize: typography.size.xs,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    weekGridSlotCard: {
      borderWidth: 1,
      borderColor: colors.border,
      borderLeftWidth: 4,
      borderRadius: 10,
      backgroundColor: colors.card,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      gap: 2,
    },
    weekGridSlotCardActive: {
      borderColor: colors.primary,
      backgroundColor: `${colors.primary}11`,
    },
    weekGridSlotTime: {
      fontSize: typography.size.xs,
      color: colors.textMuted,
      fontWeight: '600',
    },
    weekGridSlotSubject: {
      fontSize: typography.size.sm,
      color: colors.text,
      fontWeight: '700',
    },
    weekGridSlotTitle: {
      fontSize: typography.size.xs,
      color: colors.textMuted,
      fontWeight: '500',
    },
  });
}
