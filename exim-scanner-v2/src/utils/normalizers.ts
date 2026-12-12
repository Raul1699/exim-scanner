import type {
  DocumentData,
  DocumentType,
  DuplicateMatch,
  VisitingCardData,
} from '../types/scanner.ts';

export const CARDS_TAB_NAME = 'Cards';
export const DOCUMENTS_TAB_NAME = 'Documents';
export const DRIVE_FOLDER_NAME = 'Exim Scanner Photos';
export const DEFAULT_SHEET_TITLE = 'Exim Scanner Data';

export const CARDS_HEADERS = [
  'Scanned_At',
  'Scanned_By',
  'Name',
  'Designation',
  'Company',
  'Mobile',
  'Landline',
  'Email',
  'Website',
  'Address',
  'City',
  'State',
  'Pincode',
  'Other_Details',
  'Confidence',
  'Photo_Link',
] as const;

export const DOCUMENTS_HEADERS = [
  'Scanned_At',
  'Scanned_By',
  'Document_Type',
  'Document_Number',
  'Document_Date',
  'From_Party',
  'To_Party',
  'Vehicle_Number',
  'Amount',
  'Key_Details',
  'Full_Text',
  'Confidence',
  'Photo_Link',
] as const;

const VALID_DOC_TYPES: Set<string> = new Set([
  'invoice',
  'e_way_bill',
  'lorry_receipt',
  'delivery_challan',
  'weighment_slip',
  'purchase_order',
  'letter',
  'other',
]);

/**
 * Normalizes an Indian 10-digit mobile number (starting with 6-9) to +91XXXXXXXXXX.
 * Preserves international numbers or non-mobile numbers cleanly trimmed.
 */
export function normalizeIndianMobile(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Strip spaces, hyphens, dots, parentheses
  const compact = trimmed.replace(/[\s\-().]/g, '');

  // Already +91 followed by 10 digits starting with 6-9
  if (/^\+91[6-9]\d{9}$/.test(compact)) {
    return compact;
  }

  // 91 followed by 10 digits starting with 6-9 (no plus)
  if (/^91[6-9]\d{9}$/.test(compact)) {
    return `+${compact}`;
  }

  // Leading 0 followed by 10 digits starting with 6-9
  if (/^0[6-9]\d{9}$/.test(compact)) {
    return `+91${compact.slice(1)}`;
  }

  // Plain 10-digit Indian mobile starting with 6-9
  if (/^[6-9]\d{9}$/.test(compact)) {
    return `+91${compact}`;
  }

  // Fallback: keep cleaned string without inventing digits
  return trimmed.replace(/\s+/g, ' ');
}

/**
 * Splits a comma-separated string (from form input or sheet cell) into unique cleaned items.
 */
export function parseCommaList(input: string): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of input.split(/[,;\n]+/)) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      items.push(cleaned);
    }
  }
  return items;
}

/**
 * Cleans and normalizes extracted visiting card data from Gemini.
 */
export function normalizeVisitingCardData(raw: Partial<VisitingCardData>): VisitingCardData {
  const mobileSet = new Set<string>();
  const mobiles: string[] = [];
  for (const num of Array.isArray(raw.mobile_numbers) ? raw.mobile_numbers : []) {
    const normalized = normalizeIndianMobile(String(num ?? ''));
    if (normalized && !mobileSet.has(normalized)) {
      mobileSet.add(normalized);
      mobiles.push(normalized);
    }
  }

  const landlineSet = new Set<string>();
  const landlines: string[] = [];
  for (const num of Array.isArray(raw.landline_numbers) ? raw.landline_numbers : []) {
    const cleaned = String(num ?? '').trim();
    if (cleaned && !landlineSet.has(cleaned)) {
      landlineSet.add(cleaned);
      landlines.push(cleaned);
    }
  }

  const emailSet = new Set<string>();
  const emails: string[] = [];
  for (const em of Array.isArray(raw.emails) ? raw.emails : []) {
    const cleaned = String(em ?? '').trim().toLowerCase();
    if (cleaned && !emailSet.has(cleaned)) {
      emailSet.add(cleaned);
      emails.push(cleaned);
    }
  }

  const confidence =
    raw.confidence === 'high' || raw.confidence === 'medium' || raw.confidence === 'low'
      ? raw.confidence
      : 'medium';

  return {
    name: String(raw.name ?? '').trim(),
    designation: String(raw.designation ?? '').trim(),
    company: String(raw.company ?? '').trim(),
    mobile_numbers: mobiles,
    landline_numbers: landlines,
    emails,
    website: String(raw.website ?? '').trim(),
    address: String(raw.address ?? '').trim(),
    city: String(raw.city ?? '').trim(),
    state: String(raw.state ?? '').trim(),
    pincode: String(raw.pincode ?? '').replace(/\s+/g, '').trim(),
    other_details: String(raw.other_details ?? '').trim(),
    confidence,
    low_confidence_fields: Array.isArray(raw.low_confidence_fields)
      ? raw.low_confidence_fields.map((f) => String(f).trim()).filter(Boolean)
      : [],
  };
}

