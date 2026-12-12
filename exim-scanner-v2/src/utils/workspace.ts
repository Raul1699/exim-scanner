import type {
  CapturedPhoto,
  DuplicateMatch,
  SheetConfig,
  VisitingCardData,
} from '../types/scanner';
import {
  buildSheetUrl,
  CARDS_HEADERS,
  CARDS_TAB_NAME,
  DEFAULT_SHEET_TITLE,
  DOCUMENTS_HEADERS,
  DOCUMENTS_TAB_NAME,
  DRIVE_FOLDER_NAME,
  findBatchCardDuplicates,
  findDuplicateCard,
} from './normalizers';
import { loadDriveFolderId, saveDriveFolderId } from './storage';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3/files';

export class AuthExpiredError extends Error {
  constructor(message = 'Your Google sign-in expired. Please sign in again to continue.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

async function googleFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    throw new AuthExpiredError();
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.error?.message) {
        detail = body.error.message;
      }
    } catch {
      // ignore non-json error body
    }

    if (response.status === 403) {
      throw new Error(
        `Permission denied by Google (${detail}). Make sure you granted Sheets and Drive access and have edit permission on this spreadsheet.`
      );
    }

    if (response.status === 404) {
      throw new Error('Could not find that Google Sheet. Please check the URL or create a new sheet.');
    }

    throw new Error(detail);
  }

  return (await response.json()) as T;
}

interface SpreadsheetMetadata {
  spreadsheetId: string;
  properties?: { title?: string };
  sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
}

/**
 * Creates a brand-new Google Sheet named "Exim Scanner Data" with Cards & Documents tabs and headers.
 */
export async function createScannerSpreadsheet(accessToken: string): Promise<SheetConfig> {
  const created = await googleFetch<SpreadsheetMetadata>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: { title: DEFAULT_SHEET_TITLE },
      sheets: [
        { properties: { title: CARDS_TAB_NAME } },
        { properties: { title: DOCUMENTS_TAB_NAME } },
      ],
    }),
  });

  const sheetId = created.spreadsheetId;
  await ensureTabsAndHeaders(accessToken, sheetId);

  return {
    sheetId,
    sheetTitle: created.properties?.title || DEFAULT_SHEET_TITLE,
    sheetUrl: buildSheetUrl(sheetId),
  };
}

/**
 * Verifies an existing spreadsheet ID, ensures Cards & Documents tabs + headers exist, and returns its config.
 */
export async function connectExistingSpreadsheet(
  accessToken: string,
  sheetId: string
): Promise<SheetConfig> {
  const meta = await ensureTabsAndHeaders(accessToken, sheetId, { force: true });
  return {
    sheetId,
    sheetTitle: meta.properties?.title || 'Connected Google Sheet',
    sheetUrl: buildSheetUrl(sheetId),
  };
}

/**
 * Automatically creates "Cards" and "Documents" tabs and header rows if they are missing.
 */
// Sheets we already checked in this browser session, so every save does not repeat
// 3-5 setup calls (metadata read + two header reads). Cleared if a write fails.
const verifiedSheets = new Map<string, SpreadsheetMetadata>();

export function forgetVerifiedSheet(sheetId: string): void {
  verifiedSheets.delete(sheetId);
}

export async function ensureTabsAndHeaders(
  accessToken: string,
  sheetId: string,
  options: { force?: boolean } = {}
): Promise<SpreadsheetMetadata> {
  const cached = verifiedSheets.get(sheetId);
  if (cached && !options.force) {
    return cached;
  }
  const meta = await ensureTabsAndHeadersUncached(accessToken, sheetId);
  verifiedSheets.set(sheetId, meta);
  return meta;
}

