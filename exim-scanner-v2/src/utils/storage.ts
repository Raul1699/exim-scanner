import type { RecentScanItem, SheetConfig } from '../types/scanner';

const SHEET_CONFIG_KEY = 'exim_scanner_sheet_config_v1';
const RECENT_SCANS_KEY = 'exim_scanner_recent_scans_v1';
const DRIVE_FOLDER_KEY = 'exim_scanner_drive_folder_v1';
const MAX_RECENT_SCANS = 10;

export function loadSheetConfig(): SheetConfig | null {
  try {
    const raw = localStorage.getItem(SHEET_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SheetConfig>;
    if (
      typeof parsed.sheetId === 'string' &&
      parsed.sheetId.length >= 15 &&
      typeof parsed.sheetUrl === 'string' &&
      parsed.sheetUrl.startsWith('https://docs.google.com/spreadsheets/d/')
    ) {
      return {
        sheetId: parsed.sheetId,
        sheetTitle: typeof parsed.sheetTitle === 'string' ? parsed.sheetTitle : 'Exim Scanner Data',
        sheetUrl: parsed.sheetUrl,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSheetConfig(config: SheetConfig): void {
  try {
    localStorage.setItem(SHEET_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSheetConfig(): void {
  try {
    localStorage.removeItem(SHEET_CONFIG_KEY);
  } catch {
    // ignore
  }
}

export function loadRecentScans(): RecentScanItem[] {
  try {
    const raw = localStorage.getItem(RECENT_SCANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_RECENT_SCANS) as RecentScanItem[];
  } catch {
    return [];
  }
}

export function prependRecentScan(item: RecentScanItem): RecentScanItem[] {
  return prependRecentScans([item]);
}

export function prependRecentScans(items: RecentScanItem[]): RecentScanItem[] {
  const existing = loadRecentScans();
  const incomingIds = new Set(items.map((x) => x.id));
  const next = [...items, ...existing.filter((x) => !incomingIds.has(x.id))].slice(0, MAX_RECENT_SCANS);
  try {
    localStorage.setItem(RECENT_SCANS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadDriveFolderId(): string | null {
  try {
    return localStorage.getItem(DRIVE_FOLDER_KEY);
  } catch {
    return null;
  }
}

export function saveDriveFolderId(folderId: string): void {
  try {
    localStorage.setItem(DRIVE_FOLDER_KEY, folderId);
  } catch {
    // ignore
  }
}
