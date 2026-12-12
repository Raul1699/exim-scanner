import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  normalizeDocumentData,
  normalizeVisitingCardData,
} from './src/utils/normalizers.ts';
import { checkRateLimit, HttpError, REQUIRE_SIGN_IN, verifyGoogleUser } from './server-auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);
// How many files one extraction may contain. A visiting card has at most front/back (+1 spare);
// a document can have several pages photographed separately.
const MAX_FILES_PER_MODE = { card: 3, document: 8 } as const;
const MAX_BASE64_LENGTH = 12 * 1024 * 1024; // ~9MB raw image or PDF per file
// Cloud Run rejects request bodies above 32 MiB, so keep the whole JSON body safely below that.
const MAX_TOTAL_BASE64_LENGTH = 28 * 1024 * 1024;
const JSON_BODY_LIMIT = '30mb';
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

// Shared Gemini client on the server (API key never leaves the server)
function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VISITING_CARD_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    is_valid: {
      type: Type.BOOLEAN,
      description:
        'True if at least one image is a readable visiting card / business card. False if blurry, blank, or not a visiting card.',
    },
    error_message: {
      type: Type.STRING,
      description:
        'If is_valid is false, a short friendly explanation asking the user to retake a clearer photo. Empty string if valid.',
    },
    name: { type: Type.STRING, description: 'Full person name as printed in English letters, or empty string.' },
    designation: { type: Type.STRING, description: 'Job title or role in English, or empty string.' },
    company: { type: Type.STRING, description: 'Company or organization name as printed in English letters, or empty string.' },
    mobile_numbers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Mobile phone numbers normalized to +91XXXXXXXXXX for 10-digit Indian mobiles.',
    },
    landline_numbers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Office/landline/fax phone numbers with STD code if printed.',
    },
    emails: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Email addresses found on the card.',
    },
    website: { type: Type.STRING, description: 'Website URL if printed, or empty string.' },
    address: { type: Type.STRING, description: 'Street / building / locality address in English letters, or empty string.' },
    city: { type: Type.STRING, description: 'City or town name in English, or empty string.' },
    state: { type: Type.STRING, description: 'State name in English, or empty string.' },
    pincode: { type: Type.STRING, description: '6-digit Indian PIN code or postal code, or empty string.' },
    other_details: {
      type: Type.STRING,
      description: 'Useful extra details such as GSTIN, services, branch locations, or PAN if printed. Empty string if none.',
    },
    confidence: {
      type: Type.STRING,
      enum: ['high', 'medium', 'low'],
      description: 'Overall extraction confidence based on photo sharpness and legibility.',
    },
    low_confidence_fields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Exact property names from above (e.g. name, mobile_numbers, emails, address) that are partially blurry, handwritten, or uncertain and need human verification.',
    },
  },
  required: [
    'is_valid',
    'error_message',
    'name',
    'designation',
    'company',
    'mobile_numbers',
    'landline_numbers',
    'emails',
    'website',
    'address',
    'city',
    'state',
    'pincode',
    'other_details',
    'confidence',
    'low_confidence_fields',
  ],
};

const DOCUMENT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    is_valid: {
      type: Type.BOOLEAN,
      description:
        'True if the image(s) show a readable business/logistics paper document. False if unreadable, too blurry, or not a document.',
    },
    error_message: {
      type: Type.STRING,
      description:
        'If is_valid is false, a short friendly explanation asking the user to retake a clearer photo. Empty string if valid.',
    },
    document_type: {
      type: Type.STRING,
      enum: [
        'invoice',
        'e_way_bill',
        'lorry_receipt',
        'delivery_challan',
        'weighment_slip',
        'purchase_order',
        'letter',
        'other',
      ],
      description: 'Classified logistics document type.',
    },
    document_number: {
      type: Type.STRING,
      description: 'Primary reference number (Invoice No, EWB No, LR/CN No, Slip No, PO No, etc.), or empty string.',
    },
    document_date: {
      type: Type.STRING,
      description: 'Document date formatted strictly as YYYY-MM-DD, or empty string if not visible.',
    },
    from_party: {
      type: Type.STRING,
      description: 'Consignor / Seller / Sender / Dispatching party name in English letters, or empty string.',
    },
    to_party: {
      type: Type.STRING,
      description: 'Consignee / Buyer / Receiver party name in English letters, or empty string.',
    },
    vehicle_number: {
      type: Type.STRING,
      description: 'Truck or vehicle registration number (e.g. OD05AB1234) if visible, or empty string.',
    },
    amount_total: {
      type: Type.STRING,
      description: 'Total monetary amount as printed (numeric string, e.g. 48500.00), or empty string.',
    },
    currency: {
      type: Type.STRING,
      description: 'Currency code (e.g. INR, USD) if amount is shown, or empty string.',
    },
    key_details: {
      type: Type.STRING,
      description: 'Concise 2-4 line English summary of goods, weight, origin/destination, and key terms.',
    },
    full_text: {
      type: Type.STRING,
      description: 'All readable text from all attached pages, translated to English where applicable while keeping names/addresses accurate.',
    },
    confidence: {
      type: Type.STRING,
      enum: ['high', 'medium', 'low'],
      description: 'Overall extraction confidence based on photo sharpness and legibility.',
    },
    low_confidence_fields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Exact property names from above (e.g. document_number, document_date, vehicle_number, amount_total) that are smudged, handwritten, or uncertain.',
    },
  },
  required: [
    'is_valid',
    'error_message',
    'document_type',
    'document_number',
    'document_date',
    'from_party',
    'to_party',
    'vehicle_number',
    'amount_total',
    'currency',
    'key_details',
    'full_text',
    'confidence',
    'low_confidence_fields',
  ],
};