async function ensureTabsAndHeadersUncached(
  accessToken: string,
  sheetId: string
): Promise<SpreadsheetMetadata> {
  const encodedId = encodeURIComponent(sheetId);
  const meta = await googleFetch<SpreadsheetMetadata>(
    `${SHEETS_API_BASE}/${encodedId}?fields=spreadsheetId,properties.title,sheets.properties.title`,
    accessToken
  );

  const existingTitles = new Set(
    (meta.sheets ?? []).map((s) => s.properties?.title).filter(Boolean)
  );

  const addSheetRequests: Array<{ addSheet: { properties: { title: string } } }> = [];
  if (!existingTitles.has(CARDS_TAB_NAME)) {
    addSheetRequests.push({ addSheet: { properties: { title: CARDS_TAB_NAME } } });
  }
  if (!existingTitles.has(DOCUMENTS_TAB_NAME)) {
    addSheetRequests.push({ addSheet: { properties: { title: DOCUMENTS_TAB_NAME } } });
  }

  if (addSheetRequests.length > 0) {
    await googleFetch(`${SHEETS_API_BASE}/${encodedId}:batchUpdate`, accessToken, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: addSheetRequests }),
    });
  }

  // Ensure header rows exist on both tabs (only write if row 1 is empty)
  await ensureHeaderRow(accessToken, sheetId, CARDS_TAB_NAME, [...CARDS_HEADERS]);
  await ensureHeaderRow(accessToken, sheetId, DOCUMENTS_TAB_NAME, [...DOCUMENTS_HEADERS]);

  return meta;
}

async function ensureHeaderRow(
  accessToken: string,
  sheetId: string,
  tabName: string,
  headers: string[]
): Promise<void> {
  const encodedId = encodeURIComponent(sheetId);
  const lastColLetter = String.fromCharCode(64 + headers.length);
  const range = encodeURIComponent(`${tabName}!A1:${lastColLetter}1`);

  const existing = await googleFetch<{ values?: string[][] }>(
    `${SHEETS_API_BASE}/${encodedId}/values/${range}`,
    accessToken
  );

  const firstRow = existing.values?.[0] ?? [];
  const hasAnyHeader = firstRow.some((cell) => String(cell ?? '').trim().length > 0);
  if (hasAnyHeader) {
    return;
  }

  await googleFetch(
    `${SHEETS_API_BASE}/${encodedId}/values/${range}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: [headers] }),
    }
  );
}

/**
 * Checks the "Cards" tab for an existing row with the same normalized mobile number or email.
 */
export async function checkCardDuplicate(
  accessToken: string,
  sheetId: string,
  card: VisitingCardData
): Promise<DuplicateMatch | null> {
  await ensureTabsAndHeaders(accessToken, sheetId);
  const encodedId = encodeURIComponent(sheetId);
  const range = encodeURIComponent(`${CARDS_TAB_NAME}!A2:H`);

  const res = await googleFetch<{ values?: string[][] }>(
    `${SHEETS_API_BASE}/${encodedId}/values/${range}`,
    accessToken
  );

  return findDuplicateCard(res.values ?? [], card);
}

/**
 * Checks multiple visiting cards against the "Cards" tab in a single Sheets read
 * (also catching duplicate mobiles/emails within the batch itself).
 */
export async function checkBatchCardDuplicates(
  accessToken: string,
  sheetId: string,
  candidates: Array<{ id: string; card: VisitingCardData }>
): Promise<Map<string, DuplicateMatch>> {
  await ensureTabsAndHeaders(accessToken, sheetId);
  const encodedId = encodeURIComponent(sheetId);
  const range = encodeURIComponent(`${CARDS_TAB_NAME}!A2:H`);

  const res = await googleFetch<{ values?: string[][] }>(
    `${SHEETS_API_BASE}/${encodedId}/values/${range}`,
    accessToken
  );

  return findBatchCardDuplicates(res.values ?? [], candidates);
}

/**
 * Appends a single row to either the "Cards" or "Documents" tab.
 */
export async function appendRowToSheet(
  accessToken: string,
  sheetId: string,
  tabName: typeof CARDS_TAB_NAME | typeof DOCUMENTS_TAB_NAME,
  rowValues: string[]
): Promise<void> {
  await appendRowsToSheet(accessToken, sheetId, tabName, [rowValues]);
}

/**
 * Appends multiple rows in one Sheets API call to either the "Cards" or "Documents" tab.
 */
export async function appendRowsToSheet(
  accessToken: string,
  sheetId: string,
  tabName: typeof CARDS_TAB_NAME | typeof DOCUMENTS_TAB_NAME,
  rows: string[][]
): Promise<void> {
  if (rows.length === 0) return;
  await ensureTabsAndHeaders(accessToken, sheetId);
  const encodedId = encodeURIComponent(sheetId);
  const range = encodeURIComponent(`${tabName}!A1`);

  // RAW (not USER_ENTERED): Sheets stores exactly what we send.
  // With USER_ENTERED, "+919876543210" turned into the number 919876543210 (the + was lost),
  // and any scanned text starting with "=" would have run as a formula (formula injection).
  try {
    await googleFetch(
      `${SHEETS_API_BASE}/${encodedId}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          values: rows,
        }),
      }
    );
  } catch (err) {
    // The tab may have been renamed/deleted since we cached it: re-check on the next try.
    forgetVerifiedSheet(sheetId);
    throw err;
  }
}

