/**
 * Parses a MySQL dump: schema, FK graph, row counts and sample values.
 * Usage: node parse-sql.js <dump.sql> <out.json>
 */
const fs = require('fs');
const path = require('path');

const input = process.argv[2];
const output = process.argv[3];
const sql = fs.readFileSync(input, 'utf8');

/* ---------------- schema parsing ---------------- */
const tables = [];
const tableRe = /CREATE TABLE `([^`]+)` \(([\s\S]*?)\r?\n\) ENGINE=([^;]*);/g;
let m;
while ((m = tableRe.exec(sql))) {
  const name = m[1];
  const body = m[2];
  const tail = m[3];
  const autoIncMatch = tail.match(/AUTO_INCREMENT=(\d+)/);
  const table = {
    name,
    autoIncrement: autoIncMatch ? Number(autoIncMatch[1]) : null,
    engine: (tail.match(/ENGINE=(\w+)/) || [])[1] || 'InnoDB',
    columns: [],
    primaryKey: [],
    uniques: [],
    indexes: [],
    foreignKeys: [],
    checks: [],
  };
  const lines = body.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim().replace(/,$/, '');
    if (!line) continue;
    const colMatch = line.match(/^`([^`]+)`\s+([a-zA-Z]+)(?:\(([^)]*)\))?\s*(.*)$/);
    if (colMatch && !/^(PRIMARY|UNIQUE|KEY|CONSTRAINT|INDEX|FULLTEXT|SPATIAL)/i.test(colMatch[1])) {
      const colName = colMatch[1];
      const baseType = colMatch[2].toLowerCase();
      const typeArgs = colMatch[3] || '';
      const rest = colMatch[4];
      const type = baseType + (typeArgs ? `(${typeArgs})` : '');
      const defaultMatch = rest.match(/DEFAULT\s+('(?:[^'\\]|\\.)*'|b'[01]+'|NULL|current_timestamp\(\)|[^\s,]+)/i);
      let def = defaultMatch ? defaultMatch[1] : null;
      if (def && def.toUpperCase() === 'NULL') def = null;
      let onUpdate = null;
      const onUpd = rest.match(/ON UPDATE\s+(current_timestamp\(\)|[^\s,]+)/i);
      if (onUpd) onUpdate = onUpd[1];
      const commentMatch = rest.match(/COMMENT\s+'((?:[^'\\]|\\.)*)'/i);
      table.columns.push({
        name: colName,
        type,
        baseType,
        typeArgs,
        nullable: !/NOT NULL/i.test(rest),
        autoIncrement: /AUTO_INCREMENT/i.test(rest),
        unsigned: /unsigned/i.test(rest),
        unique: false,
        default: def,
        onUpdate,
        comment: commentMatch ? commentMatch[1] : null,
        generated: /GENERATED/i.test(rest),
        enumValues: baseType === 'enum' ? typeArgs.split(',').map(v => v.trim().replace(/^'|'$/g, '')) : null,
      });
      continue;
    }
    let pm = line.match(/^PRIMARY KEY\s*\(([^)]*)\)/i);
    if (pm) {
      table.primaryKey = pm[1].split(',').map(s => s.trim().replace(/`/g, ''));
      continue;
    }
    let um = line.match(/^UNIQUE KEY\s+`?([^`(\s]+)`?\s*\(([^)]*)\)/i);
    if (um) {
      table.uniques.push({ name: um[1], columns: um[2].split(',').map(s => s.trim().replace(/`/g, '').replace(/\s*\(\d+\)$/, '')) });
      continue;
    }
    let km = line.match(/^(?:KEY|INDEX)\s+`?([^`(\s]+)`?\s*\(([^)]*)\)/i);
    if (km) {
      table.indexes.push({ name: km[1], columns: km[2].split(',').map(s => s.trim().replace(/`/g, '').replace(/\s*\(\d+\)$/, '')) });
      continue;
    }
    let fm = line.match(/^CONSTRAINT\s+`([^`]+)`\s+FOREIGN KEY\s*\(([^)]*)\)\s+REFERENCES\s+`([^`]+)`\s*\(([^)]*)\)(.*)$/i);
    if (fm) {
      const actions = fm[5] || '';
      table.foreignKeys.push({
        name: fm[1],
        columns: fm[2].split(',').map(s => s.trim().replace(/`/g, '')),
        refTable: fm[3],
        refColumns: fm[4].split(',').map(s => s.trim().replace(/`/g, '')),
        onDelete: (actions.match(/ON DELETE\s+([A-Z ]+?)(?=\s+ON UPDATE|$)/i) || [])[1]?.trim() || null,
        onUpdate: (actions.match(/ON UPDATE\s+([A-Z ]+?)$/i) || [])[1]?.trim() || null,
      });
      continue;
    }
    let cm = line.match(/^CONSTRAINT\s+`([^`]+)`\s+CHECK\s*\((.*)\)$/i);
    if (cm) {
      table.checks.push({ name: cm[1], expression: cm[2] });
      continue;
    }
  }
  // mark effective unique columns (single-column unique)
  for (const u of table.uniques) {
    if (u.columns.length === 1) {
      const c = table.columns.find(c => c.name === u.columns[0]);
      if (c) c.unique = true;
    }
  }
  table.pkColumns = table.primaryKey.map(pk => {
    const c = table.columns.find(c => c.name === pk);
    return c ? { name: c.name, type: c.type } : { name: pk, type: '?' };
  });
  // remove FK single-column definitions from index list for cleaner UI? keep for now
  tables.push(table);
}

/* ---------------- insert parsing ---------------- */
function splitTuples(valuesText) {
  const tuples = [];
  let i = 0;
  const n = valuesText.length;
  while (i < n) {
    while (i < n && /[\s,]/.test(valuesText[i])) i++;
    if (valuesText[i] !== '(') break;
    let depth = 0, quote = null, j = i + 1;
    for (; j < n; j++) {
      const ch = valuesText[j];
      if (quote) {
        if (ch === '\\') { j++; continue; }
        if (ch === quote) { quote = null; }
        continue;
      }
      if (ch === "'" || ch === '"') { quote = ch; continue; }
      if (ch === '(') depth++;
      else if (ch === ')') {
        if (depth === 0) { tuples.push(valuesText.slice(i + 1, j)); i = j + 1; break; }
        depth--;
      }
    }
    if (j >= n) break;
  }
  return tuples;
}

function splitValues(tupleText) {
  const vals = [];
  let i = 0, n = tupleText.length;
  while (i <= n) {
    while (i < n && /[\s]/.test(tupleText[i])) i++;
    let start = i;
    if (tupleText[i] === "'" || tupleText[i] === '"') {
      const q = tupleText[i]; i++;
      while (i < n) {
        if (tupleText[i] === '\\') { i += 2; continue; }
        if (tupleText[i] === q) { i++; break; }
        i++;
      }
      vals.push(tupleText.slice(start, i));
    } else {
      while (i < n && tupleText[i] !== ',') i++;
      vals.push(tupleText.slice(start, i).trim());
    }
    if (i < n && tupleText[i] === ',') i++;
    else break;
    if (i >= n) break;
  }
  return vals;
}

function cleanVal(v) {
  if (v == null) return null;
  v = v.trim();
  if (!v) return '';
  if (/^NULL$/i.test(v)) return null;
  if (/^_binary\s+/i.test(v)) v = v.replace(/^_binary\s+/i, '');
  if (/^b'[01]+'$/i.test(v)) return v[2] === '1' ? '1' : '0';
  if (/^0x[0-9a-f]+$/i.test(v)) return '(binario)';
  if (v[0] === "'" || v[0] === '"') {
    const q = v[0];
    let inner = v.slice(1, -1);
    inner = inner
      .replace(/\\'/g, "'")
      .replace(/\\"/g, '"')
      .replace(/\\n/g, ' ')
      .replace(/\\r/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/\\\\/g, '\\')
      .replace(/\\0/g, '')
      .replace(/\\(.)/g, '$1');
    return inner;
  }
  return v;
}

const inserts = {};
const rowCounts = {};
const sampleValues = {};
const insertRe = /INSERT INTO `([^`]+)`\s*(?:\(([^)]*)\))?\s*VALUES\s*([\s\S]*?);\r?\n/g;
let im;
const allTables = new Map(tables.map(t => [t.name, t]));
const seenInsert = new Set();
while ((im = insertRe.exec(sql))) {
  const tname = im[1];
  if (!seenInsert.has(tname)) {
    seenInsert.add(tname);
    inserts[tname] = [];
    rowCounts[tname] = 0;
    sampleValues[tname] = [];
  }
  let explicitCols = im[2]
    ? im[2].split(',').map(s => s.trim().replace(/`/g, ''))
    : null;
  const table = allTables.get(tname);
  if (!explicitCols && table) explicitCols = table.columns.map(c => c.name);
  const tuples = splitTuples(im[3]);
  rowCounts[tname] += tuples.length;
  const limit = 60;
  for (const tuple of tuples) {
    if (sampleValues[tname].length >= limit) break;
    const rawVals = splitValues(tuple);
    const row = {};
    rawVals.forEach((v, idx) => {
      const col = explicitCols ? explicitCols[idx] : String(idx);
      if (col != null) row[col] = cleanVal(v);
    });
    sampleValues[tname].push(row);
  }
}

// row counts for tables with no inserts
for (const t of tables) {
  if (!(t.name in rowCounts)) {
    rowCounts[t.name] = 0;
    sampleValues[t.name] = [];
  }
}

/* ---------------- views / triggers ---------------- */
const viewNames = [...sql.matchAll(/(?:CREATE|ALGORITHM=\w+\s+DEFINER=`[^`]+`@`[^`]+`\s+SQL SECURITY \w+\s+)VIEW\s+`([^`]+)`/gi)].map(x => x[1]);
const triggerCount = (sql.match(/CREATE\*\/\s*\/\*!50017 DEFINER|CREATE TRIGGER/gi) || []).length;

const dbMatch = sql.match(/Database:\s*(\S+)/);
const hostMatch = sql.match(/Host:\s*(\S+)/);
const serverVersionMatch = sql.match(/Server version\s+([^\r\n]+)/);

/* ---------------- relationship inference ---------------- */
// Add relationship labels in Spanish
const tableByName = new Map(tables.map(t => [t.name, t]));
const relationships = [];
for (const t of tables) {
  for (const fk of t.foreignKeys) {
    const ref = tableByName.get(fk.refTable);
    if (!ref) continue;
    const isUniqueFk = fk.columns.length === 1 &&
      (ref.primaryKey.length === 1 && fk.columns[0] === fk.columns[0]) &&
      (t.uniques.some(u => u.columns.length === 1 && u.columns[0] === fk.columns[0]));
    relationships.push({
      from: t.name,
      fromColumns: fk.columns,
      to: fk.refTable,
      toColumns: fk.refColumns,
      name: fk.name,
      onDelete: fk.onDelete,
      onUpdate: fk.onUpdate,
      cardinality: isUniqueFk ? '1:1' : '1:N',
    });
  }
}
// many-to-many junctions: tables whose PK is two FKs (or all columns FKs)
for (const t of tables) {
  const fkCols = t.foreignKeys.flatMap(f => f.columns);
  if (t.foreignKeys.length >= 2 && t.columns.length <= fkCols.length + 4) {
    const target = t.foreignKeys[0].refTable;
    const target2 = t.foreignKeys[1].refTable;
    if (target !== target2) {
      const r = relationships.find(r => r.from === t.name);
      if (r) r.cardinality = 'N:M';
    }
  }
}

const result = {
  meta: {
    database: dbMatch ? dbMatch[1] : 'db_test_7bb',
    host: hostMatch ? hostMatch[1] : 'localhost',
    serverVersion: serverVersionMatch ? serverVersionMatch[1].trim() : '',
    tableCount: tables.length,
    triggerCount,
    viewCount: viewNames.length,
    viewNames,
    parsedAt: new Date().toISOString(),
    sourceFile: path.basename(input),
  },
  tables,
  rowCounts,
  sampleValues,
  relationships,
};

fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(result, null, 2));
console.log('Tables:', tables.length);
console.log('Relationships:', relationships.length);
console.log('Row counts:', Object.entries(rowCounts).map(([k, v]) => `${k}=${v}`).join(', '));
console.log('Wrote', output, fs.statSync(output).size, 'bytes');
