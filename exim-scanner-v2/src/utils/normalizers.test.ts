import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARDS_HEADERS,
  DOCUMENTS_HEADERS,
  findBatchCardDuplicates,
  findDuplicateCard,
  formatCardRow,
  formatDocumentRow,
  normalizeDocumentData,
  normalizeDocumentDate,
  normalizeIndianMobile,
  normalizeVisitingCardData,
  parseCommaList,
  parseSheetIdFromInput,
} from './normalizers';

test('normalizeIndianMobile normalizes 10-digit Indian mobiles to +91XXXXXXXXXX', () => {
  assert.equal(normalizeIndianMobile('9876543210'), '+919876543210');
  assert.equal(normalizeIndianMobile('098765 43210'), '+919876543210');
  assert.equal(normalizeIndianMobile('91-98765-43210'), '+919876543210');
  assert.equal(normalizeIndianMobile('+91 (98765) 43210'), '+919876543210');
  assert.equal(normalizeIndianMobile('6123456789'), '+916123456789');
  // Non-Indian or landline kept trimmed without fabricating +91
  assert.equal(normalizeIndianMobile('033-22481234'), '033-22481234');
  assert.equal(normalizeIndianMobile('+44 20 7946 0958'), '+44 20 7946 0958');
  assert.equal(normalizeIndianMobile('   '), '');
});

test('parseSheetIdFromInput accepts valid Google Sheets URLs and raw IDs, rejects unsafe inputs', () => {
  assert.equal(
    parseSheetIdFromInput(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    parseSheetIdFromInput('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(parseSheetIdFromInput('https://evil.example.com/spreadsheets/d/123456789012345'), null);
  assert.equal(parseSheetIdFromInput('javascript:alert(1)'), null);
  assert.equal(parseSheetIdFromInput('too-short'), null);
});

test('findDuplicateCard matches normalized Indian mobiles and case-insensitive emails', () => {
  const existingRows = [
    [
      '2026-12-01 10:30 AM',
      'ops@exim.in',
      'Rajesh Mohanty',
      'Director',
      'Kalinga Freight',
      '+919861012345, +919437054321',
      '0674-2551234',
      'rajesh@kalingafreight.in',
    ],
  ];

  const byMobile = findDuplicateCard(
    existingRows,
    normalizeVisitingCardData({
      name: 'Rajesh M.',
      mobile_numbers: ['094370 54321'],
      emails: [],
    })
  );
  assert.ok(byMobile);
  assert.equal(byMobile.matchedBy, 'mobile');
  assert.equal(byMobile.matchedValue, '+919437054321');
  assert.equal(byMobile.scannedAt, '2026-12-01 10:30 AM');

  const byEmail = findDuplicateCard(
    existingRows,
    normalizeVisitingCardData({
      name: 'Someone Else',
      mobile_numbers: ['9999988888'],
      emails: ['RAJESH@KALINGAFREIGHT.IN'],
    })
  );
  assert.ok(byEmail);
  assert.equal(byEmail.matchedBy, 'email');
  assert.equal(byEmail.matchedValue, 'rajesh@kalingafreight.in');

  const noMatch = findDuplicateCard(
    existingRows,
    normalizeVisitingCardData({
      name: 'New Contact',
      mobile_numbers: ['9830011223'],
      emails: ['new@portlogistics.in'],
    })
  );
  assert.equal(noMatch, null);
});

test('formatCardRow and formatDocumentRow match exact required header lengths and comma joining', () => {
  const card = normalizeVisitingCardData({
    name: 'Suresh Patnaik',
    designation: 'Logistics Manager',
    company: 'Paradip Cargo Movers',
    mobile_numbers: ['9861011122', '09437099887'],
    landline_numbers: ['06722-222111'],
    emails: ['Suresh@ParadipCargo.in', 'ops@paradipcargo.in'],
    website: 'paradipcargo.in',
    address: 'Plot 14, Port Road',
    city: 'Paradip',
    state: 'Odisha',
    pincode: '754142',
    other_details: 'CHA License #442',
    confidence: 'high',
  });

  const cardRow = formatCardRow(card, '2026-12-10 11:00 AM', 'staff@exim.in', 'https://drive.google.com/file/d/abc/view');
  assert.equal(cardRow.length, CARDS_HEADERS.length);
  assert.equal(cardRow[5], '+919861011122, +919437099887');
  assert.equal(cardRow[7], 'suresh@paradipcargo.in, ops@paradipcargo.in');
  assert.equal(cardRow[15], 'https://drive.google.com/file/d/abc/view');

  const doc = normalizeDocumentData({
    document_type: 'e_way_bill',
    document_number: 'EWB-581002394812',
    document_date: '2026-12-09',
    from_party: 'Utkal Steel Works',
    to_party: 'Haldia Port Terminal',
    vehicle_number: 'od05ab4421',
    amount_total: '485000',
    currency: 'inr',
    key_details: 'Steel coils dispatch from Cuttack to Haldia Port.',
    full_text: 'E-WAY BILL NO 581002394812',
    confidence: 'medium',
  });

  const docRow = formatDocumentRow(doc, '2026-12-10 11:05 AM', 'staff@exim.in', 'https://drive.google.com/file/d/xyz/view');
  assert.equal(docRow.length, DOCUMENTS_HEADERS.length);
  assert.equal(docRow[2], 'e_way_bill');
  assert.equal(docRow[7], 'OD05AB4421');
  assert.equal(docRow[8], 'INR 485000');
});

test('parseCommaList deduplicates and trims multi-value strings', () => {
  assert.deepEqual(parseCommaList('a@b.com, A@B.com; c@d.com\n'), ['a@b.com', 'c@d.com']);
});

test('findBatchCardDuplicates catches both existing sheet duplicates and duplicates inside the same batch', () => {
  const existingRows = [
    ['10 Dec, 9:00 am', 'ops@exim.in', 'Anita Das', '', 'East Coast Cargo', '+919830011111', '', 'anita@eastcoast.in'],
  ];

  const batch = [
    {
      id: 'item-1',
      card: normalizeVisitingCardData({ name: 'Anita Das', mobile_numbers: ['9830011111'] }),
    },
    {
      id: 'item-2',
      card: normalizeVisitingCardData({ name: 'Vikram Sen', mobile_numbers: ['9861022222'], emails: ['vikram@port.in'] }),
    },
    {
      id: 'item-3',
      card: normalizeVisitingCardData({ name: 'Vikram Sen Copy', mobile_numbers: ['098610 22222'] }),
    },
  ];

  const dupes = findBatchCardDuplicates(existingRows, batch);
  assert.equal(dupes.size, 2);
  assert.equal(dupes.get('item-1')?.scannedAt, '10 Dec, 9:00 am');
  assert.equal(dupes.get('item-2'), undefined);
  assert.equal(dupes.get('item-3')?.scannedAt, 'this batch');
  assert.equal(dupes.get('item-3')?.matchedBy, 'mobile');
});

test('normalizeDocumentDate converts Indian DD/MM/YYYY dates to YYYY-MM-DD', () => {
  assert.equal(normalizeDocumentDate('14/08/2026'), '2026-08-14');
  assert.equal(normalizeDocumentDate('5-3-2026'), '2026-03-05');
  assert.equal(normalizeDocumentDate('09.12.2026'), '2026-12-09');
  assert.equal(normalizeDocumentDate('2026/12/10'), '2026-12-10');
  assert.equal(normalizeDocumentDate('2026-12-10'), '2026-12-10');
  assert.equal(normalizeDocumentDate(''), '');
});