/**
 * Normalizes common Indian date strings (DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, YYYY/MM/DD)
 * into strict YYYY-MM-DD format. Preserves empty string or unrecognized text without inventing dates.
 */
export function normalizeDocumentDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Already YYYY-MM-DD (or YYYY/MM/DD)
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const month = Number(m);
    const day = Number(d);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Indian standard DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    const day = Number(d);
    const month = Number(m);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return trimmed;
}

/**
 * Cleans and normalizes extracted logistics document data from Gemini.
 */
export function normalizeDocumentData(raw: Partial<DocumentData>): DocumentData {
  const docTypeRaw = String(raw.document_type ?? 'other').trim().toLowerCase();
  const document_type: DocumentType = VALID_DOC_TYPES.has(docTypeRaw)
    ? (docTypeRaw as DocumentType)
    : 'other';

  const confidence =
    raw.confidence === 'high' || raw.confidence === 'medium' || raw.confidence === 'low'
      ? raw.confidence
      : 'medium';

  return {
    document_type,
    document_number: String(raw.document_number ?? '').trim(),
    document_date: normalizeDocumentDate(String(raw.document_date ?? '')),
    from_party: String(raw.from_party ?? '').trim(),
    to_party: String(raw.to_party ?? '').trim(),
    vehicle_number: String(raw.vehicle_number ?? '').trim().toUpperCase(),
    amount_total: String(raw.amount_total ?? '').trim(),
    currency: String(raw.currency ?? '').trim().toUpperCase(),
    key_details: String(raw.key_details ?? '').trim(),
    full_text: String(raw.full_text ?? '').trim(),
    confidence,
    low_confidence_fields: Array.isArray(raw.low_confidence_fields)
      ? raw.low_confidence_fields.map((f) => String(f).trim()).filter(Boolean)
      : [],
  };
}

/**
 * Extracts a Google Spreadsheet ID from either a full Google Sheets URL or a raw ID.
 * Returns null if the input is invalid or unsafe.
 */
export function parseSheetIdFromInput(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match standard Google Sheets URL: https://docs.google.com/spreadsheets/d/<ID>/...
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const parsed = new URL(trimmed);
      if (parsed.hostname !== 'docs.google.com') {
        return null;
      }
      const match = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,120})/);
      return match ? match[1] : null;
    }
  } catch {
    return null;
  }

  // Raw spreadsheet ID (alphanumeric, hyphen, underscore, 15-120 chars)
  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Builds a safe canonical Google Sheets URL from a validated sheet ID.
 */