const VISITING_CARD_PROMPT = `You are an expert OCR data-entry specialist for an Indian logistics and export-import (Exim) company.
Analyze the attached visiting card photo(s) (there may be front and back sides) and extract all visible details into the strict JSON schema.

CRITICAL RULES:
1. Languages: Cards may be printed in English, Hindi, Odia, or Bengali (or mixed). Translate labels, job designations, and other_details into clear English, while keeping personal names, company names, and addresses in English letters accurately matching what is printed.
2. Never invent or guess missing data. If a field is not visible on the card, return "" (or [] for array fields).
3. Indian Mobile Numbers: Normalize any 10-digit Indian mobile number (starting with 6, 7, 8, or 9, with or without 0/91/+91) into +91XXXXXXXXXX format. Put landline/office/fax numbers in landline_numbers.
4. Combine details across all attached photos (e.g., front and back of the same card) without duplicating values.
5. Quality Check: If the image is severely blurry, unreadable, blank, or clearly NOT a visiting card/contact card (for example a random floor, ceiling, or selfie), set is_valid to false and write a brief, polite error_message asking the staff member to retake a sharper photo of the visiting card.
6. Flag uncertain fields: Add any field name that is partly cut off, faded, handwritten, or hard to read into low_confidence_fields so the staff member knows to double-check it.`;

