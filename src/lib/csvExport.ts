import Papa from 'papaparse';
import { supabase } from './supabase';
import { getTodayDateKeyJHB } from './committeeUtils';

export function neutralizeSpreadsheetFormula(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.length === 0) return '';
  if (/^[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function sanitizeCsvRows(
  rows: Array<Record<string, unknown>>
): Array<Record<string, string>> {
  return rows.map((row) => {
    const cleanRow: Record<string, string> = {};
    for (const [key, val] of Object.entries(row)) {
      cleanRow[key] = neutralizeSpreadsheetFormula(val);
    }
    return cleanRow;
  });
}

export interface ExportCsvOptions {
  exportType: string;
  filenamePrefix: string;
  rows: Array<Record<string, unknown>>;
  filters?: Record<string, unknown> | null;
}

export async function exportCsvWithLog({
  exportType,
  filenamePrefix,
  rows,
  filters = null,
}: ExportCsvOptions): Promise<{ logWarning: string | null }> {
  let logWarning: string | null = null;

  try {
    const { error } = await supabase.from('export_log').insert({
      export_type: exportType,
      row_count: rows.length,
      filters,
    });
    if (error) {
      logWarning = `Export audit log warning: ${error.message}`;
    }
  } catch (err) {
    logWarning =
      err instanceof Error ? `Export audit log warning: ${err.message}` : 'Export audit log failed.';
  }

  const sanitized = sanitizeCsvRows(rows);
  const csv = Papa.unparse(sanitized);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filenamePrefix}_${getTodayDateKeyJHB()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { logWarning };
}
