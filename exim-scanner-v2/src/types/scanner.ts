export type ScanMode = 'card' | 'document';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type DocumentType =
  | 'invoice'
  | 'e_way_bill'
  | 'lorry_receipt'
  | 'delivery_challan'
  | 'weighment_slip'
  | 'purchase_order'
  | 'letter'
  | 'other';

export const DOCUMENT_TYPE_OPTIONS: { value: DocumentType; label: string }[] = [
  { value: 'invoice', label: 'Invoice' },
  { value: 'e_way_bill', label: 'E-Way Bill' },
  { value: 'lorry_receipt', label: 'Lorry Receipt (LR)' },
  { value: 'delivery_challan', label: 'Delivery Challan' },
  { value: 'weighment_slip', label: 'Weighment Slip' },
  { value: 'purchase_order', label: 'Purchase Order' },
  { value: 'letter', label: 'Letter' },
  { value: 'other', label: 'Other Document' },
];

export interface CapturedPhoto {
  id: string;
  name: string;
  mimeType: string;
  /** Pure base64 string without data URL prefix */
  base64: string;
  /** Data URL for rendering previews in <img> */
  dataUrl: string;
}

export interface VisitingCardData {
  name: string;
  designation: string;
  company: string;
  mobile_numbers: string[];
  landline_numbers: string[];
  emails: string[];
  website: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  other_details: string;
  confidence: ConfidenceLevel;
  low_confidence_fields?: string[];
}

export interface DocumentData {
  document_type: DocumentType;
  document_number: string;
  document_date: string; // YYYY-MM-DD or ""
  from_party: string;
  to_party: string;
  vehicle_number: string;
  amount_total: string;
  currency: string;
  key_details: string;
  full_text: string;
  confidence: ConfidenceLevel;
  low_confidence_fields?: string[];
}

export interface ExtractionApiResponse {
  ok: boolean;
  mode: ScanMode;
  data?: VisitingCardData | DocumentData;
  error?: string;
}

export interface SheetConfig {
  sheetId: string;
  sheetTitle: string;
  sheetUrl: string;
}

export interface RecentScanItem {
  id: string;
  mode: ScanMode;
  /** Contact name (or company) for cards; document type / number for documents */
  title: string;
  subtitle: string;
  savedAt: string; // ISO timestamp
  sheetUrl: string;
  photoLink?: string;
}

export interface DuplicateMatch {
  scannedAt: string;
  existingName: string;
  matchedValue: string;
  matchedBy: 'mobile' | 'email';
}

export type BatchItemStatus = 'queued' | 'reading' | 'ready' | 'error' | 'saving' | 'saved';

export interface BatchScanItem {
  id: string;
  file: CapturedPhoto;
  status: BatchItemStatus;
  selected: boolean;
  cardData: VisitingCardData | null;
  documentData: DocumentData | null;
  error: string | null;
  duplicateMatch: DuplicateMatch | null;
  photoLink?: string;
}

export interface BatchSaveSummary {
  mode: ScanMode;
  savedCount: number;
  skippedCount: number;
  failedCount: number;
  sheetUrl: string;
  sheetTitle: string;
}

export type AppScreen =
  | 'home'
  | 'capture'
  | 'reading'
  | 'error'
  | 'review'
  | 'saved'
  | 'batch_capture'
  | 'batch_review'
  | 'batch_saved';
