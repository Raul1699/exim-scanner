/**
 * Server-side access control for /api/extract (kept separate from server.ts so it can be unit-tested).
 * Read by server.ts only; never bundled into the browser app.
 */

// ---- Who may use /api/extract ----
// Every request must carry the Google access token the app got at sign-in.
// Optional env vars tighten this further:
//   ALLOWED_EMAIL_DOMAINS=eximlogistics.in,example.com   (only these Google accounts)
//   ALLOWED_EMAILS=someone@gmail.com                     (extra individual accounts)
//   REQUIRE_SIGN_IN=false                                (local testing only)
export const REQUIRE_SIGN_IN = process.env.REQUIRE_SIGN_IN !== 'false';
const ALLOWED_EMAIL_DOMAINS = parseEnvList(process.env.ALLOWED_EMAIL_DOMAINS);
const ALLOWED_EMAILS = parseEnvList(process.env.ALLOWED_EMAILS);
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = Number(process.env.RATE_LIMIT_PER_10_MIN) || 120;

function parseEnvList(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
}

interface VerifiedUser {
  email: string;
  expiresAt: number;
}

const tokenCache = new Map<string, VerifiedUser>();
const requestLog = new Map<string, number[]>();

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

/**
 * Checks the Google access token with Google's tokeninfo endpoint (cached until it expires)
 * and returns the signed-in email. Throws HttpError(401/403) when the caller is not allowed.
 */
export async function verifyGoogleUser(authHeader: string | undefined): Promise<string> {
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    throw new HttpError(401, 'Please sign in with Google before scanning.');
  }

  const now = Date.now();
  const cached = tokenCache.get(token);
  if (cached && cached.expiresAt > now) {
    return cached.email;
  }

  let info: { email?: string; email_verified?: string | boolean; expires_in?: string | number };
  try {
    const resp = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(token)}`
    );
    if (!resp.ok) {
      throw new HttpError(401, 'Your Google sign-in expired. Please sign in again.');
    }
    info = await resp.json();
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(503, 'Could not verify your Google sign-in right now. Please try again.');
  }

  const email = String(info.email ?? '').toLowerCase();
  const verified = info.email_verified === true || info.email_verified === 'true';
  if (!email || !verified) {
    throw new HttpError(401, 'Your Google sign-in is missing a verified email. Please sign in again.');
  }

  const domain = email.split('@')[1] ?? '';
  const restricted = ALLOWED_EMAIL_DOMAINS.length > 0 || ALLOWED_EMAILS.length > 0;
  if (restricted && !ALLOWED_EMAIL_DOMAINS.includes(domain) && !ALLOWED_EMAILS.includes(email)) {
    throw new HttpError(403, `The account ${email} is not allowed to use this scanner.`);
  }

  const expiresInSec = Math.max(0, Number(info.expires_in) || 0);
  tokenCache.set(token, { email, expiresAt: now + Math.min(expiresInSec, 3600) * 1000 });
  // Keep the cache small: drop expired entries.
  if (tokenCache.size > 500) {
    for (const [key, value] of tokenCache) {
      if (value.expiresAt <= now) tokenCache.delete(key);
    }
  }
  return email;
}

/** Simple in-memory sliding-window limit per user, so one account cannot burn the Gemini quota. */
export function checkRateLimit(userKey: string): void {
  const now = Date.now();
  const recent = (requestLog.get(userKey) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    throw new HttpError(429, 'You have scanned a lot in the last few minutes. Please wait a little and try again.');
  }
  recent.push(now);
  requestLog.set(userKey, recent);
}

/** Test helper: forget cached tokens and request history. */
export function resetAuthStateForTests(): void {
  tokenCache.clear();
  requestLog.clear();
}
