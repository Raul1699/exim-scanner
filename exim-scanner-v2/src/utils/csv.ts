import type { BatchScanItem, ScanMode } from '../types/scanner';
import {
  CARDS_HEADERS,
  DOCUMENTS_HEADERS,
  formatCardRow,
  formatDocumentRow,
  formatScanTimestamp,
} from './normalizers';

/**
 * Makes one CSV cell safe:
 * - wraps it in quotes and doubles inner quotes (standard CSV escaping);
 * - puts a ' in front of text that Excel would run as a formula (=, @, or +/- followed by a letter),
 *   so a scanned "=HYPERLINK(...)" can never execute on someone's computer.
 */
export function toCsvCell(value: string): string {
  let text = value ?? '';
  if (/^[=@]/.test(text) || /^[+-][^\d\s]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

/** Builds CSV text (same columns as the Google Sheet tab) for every item that has extracted data. */
export function buildBatchCsv(mode: ScanMode, items: BatchScanItem[], scannedBy = ''): string {
  const headers = mode === 'card' ? [...CARDS_HEADERS] : [...DOCUMENTS_HEADERS];
  const scannedAt = formatScanTimestamp(new Date().toISOString());
  const rows: string[][] = [];

  for (const item of items) {
    const link = item.photoLink ?? '';
    if (mode === 'card' && item.cardData) {
      rows.push(formatCardRow(item.cardData, scannedAt, scannedBy, link));
    } else if (mode === 'document' && item.documentData) {
      rows.push(formatDocumentRow(item.documentData, scannedAt, scannedBy, link));
    }
  }

  return [headers, ...rows].map((row) => row.map(toCsvCell).join(',')).join('\r\n');
}

/** Downloads the batch as a .csv file. The BOM makes Excel read Hindi/Odia/Bengali text correctly. */
export function downloadBatchCsv(mode: ScanMode, items: BatchScanItem[], scannedBy = ''): void {
  const csv = buildBatchCsv(mode, items, scannedBy);
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const a = document.createElement('a');
  a.href = url;
  a.download = `exim-scanner-${mode === 'card' ? 'cards' : 'documents'}-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
