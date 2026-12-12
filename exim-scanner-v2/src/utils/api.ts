import type {
  CapturedPhoto,
  DocumentData,
  ExtractionApiResponse,
  ScanMode,
  VisitingCardData,
} from '../types/scanner';
import { AuthExpiredError } from './workspace';

/** Must match MAX_FILES_PER_MODE in server.ts. */
export const MAX_FILES_PER_SCAN: Record<ScanMode, number> = { card: 3, document: 8 };

/** Must stay below the server's MAX_TOTAL_BASE64_LENGTH (28 MB of base64 text). */
const MAX_TOTAL_BASE64_LENGTH = 27 * 1024 * 1024;

/** ok=true → data is set. ok=false → error is set (authExpired/cancelled say why). */
export interface ExtractResult {
  ok: boolean;
  data?: VisitingCardData | DocumentData;
  error?: string;
  authExpired?: boolean;
  cancelled?: boolean;
}

/**
 * Sends one scan (1..N photos/PDF pages that belong together) to the server for reading.
 * Never throws: every problem comes back as { ok: false, error } with a message for staff.
 */
export async function extractScan(
  mode: ScanMode,
  files: CapturedPhoto[],
  accessToken: string | null,
  signal?: AbortSignal
): Promise<ExtractResult> {
  if (!accessToken) {
    return { ok: false, authExpired: true, error: 'Please sign in with Google before scanning.' };
  }

  const totalLength = files.reduce((sum, f) => sum + f.base64.length, 0);
  if (totalLength > MAX_TOTAL_BASE64_LENGTH) {
    return {
      ok: false,
      error: 'These files are too large to read together. Remove a page or use a smaller PDF.',
    };
  }

  let response: Response;
  try {
    response = await fetch('/api/extract', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        mode,
        images: files.map((f) => ({ mimeType: f.mimeType, data: f.base64 })),
      }),
      signal,
    });
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return { ok: false, cancelled: true, error: 'Stopped before reading this file.' };
    }
    return {
      ok: false,
      error: 'Could not reach the scanner service. Check your internet connection and try again.',
    };
  }

  // The server normally answers JSON, but proxies (e.g. a 413 from Cloud Run) may send HTML.
  let payload: ExtractionApiResponse | null = null;
  try {
    payload = (await response.json()) as ExtractionApiResponse;
  } catch {
    payload = null;
  }

  if (response.status === 401) {
    return {
      ok: false,
      authExpired: true,
      error: payload?.error || new AuthExpiredError().message,
    };
  }

  if (response.status === 413) {
    return {
      ok: false,
      error: payload?.error || 'These files are too large to send. Remove a page or use a smaller PDF.',
    };
  }

  if (!response.ok || !payload || !payload.ok || !payload.data) {
    return {
      ok: false,
      error:
        payload?.error ||
        `Could not read this scan (server answered ${response.status}). Please try again.`,
    };
  }

  return { ok: true, data: payload.data };
}