/**
 * Finds or creates the "Exim Scanner Photos" folder in the user's Google Drive.
 */
async function getOrCreatePhotosFolderId(accessToken: string): Promise<string> {
  const cachedFolderId = loadDriveFolderId();
  if (cachedFolderId) {
    try {
      const check = await googleFetch<{ id: string; trashed?: boolean }>(
        `${DRIVE_API_BASE}/${encodeURIComponent(cachedFolderId)}?fields=id,trashed`,
        accessToken
      );
      if (check.id && !check.trashed) {
        return check.id;
      }
    } catch {
      // Folder may have been deleted or belongs to a different account; re-query below
    }
  }

  const query = encodeURIComponent(
    `name = '${DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const search = await googleFetch<{ files?: Array<{ id: string; name: string }> }>(
    `${DRIVE_API_BASE}?q=${query}&fields=files(id,name)&pageSize=1`,
    accessToken
  );

  if (search.files && search.files.length > 0) {
    saveDriveFolderId(search.files[0].id);
    return search.files[0].id;
  }

  const created = await googleFetch<{ id: string }>(DRIVE_API_BASE, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  saveDriveFolderId(created.id);
  return created.id;
}

/**
 * Uploads scan photos or PDFs to Google Drive inside "Exim Scanner Photos" and returns comma-separated webViewLinks.
 */
export async function uploadPhotosToDrive(
  accessToken: string,
  photos: CapturedPhoto[],
  labelPrefix: string
): Promise<string> {
  if (photos.length === 0) return '';

  const folderId = await getOrCreatePhotosFolderId(accessToken);
  const safeSlug =
    labelPrefix
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'scan';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  const links: string[] = [];

  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i];
    const ext =
      photo.mimeType === 'application/pdf'
        ? 'pdf'
        : photo.mimeType === 'image/png'
          ? 'png'
          : 'jpg';
    const fileName = `${safeSlug}_${stamp}_p${i + 1}.${ext}`;

    const metadata = {
      name: fileName,
      parents: [folderId],
    };

    // Convert base64 to Blob for clean multipart/related upload
    const binaryStr = atob(photo.base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let j = 0; j < binaryStr.length; j++) {
      bytes[j] = binaryStr.charCodeAt(j);
    }

    const boundary = `exim_scanner_${Date.now()}_${i}`;
    const metaPart =
      `--${boundary}\r\n` +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${photo.mimeType}\r\n\r\n`;
    const closingPart = `\r\n--${boundary}--`;

    const multipartBody = new Blob([metaPart, bytes, closingPart], {
      type: `multipart/related; boundary=${boundary}`,
    });

    const uploaded = await googleFetch<{ id: string; webViewLink?: string }>(
      `${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,webViewLink`,
      accessToken,
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );

    const viewUrl =
      uploaded.webViewLink || `https://drive.google.com/file/d/${encodeURIComponent(uploaded.id)}/view`;
    links.push(viewUrl);
  }

  return links.join(', ');
}