const DOCUMENT_PROMPT = `You are an expert Indian logistics and Exim document processing specialist.
Analyze the attached paper document photo(s) (1 to 3 pages of the same document).

Step 1: Classify the document into exactly one of:
- invoice
- e_way_bill
- lorry_receipt
- delivery_challan
- weighment_slip
- purchase_order
- letter
- other

Step 2: Extract all structured fields into the strict JSON schema.

CRITICAL RULES:
1. Languages: Documents may be in English, Hindi, Odia, or Bengali (including rubber stamps and handwritten fields). Translate field values and key_details into English, while keeping party names, company names, and addresses in English letters accurately as printed.
2. Never invent or guess missing data. If a field is not visible (e.g., no vehicle number or no total amount on a letter), return "".
3. Dates: Convert document_date to YYYY-MM-DD (for example, 14/08/2026 -> 2026-08-14). Return "" if no date is visible.
4. key_details: Write a practical 2-4 line English summary covering goods description, quantity/weight, origin/destination, or main purpose.
5. full_text: Transcribe all readable text across all pages cleanly.
6. Quality Check: If the photo is too blurry to read, completely dark, or clearly NOT a document/paper/receipt, set is_valid to false and provide a short friendly error_message asking the user to retake a clearer photo.
7. Flag uncertain fields: Add any field name that is smudged, handwritten, or uncertain into low_confidence_fields.`;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/extract', async (req, res) => {
    try {
      const { mode, images } = req.body ?? {};

      if (mode !== 'card' && mode !== 'document') {
        res.status(400).json({
          ok: false,
          mode: 'card',
          error: 'Invalid scan type. Please choose Visiting Card or Document.',
        });
        return;
      }

      // 1) Who is calling? (blocks strangers from using your Gemini key)
      let userKey = req.ip || 'anonymous';
      if (REQUIRE_SIGN_IN) {
        try {
          userKey = await verifyGoogleUser(req.get('authorization'));
        } catch (err) {
          const httpErr = err instanceof HttpError ? err : new HttpError(401, 'Please sign in again.');
          res.status(httpErr.status).json({ ok: false, mode, error: httpErr.message, code: 'AUTH' });
          return;
        }
      }
      try {
        checkRateLimit(userKey);
      } catch (err) {
        const httpErr = err as HttpError;
        res.status(httpErr.status).json({ ok: false, mode, error: httpErr.message });
        return;
      }

      const maxFiles = MAX_FILES_PER_MODE[mode as 'card' | 'document'];
      if (!Array.isArray(images) || images.length === 0 || images.length > maxFiles) {
        res.status(400).json({
          ok: false,
          mode,
          error: `Please attach between 1 and ${maxFiles} photos or PDFs to scan.`,
        });
        return;
      }

      const totalLength = images.reduce(
        (sum: number, img: { data?: unknown }) =>
          sum + (typeof img?.data === 'string' ? img.data.length : 0),
        0
      );
      if (totalLength > MAX_TOTAL_BASE64_LENGTH) {
        res.status(413).json({
          ok: false,
          mode,
          error: 'These files are too large to read together. Remove a page or use smaller PDFs.',
        });
        return;
      }

      const imageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
      for (const img of images) {
        const mimeType = typeof img?.mimeType === 'string' ? img.mimeType.toLowerCase().trim() : '';
        const data = typeof img?.data === 'string' ? img.data.trim() : '';

        if (!ALLOWED_MIME_TYPES.has(mimeType)) {
          res.status(400).json({
            ok: false,
            mode,
            error: 'Unsupported file format. Please use JPEG, PNG, WebP, or PDF files.',
          });
          return;
        }

        if (!data || data.length > MAX_BASE64_LENGTH) {
          res.status(400).json({
            ok: false,
            mode,
            error: 'One of the photos is empty or too large. Please retake the photo.',
          });
          return;
        }

        imageParts.push({
          inlineData: {
            mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
            data,
          },
        });
      }

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          ok: false,
          mode,
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets and try again.',
        });
        return;
      }

      const prompt = mode === 'card' ? VISITING_CARD_PROMPT : DOCUMENT_PROMPT;
      const schema = mode === 'card' ? VISITING_CARD_SCHEMA : DOCUMENT_SCHEMA;

      // Retry transient 429/500/503 upstream errors gracefully with exponential backoff
      const retryDelaysMs = [1000, 2500];
      let response;
      let lastError: unknown;
      for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
        try {
          response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: {
              parts: [...imageParts, { text: prompt }],
            },
            config: {
              responseMimeType: 'application/json',
              responseSchema: schema,
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.LOW,
              },
            },
          });
          lastError = null;
          break;
        } catch (err: unknown) {
          lastError = err;
          const status = (err as { status?: number })?.status;
          const isTransient = status === 429 || status === 500 || status === 503;
          if (!isTransient || attempt === retryDelaysMs.length) {
            throw err;
          }
          await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
        }
      }
      if (lastError || !response) {
        throw lastError ?? new Error('Empty response from Gemini');
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          ok: false,
          mode,
          error: 'Could not read the photo. Please retake it in brighter lighting and try again.',
        });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          ok: false,
          mode,
          error: 'The scan result could not be understood. Please try again with a clearer photo.',
        });
        return;
      }

      if (parsed.is_valid === false) {
        const reason =
          typeof parsed.error_message === 'string' && parsed.error_message.trim()
            ? parsed.error_message.trim()
            : mode === 'card'
              ? 'This photo looks blurry or does not appear to be a visiting card. Please retake it.'
              : 'This photo looks blurry or does not appear to be a readable document. Please retake it.';

        res.status(422).json({
          ok: false,
          mode,
          error: reason,
        });
        return;
      }

      const normalizedData =
        mode === 'card'
          ? normalizeVisitingCardData(parsed)
          : normalizeDocumentData(parsed);

      res.json({
        ok: true,
        mode,
        data: normalizedData,
      });
    } catch (error: unknown) {
      console.error('Gemini extraction error:', error);
      const errObj = error as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' ? errObj.status : 500;
      const msg = String(errObj?.message ?? '');

      if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          ok: false,
          mode: req.body?.mode === 'document' ? 'document' : 'card',
          error: 'Scanner is temporarily busy. Please wait a few seconds and try again.',
        });
        return;
      }

      if (status === 403 || status === 400 || msg.includes('API_KEY_INVALID')) {
        res.status(502).json({
          ok: false,
          mode: req.body?.mode === 'document' ? 'document' : 'card',
          error: 'Unable to reach the reading service. Please verify the API key in Settings > Secrets.',
        });
        return;
      }

      res.status(500).json({
        ok: false,
        mode: req.body?.mode === 'document' ? 'document' : 'card',
        error: 'Something went wrong while reading the photo. Please check your connection and try again.',
      });
    }
  });

  // Body too large / broken JSON: answer in JSON so the app can show a clear message
  // (Express's default is an HTML page, which the app could not parse).
  app.use(
    (
      err: { type?: string; status?: number },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large') {
        res.status(413).json({
          ok: false,
          mode: 'document',
          error: 'These files are too large to send in one go. Remove a page or use smaller PDFs.',
        });
        return;
      }
      if (err?.type === 'entity.parse.failed') {
        res.status(400).json({ ok: false, mode: 'document', error: 'The upload was damaged. Please try again.' });
        return;
      }
      next(err);
    }
  );

  // Mount Vite middleware in development, or serve built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Exim Scanner server listening on http://localhost:${PORT}`);
  });
}

startServer();