export function buildSheetUrl(sheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit`;
}

/**
 * Formats a visiting card record into the exact 16-column row for the "Cards" tab.
 */
export function formatCardRow(
  card: VisitingCardData,
  scannedAt: string,
  scannedBy: string,
  photoLink: string
): string[] {
  const normalizedMobiles = card.mobile_numbers
    .map(normalizeIndianMobile)
    .filter(Boolean);
  const cleanedLandlines = card.landline_numbers.map((v) => v.trim()).filter(Boolean);
  const cleanedEmails = card.emails.map((v) => v.trim().toLowerCase()).filter(Boolean);

  return [
    scannedAt,
    scannedBy,
    card.name.trim(),
    card.designation.trim(),
    card.company.trim(),
    normalizedMobiles.join(', '),
    cleanedLandlines.join(', '),
    cleanedEmails.join(', '),
    card.website.trim(),
    card.address.trim(),
    card.city.trim(),
    card.state.trim(),
    card.pincode.trim(),
    card.other_details.trim(),
    card.confidence,
    photoLink,
  ];
}

/**
 * Formats a document record into the exact 13-column row for the "Documents" tab.
 */
export function formatDocumentRow(
  doc: DocumentData,
  scannedAt: string,
  scannedBy: string,
  photoLink: string
): string[] {
  const amountCell =
    doc.amount_total.trim() && doc.currency.trim()
      ? `${doc.currency.trim()} ${doc.amount_total.trim()}`
      : doc.amount_total.trim();

  return [
    scannedAt,
    scannedBy,
    doc.document_type,
    doc.document_number.trim(),
    doc.document_date.trim(),
    doc.from_party.trim(),
    doc.to_party.trim(),
    doc.vehicle_number.trim(),
    amountCell,
    doc.key_details.trim(),
    doc.full_text.trim(),
    doc.confidence,
    photoLink,
  ];
}

/**
 * Checks existing rows from the Cards tab (columns A..H, excluding header row)
 * for any matching normalized mobile number or lowercased email.
 */
export function findDuplicateCard(
  existingRows: string[][],
  candidate: VisitingCardData
): DuplicateMatch | null {
  const candidateMobiles = new Set(
    candidate.mobile_numbers.map(normalizeIndianMobile).filter(Boolean)
  );
  const candidateEmails = new Set(
    candidate.emails.map((e) => e.trim().toLowerCase()).filter(Boolean)
  );

  if (candidateMobiles.size === 0 && candidateEmails.size === 0) {
    return null;
  }

  for (const row of existingRows) {
    // Cards columns: 0=Scanned_At, 1=Scanned_By, 2=Name, 3=Designation, 4=Company, 5=Mobile, 6=Landline, 7=Email
    const scannedAt = (row[0] ?? '').trim();
    const existingName = (row[2] ?? '').trim() || (row[4] ?? '').trim() || 'Saved contact';
    const mobileCell = row[5] ?? '';
    const emailCell = row[7] ?? '';

    const rowMobiles = parseCommaList(mobileCell).map(normalizeIndianMobile);
    for (const num of rowMobiles) {
      if (num && candidateMobiles.has(num)) {
        return {
          scannedAt: scannedAt || 'an earlier date',
          existingName,
          matchedValue: num,
          matchedBy: 'mobile',
        };
      }
    }

    const rowEmails = parseCommaList(emailCell).map((e) => e.toLowerCase());
    for (const em of rowEmails) {
      if (em && candidateEmails.has(em)) {
        return {
          scannedAt: scannedAt || 'an earlier date',
          existingName,
          matchedValue: em,
          matchedBy: 'email',
        };
      }
    }
  }

  return null;
}

/**
 * Checks a batch of visiting cards against existing sheet rows AND earlier cards
 * in the same batch. Returns a map of itemId -> DuplicateMatch for every duplicate found.
 */
export function findBatchCardDuplicates(
  existingRows: string[][],
  candidates: Array<{ id: string; card: VisitingCardData }>
): Map<string, DuplicateMatch> {
  const matches = new Map<string, DuplicateMatch>();
  const rollingRows: string[][] = [...existingRows];

  for (const item of candidates) {
    const match = findDuplicateCard(rollingRows, item.card);
    if (match) {
      matches.set(item.id, match);
    } else {
      // Add this accepted candidate so later items in the same batch detect intra-batch duplicates
      rollingRows.push([
        'this batch',
        '',
        item.card.name || item.card.company || 'Earlier item in batch',
        item.card.designation,
        item.card.company,
        item.card.mobile_numbers.map(normalizeIndianMobile).filter(Boolean).join(', '),
        item.card.landline_numbers.join(', '),
        item.card.emails.map((e) => e.trim().toLowerCase()).filter(Boolean).join(', '),
      ]);
    }
  }

  return matches;
}

/**
 * Formats an ISO timestamp or date string into a readable short label for Indian users.
 */
export function formatScanTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Human-readable label for a DocumentType slug.
 */
export function formatDocumentTypeLabel(docType: DocumentType): string {
  switch (docType) {
    case 'invoice':
      return 'Invoice';
    case 'e_way_bill':
      return 'E-Way Bill';
    case 'lorry_receipt':
      return 'Lorry Receipt';
    case 'delivery_challan':
      return 'Delivery Challan';
    case 'weighment_slip':
      return 'Weighment Slip';
    case 'purchase_order':
      return 'Purchase Order';
    case 'letter':
      return 'Letter';
    default:
      return 'Document';
  }
}
