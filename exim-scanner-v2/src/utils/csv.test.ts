import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBatchCsv, toCsvCell } from './csv';
import { CARDS_HEADERS } from './normalizers';
import type { BatchScanItem, VisitingCardData } from '../types/scanner';

test('toCsvCell quotes text and doubles inner quotes', () => {
  assert.equal(toCsvCell('Steel "TMT" bars'), '"Steel ""TMT"" bars"');
});

test('toCsvCell neutralises formulas but keeps phone numbers', () => {
  assert.equal(toCsvCell('=HYPERLINK("http://x")'), '"\'=HYPERLINK(""http://x"")"');
  assert.equal(toCsvCell('@SUM(A1)'), '"\'@SUM(A1)"');
  assert.equal(toCsvCell('+919876543210'), '"+919876543210"');
  assert.equal(toCsvCell('-5 MT'), '"-5 MT"');
});

test('buildBatchCsv writes the Cards header and one row per extracted card', () => {
  const card: VisitingCardData = {
    name: 'Ravi Kumar', designation: 'Manager', company: 'Exim', mobile_numbers: ['9876543210'],
    landline_numbers: [], emails: ['RAVI@EXIM.IN'], website: '', address: '', city: 'Angul',
    state: 'Odisha', pincode: '759122', other_details: '', confidence: 'high', low_confidence_fields: [],
  };
  const items = [
    { id: 'a', file: { id: 'a', name: 'a.jpg', mimeType: 'image/jpeg', base64: 'x', dataUrl: '' }, status: 'ready', selected: true, cardData: card, documentData: null, error: null, duplicateMatch: null },
    { id: 'b', file: { id: 'b', name: 'b.jpg', mimeType: 'image/jpeg', base64: 'y', dataUrl: '' }, status: 'error', selected: false, cardData: null, documentData: null, error: 'blurry', duplicateMatch: null },
  ] as unknown as BatchScanItem[];
  const lines = buildBatchCsv('card', items, 'me@exim.in').split('\r\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[0].split(',').length, CARDS_HEADERS.length);
  assert.ok(lines[1].includes('"+919876543210"'));
  assert.ok(lines[1].includes('"ravi@exim.in"'));
});
