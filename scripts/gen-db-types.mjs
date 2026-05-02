import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const { columns, fks } = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'introspect.json'), 'utf8'),
);

function pgToTs(dataType, isNullable) {
  let t = 'string';
  if (dataType === 'integer') t = 'number';
  else if (dataType === 'numeric') t = 'number';
  else if (dataType === 'boolean') t = 'boolean';
  else if (dataType === 'uuid') t = 'string';
  else if (dataType === 'ARRAY') t = 'string[]';
  else if (dataType === 'timestamp with time zone') t = 'string';
  else if (dataType === 'date') t = 'string';
  else if (dataType === 'time without time zone') t = 'string';
  const nullable = isNullable === 'YES';
  return nullable ? `${t} | null` : t;
}

function insertOptional(col) {
  return (
    col.is_nullable === 'YES' ||
    col.column_default != null ||
    (col.data_type === 'uuid' && String(col.column_default ?? '').includes('gen_random_uuid'))
  );
}

const byTable = {};
for (const c of columns) {
  if (!byTable[c.table_name]) byTable[c.table_name] = [];
  byTable[c.table_name].push(c);
}

const relByTable = {};
for (const fk of fks) {
  if (!relByTable[fk.table_name]) relByTable[fk.table_name] = [];
  relByTable[fk.table_name].push({
    foreignKeyName: `${fk.table_name}_${fk.column_name}_fkey`,
    columns: [fk.column_name],
    isOneToOne: false,
    referencedRelation: fk.foreign_table_name,
    referencedColumns: [fk.foreign_column_name],
  });
}

const tableNames = Object.keys(byTable).sort();

function buildTableDef(name) {
  const cols = byTable[name];
  const rels = relByTable[name] ?? [];

  const rowFields = cols.map(
    (c) => `          ${c.column_name}: ${pgToTs(c.data_type, c.is_nullable)}`,
  );

  const insertFields = cols.map((c) => {
    const opt = insertOptional(c);
    const t = pgToTs(c.data_type, c.is_nullable);
    const suffix = opt ? '?' : '';
    return `          ${c.column_name}${suffix}: ${t}`;
  });

  const updateFields = cols.map((c) => {
    const t = pgToTs(c.data_type, c.is_nullable);
    return `          ${c.column_name}?: ${t}`;
  });

  const relBlock =
    rels.length === 0
      ? 'Relationships: []'
      : `Relationships: [\n${rels
          .map(
            (r) => `          {
            foreignKeyName: ${JSON.stringify(r.foreignKeyName)}
            columns: ${JSON.stringify(r.columns)}
            isOneToOne: ${r.isOneToOne}
            referencedRelation: ${JSON.stringify(r.referencedRelation)}
            referencedColumns: ${JSON.stringify(r.referencedColumns)}
          }`,
          )
          .join(',\n')}\n        ]`;

  return `      ${name}: {
        Row: {
${rowFields.join(',\n')}
        }
        Insert: {
${insertFields.join(',\n')}
        }
        Update: {
${updateFields.join(',\n')}
        }
        ${relBlock}
      }`;
}

const tablesBlock = tableNames.map(buildTableDef).join(',\n');

const file = `export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '14.5'
  }
  public: {
    Tables: {
${tablesBlock}
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      calculate_leaderboard_score: {
        Args: { p_week_start?: string }
        Returns: undefined
      }
      current_profile_role: { Args: Record<PropertyKey, never>; Returns: string }
      get_daily_stats: { Args: { user_uuid: string }; Returns: Json }
      get_weekly_analytics: { Args: { user_uuid: string }; Returns: Json }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      update_streak: {
        Args: { p_log_date: string; p_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
`;

fs.writeFileSync(path.join(root, 'src', 'types', 'database.types.ts'), file, 'utf8');
console.log('Wrote src/types/database.types.ts');
