# Exim Scanner – v2 changes (12 Dec 2026)

## Faults fixed
1. **Gemini key was open to anyone** – `/api/extract` had no login check. Now every call must carry the
   Google sign-in token; the server checks it with Google (`server-auth.ts`) and can limit access to
   company accounts (`ALLOWED_EMAIL_DOMAINS`). Also a per-user limit (120 reads / 10 min by default).
2. **Phone numbers lost their "+"** – rows were written with `USER_ENTERED`, so `+919876543210` became the
   number `919876543210`, and scanned text starting with `=` could run as a formula. Now `RAW`.
3. **One failed Drive upload cancelled the whole batch** (0 rows saved). Now each file uploads on its own;
   good ones are saved, failed ones stay on screen with the reason and can be retried.
4. **Items showed "saved" even when the Sheet write failed**, and a retry uploaded the photos again.
   Now items are marked saved only after the rows are in the Sheet, and Drive links are reused on retry
   (batch and single scan).
5. **Size limits did not match** – the server accepted 3 × 12 MB files but the body limit was 18 MB, and
   the error came back as HTML (shown as "check your internet"). Limits now fit Cloud Run's 32 MB cap and
   errors come back as clear JSON messages.
6. Every save re-checked tabs/headers (3–5 extra API calls). Now checked once per session.

## New features
- Documents: up to **8 pages/PDFs per scan** (was 3). Batch: up to **30 files** (was 15), 3 read at a time.
- **Stop** button while a batch is reading (files already sent finish; the rest can be retried).
- **CSV download** of the reviewed batch (Excel-safe, Hindi/Odia/Bengali text kept).
- **Paste images** with Ctrl+V / Cmd+V on a computer (single and batch).
- Duplicate files picked twice are skipped automatically.
- Sign-in popup opens automatically when you tap Read without being signed in.
- Phone buzz + tab title shows "(12 ready)" when a batch finishes.
- `GEMINI_MODEL` env var to switch model without editing code.

## New / changed files
- new: `server-auth.ts`, `server-auth.test.ts`, `src/utils/api.ts`, `src/utils/csv.ts`, `src/utils/csv.test.ts`
- changed: `server.ts`, `src/App.tsx`, `src/utils/workspace.ts`, `src/components/CaptureScreen.tsx`,
  `src/components/BatchCaptureScreen.tsx`, `src/components/BatchReviewScreen.tsx`, `package.json`, `.env.example`

## After uploading
- In AI Studio → Settings → Secrets (or Cloud Run env vars) add `ALLOWED_EMAIL_DOMAINS=eximlogistics.in`.
- Staff must sign in with Google before scanning (the app asks automatically).
- Run `npm test` for the unit tests.
