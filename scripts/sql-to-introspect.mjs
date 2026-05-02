/**
 * Parses CREATE TABLE blocks from ExamReady migration SQL into the shape
 * expected by gen-db-types.mjs (columns + fks), without needing DB access.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const TYPE_RE =
  /^(\w+)\s+(TEXT\[\]|UUID|INTEGER|BOOLEAN|TEXT|DATE|TIME|TIMESTAMPTZ|NUMERIC(?:\(\d+,\d+\))?)/i;

function extractTableBodies(sql) {
  const tables = [];
  const re = /CREATE TABLE\s+(\w+)\s*\(/gi;
  let m;
  while ((m = re.exec(sql)) !== null) {
    const name = m[1];
    let i = re.lastIndex;
    let depth = 1;
    const start = i;
    while (depth > 0 && i < sql.length) {
      const ch = sql[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      i++;
    }
    const body = sql.slice(start, i - 1);
    tables.push({ name, body });
    re.lastIndex = i;
  }
  return tables;
}

function parseColumns(tableName, body) {
  const lines = body.split('\n');
  const columns = [];
  let ordinal = 1;

  for (const rawLine of lines) {
    const line = rawLine.replace(/,$/, '').trim();
    if (!line) continue;
    if (/^UNIQUE\s*\(/i.test(line)) continue;
    if (/^PRIMARY KEY\s*\(/i.test(line)) continue;
    if (/^CONSTRAINT\s/i.test(line)) continue;

    const tm = line.match(TYPE_RE);
    if (!tm) continue;

    const columnName = tm[1];
    let dataType = tm[2].toUpperCase();
    if (dataType.startsWith('NUMERIC')) dataType = 'numeric';
    else if (dataType === 'TEXT[]') dataType = 'ARRAY';
    else if (dataType === 'UUID') dataType = 'uuid';
    else if (dataType === 'INTEGER') dataType = 'integer';
    else if (dataType === 'BOOLEAN') dataType = 'boolean';
    else if (dataType === 'TEXT') dataType = 'text';
    else if (dataType === 'DATE') dataType = 'date';
    else if (dataType === 'TIME') dataType = 'time without time zone';
    else if (dataType === 'TIMESTAMPTZ') dataType = 'timestamp with time zone';

    const notNull = /\bNOT NULL\b/i.test(line) || /\bPRIMARY KEY\b/i.test(line);
    const isNullable = notNull ? 'NO' : 'YES';
    const hasDefault = /\bDEFAULT\b/i.test(line);
    let columnDefault = null;
    if (hasDefault) {
      if (/gen_random_uuid\s*\(\s*\)/i.test(line)) columnDefault = 'gen_random_uuid()';
      else if (/now\s*\(\s*\)/i.test(line)) columnDefault = 'now()';
      else if (/CURRENT_DATE/i.test(line)) columnDefault = 'CURRENT_DATE';
      else columnDefault = 'set';
    }

    const ref = line.match(
      /REFERENCES\s+(?:(\w+)\.)?(\w+)\s*\(\s*(\w+)\s*\)/i,
    );
    columns.push({
      table_name: tableName,
      column_name: columnName,
      data_type: dataType,
      is_nullable: isNullable,
      column_default: columnDefault,
      ordinal_position: ordinal++,
      _ref: ref
        ? {
            schema: ref[1] || 'public',
            foreign_table_name: ref[2],
            foreign_column_name: ref[3],
          }
        : null,
    });
  }

  return columns;
}

function main() {
  const sqlPath =
    process.argv[2] ??
    path.join(__dirname, '..', 'supabase', 'migrations', '001_initial_schema.sql');
  const outPath = process.argv[3] ?? path.join(__dirname, 'introspect.json');

  const sql = fs.readFileSync(sqlPath, 'utf8');
  const bodies = extractTableBodies(sql);
  const allColumns = [];
  const fks = [];

  for (const { name, body } of bodies) {
    const cols = parseColumns(name, body);
    for (const c of cols) {
      const ref = c._ref;
      delete c._ref;
      allColumns.push(c);
      if (
        ref &&
        ref.schema !== 'auth' &&
        ref.foreign_table_name !== 'users'
      ) {
        fks.push({
          table_name: name,
          column_name: c.column_name,
          foreign_table_name: ref.foreign_table_name,
          foreign_column_name: ref.foreign_column_name,
        });
      }
    }
  }

  fs.writeFileSync(
    outPath,
    JSON.stringify({ columns: allColumns, fks }, null, 2),
    'utf8',
  );
  console.log('Wrote', outPath, `(${allColumns.length} columns, ${fks.length} fks)`);
}

main();
