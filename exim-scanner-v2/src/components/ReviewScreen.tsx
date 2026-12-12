import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  FileText,
  Loader2,
  Maximize2,
  X,
} from 'lucide-react';
import {
  DOCUMENT_TYPE_OPTIONS,
  type CapturedPhoto,
  type DocumentData,
  type DocumentType,
  type DuplicateMatch,
  type ScanMode,
  type SheetConfig,
  type VisitingCardData,
} from '../types/scanner';
import {
  CARDS_TAB_NAME,
  DOCUMENTS_TAB_NAME,
  DRIVE_FOLDER_NAME,
  normalizeDocumentDate,
  normalizeIndianMobile,
  parseCommaList,
} from '../utils/normalizers';
import { GoogleSignInButton } from './GoogleSignInButton';

interface ReviewScreenProps {
  mode: ScanMode;
  photos: CapturedPhoto[];
  cardData: VisitingCardData | null;
  documentData: DocumentData | null;
  hasAccessToken: boolean;
  isSigningIn: boolean;
  sheetConfig: SheetConfig | null;
  isSaving: boolean;
  saveStatusText: string;
  saveError: string | null;
  duplicateMatch: DuplicateMatch | null;
  showConfirmSave: boolean;
  onChangeCard: (updated: VisitingCardData) => void;
  onChangeDocument: (updated: DocumentData) => void;
  onBackToCapture: () => void;
  onSignIn: () => void;
  onOpenSheetSetup: () => void;
  onRequestSave: () => void;
  onConfirmSave: () => void;
  onCancelConfirmSave: () => void;
  onSaveDuplicateAnyway: () => void;
  onSkipDuplicate: () => void;
}

export const ReviewScreen: React.FC<ReviewScreenProps> = ({
  mode,
  photos,
  cardData,
  documentData,
  hasAccessToken,
  isSigningIn,
  sheetConfig,
  isSaving,
  saveStatusText,
  saveError,
  duplicateMatch,
  showConfirmSave,
  onChangeCard,
  onChangeDocument,
  onBackToCapture,
  onSignIn,
  onOpenSheetSetup,
  onRequestSave,
  onConfirmSave,
  onCancelConfirmSave,
  onSaveDuplicateAnyway,
  onSkipDuplicate,
}) => {
  const [zoomPhoto, setZoomPhoto] = useState<CapturedPhoto | null>(null);
  const [mobilesText, setMobilesText] = useState(() => cardData?.mobile_numbers.join(', ') ?? '');
  const [landlinesText, setLandlinesText] = useState(() => cardData?.landline_numbers.join(', ') ?? '');
  const [emailsText, setEmailsText] = useState(() => cardData?.emails.join(', ') ?? '');
  const [formValidationError, setFormValidationError] = useState<string | null>(null);

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    setFormValidationError(null);

    if (mode === 'card' && cardData) {
      const normalizedMobiles = parseCommaList(mobilesText).map(normalizeIndianMobile).filter(Boolean);
      const cleanedEmails = parseCommaList(emailsText).map((em) => em.toLowerCase());
      const hasAnyIdentity =
        cardData.name.trim().length > 0 ||
        cardData.company.trim().length > 0 ||
        normalizedMobiles.length > 0 ||
        cleanedEmails.length > 0;
      if (!hasAnyIdentity) {
        setFormValidationError(
          'Please enter at least a name, company, mobile number, or email before saving.'
        );
        return;
      }
      setMobilesText(normalizedMobiles.join(', '));
      onChangeCard({
        ...cardData,
        mobile_numbers: normalizedMobiles,
        emails: cleanedEmails,
      });
    } else if (mode === 'document' && documentData) {
      const hasAnyDocData =
        documentData.document_number.trim().length > 0 ||
        documentData.from_party.trim().length > 0 ||
        documentData.to_party.trim().length > 0 ||
        documentData.key_details.trim().length > 0 ||
        documentData.full_text.trim().length > 0;
      if (!hasAnyDocData) {
        setFormValidationError(
          'Please enter at least a document number, party name, or summary before saving.'
        );
        return;
      }
      const normalizedDate = normalizeDocumentDate(documentData.document_date);
      if (normalizedDate !== documentData.document_date) {
        onChangeDocument({ ...documentData, document_date: normalizedDate });
      }
    }

    onRequestSave();
  };

  const confidence = mode === 'card' ? cardData?.confidence ?? 'medium' : documentData?.confidence ?? 'medium';
  const lowConfidenceSet = useMemo(() => {
    const list =
      mode === 'card'
        ? cardData?.low_confidence_fields ?? []
        : documentData?.low_confidence_fields ?? [];
    return new Set(list.map((f) => f.toLowerCase()));
  }, [mode, cardData?.low_confidence_fields, documentData?.low_confidence_fields]);

  // Highlight fields flagged by Gemini, OR highlight populated/key fields if overall confidence is low
  const isFieldLowConfidence = (fieldKey: string, value: string): boolean => {
    if (lowConfidenceSet.has(fieldKey.toLowerCase())) {
      return true;
    }
    if (confidence === 'low' && value.trim().length > 0) {
      return true;
    }
    return false;
  };

  const getInputClass = (highlighted: boolean, mono = false) =>
    `w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
      mono ? 'font-mono tabular-nums text-[15px]' : ''
    } ${
      highlighted
        ? 'bg-amber-50 border-amber-300 focus:border-amber-500 focus:ring-amber-300/40'
        : 'bg-white border-slate-300 focus:border-navy-900 focus:ring-navy-900/15'
    }`;

  const renderLabel = (id: string, label: string, highlighted: boolean, hint?: string) => (
    <div className="flex items-baseline justify-between gap-2 mb-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-slate-800">
        {label}
      </label>
      {highlighted ? (
        <span className="text-xs font-semibold text-amber-800">Check this field</span>
      ) : hint ? (
        <span className="text-xs text-slate-500">{hint}</span>
      ) : null}
    </div>
  );

  const targetTabName = mode === 'card' ? CARDS_TAB_NAME : DOCUMENTS_TAB_NAME;
  const hasAnyLowConfidence = confidence === 'low' || lowConfidenceSet.size > 0;

  return (
    <div className="pb-28">
      {/* Sub-header */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={onBackToCapture}
          disabled={isSaving}
          className="min-h-[44px] min-w-[44px] -ml-2 px-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 hover:bg-navy-50 transition-colors disabled:opacity-50"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          <span>Photos</span>
        </button>
        <div className="text-right text-xs text-slate-600">
          <span className="font-semibold text-slate-900 capitalize">Confidence: {confidence}</span>
          <span aria-hidden="true"> · </span>
          <span>Tab: {targetTabName}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Photo Reference Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-3">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Scanned {photos.length === 1 ? 'Photo' : `Photos (${photos.length})`}
              </h2>
              <span className="text-xs text-slate-500">Tap photo to zoom</span>
            </div>

            <div className={`grid gap-2.5 ${photos.length === 1 ? 'grid-cols-1' : 'grid-cols-3 lg:grid-cols-2'}`}>
              {photos.map((photo, idx) =>
                photo.mimeType === 'application/pdf' ? (
                  <div
                    key={photo.id}
                    className={`rounded-xl border border-navy-100 bg-navy-50 flex flex-col items-center justify-center gap-1.5 text-navy-900 p-4 ${
                      photos.length === 1 ? 'h-44' : 'aspect-[4/3]'
                    }`}
                  >
                    <FileText className="w-8 h-8" aria-hidden="true" />
                    <span className="text-xs font-semibold truncate max-w-full px-2">
                      {photo.name}
                    </span>
                  </div>
                ) : (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setZoomPhoto(photo)}
                    aria-label={`Zoom scanned photo ${idx + 1}`}
                    className={`group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-900 ${
                      photos.length === 1 ? 'h-48 sm:h-60 lg:h-72 p-2' : 'aspect-[4/3] p-1'
                    }`}
                  >
                    <img
                      src={photo.dataUrl}
                      alt={`Scanned photo ${idx + 1}`}
                      className="max-w-full max-h-full object-contain rounded-md"
                    />
                    <span className="absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-navy-950/75 text-white flex items-center justify-center">
                      <Maximize2 className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </button>
                )
              )}
            </div>
          </div>

          {hasAnyLowConfidence && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Fields highlighted in light yellow had lower reading clarity. Please verify them before saving.
              </span>
            </div>
          )}
        </div>

        {/* Editable Form Column */}
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-navy-950">
              {mode === 'card' ? 'Review Visiting Card' : 'Review Document'}
            </h1>
            <p className="text-sm text-slate-600">
              Fix any detail below, then press Save to Sheet. Nothing is saved until you confirm.
            </p>
          </div>

          {(formValidationError || saveError) && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
            >
              {formValidationError || saveError}
            </div>
          )}

          {/* Visiting Card Form */}
          {mode === 'card' && cardData && (
            <form
              id="review-form"
              onSubmit={handleSubmitReview}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
            >
              <div>
                {renderLabel('card-name', 'Full Name', isFieldLowConfidence('name', cardData.name))}
                <input
                  id="card-name"
                  type="text"
                  value={cardData.name}
                  onChange={(e) => onChangeCard({ ...cardData, name: e.target.value })}
                  placeholder="Person name"
                  className={getInputClass(isFieldLowConfidence('name', cardData.name))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  {renderLabel(
                    'card-designation',
                    'Designation',
                    isFieldLowConfidence('designation', cardData.designation)
                  )}
                  <input
                    id="card-designation"
                    type="text"
                    value={cardData.designation}
                    onChange={(e) => onChangeCard({ ...cardData, designation: e.target.value })}
                    placeholder="Role / title"
                    className={getInputClass(isFieldLowConfidence('designation', cardData.designation))}
                  />
                </div>

                <div>
                  {renderLabel('card-company', 'Company', isFieldLowConfidence('company', cardData.company))}
                  <input
                    id="card-company"
                    type="text"
                    value={cardData.company}
                    onChange={(e) => onChangeCard({ ...cardData, company: e.target.value })}
                    placeholder="Company name"
                    className={getInputClass(isFieldLowConfidence('company', cardData.company))}
                  />
                </div>
              </div>

              <div>
                {renderLabel(
                  'card-mobile',
                  'Mobile Number(s)',
                  isFieldLowConfidence('mobile_numbers', mobilesText),
                  'Separate multiple with commas'
                )}
                <input
                  id="card-mobile"
                  type="text"
                  inputMode="tel"
                  value={mobilesText}
                  onChange={(e) => {
                    setMobilesText(e.target.value);
                    setFormValidationError(null);
                    onChangeCard({ ...cardData, mobile_numbers: parseCommaList(e.target.value) });
                  }}
                  onBlur={() => {
                    const normalized = parseCommaList(mobilesText).map(normalizeIndianMobile).filter(Boolean);
                    setMobilesText(normalized.join(', '));
                    onChangeCard({ ...cardData, mobile_numbers: normalized });
                  }}
                  placeholder="+919876543210"
                  className={getInputClass(isFieldLowConfidence('mobile_numbers', mobilesText), true)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  {renderLabel(
                    'card-landline',
                    'Landline Number(s)',
                    isFieldLowConfidence('landline_numbers', landlinesText)
                  )}
                  <input
                    id="card-landline"
                    type="text"
                    inputMode="tel"
                    value={landlinesText}
                    onChange={(e) => {
                      setLandlinesText(e.target.value);
                      onChangeCard({ ...cardData, landline_numbers: parseCommaList(e.target.value) });
                    }}
                    placeholder="033-22481234"
                    className={getInputClass(isFieldLowConfidence('landline_numbers', landlinesText), true)}
                  />
                </div>

                <div>
                  {renderLabel(
                    'card-email',
                    'Email(s)',
                    isFieldLowConfidence('emails', emailsText),
                    'Comma-separated'
                  )}
                  <input
                    id="card-email"
                    type="text"
                    inputMode="email"
                    value={emailsText}
                    onChange={(e) => {
                      setEmailsText(e.target.value);
                      onChangeCard({ ...cardData, emails: parseCommaList(e.target.value) });
                    }}
                    placeholder="name@company.in"
                    className={getInputClass(isFieldLowConfidence('emails', emailsText))}
                  />
                </div>
              </div>

              <div>
                {renderLabel('card-website', 'Website', isFieldLowConfidence('website', cardData.website))}
                <input
                  id="card-website"
                  type="text"
                  value={cardData.website}
                  onChange={(e) => onChangeCard({ ...cardData, website: e.target.value })}
                  placeholder="www.company.in"
                  className={getInputClass(isFieldLowConfidence('website', cardData.website))}
                />
              </div>

              <div>
                {renderLabel('card-address', 'Address', isFieldLowConfidence('address', cardData.address))}
                <textarea
                  id="card-address"
                  rows={2}
                  value={cardData.address}
                  onChange={(e) => onChangeCard({ ...cardData, address: e.target.value })}
                  placeholder="Street, building, area"
                  className={`${getInputClass(isFieldLowConfidence('address', cardData.address))} min-h-[76px]`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  {renderLabel('card-city', 'City', isFieldLowConfidence('city', cardData.city))}
                  <input
                    id="card-city"
                    type="text"
                    value={cardData.city}
                    onChange={(e) => onChangeCard({ ...cardData, city: e.target.value })}
                    placeholder="City"
                    className={getInputClass(isFieldLowConfidence('city', cardData.city))}
                  />
                </div>

                <div>
                  {renderLabel('card-state', 'State', isFieldLowConfidence('state', cardData.state))}
                  <input
                    id="card-state"
                    type="text"
                    value={cardData.state}
                    onChange={(e) => onChangeCard({ ...cardData, state: e.target.value })}
                    placeholder="State"
                    className={getInputClass(isFieldLowConfidence('state', cardData.state))}
                  />
                </div>

                <div>
                  {renderLabel('card-pincode', 'Pincode', isFieldLowConfidence('pincode', cardData.pincode))}
                  <input
                    id="card-pincode"
                    type="text"
                    inputMode="numeric"
                    value={cardData.pincode}
                    onChange={(e) => onChangeCard({ ...cardData, pincode: e.target.value })}
                    placeholder="754142"
                    className={getInputClass(isFieldLowConfidence('pincode', cardData.pincode), true)}
                  />
                </div>
              </div>

              <div>
                {renderLabel(
                  'card-other',
                  'Other Details',
                  isFieldLowConfidence('other_details', cardData.other_details),
                  'GSTIN, branches, notes'
                )}
                <textarea
                  id="card-other"
                  rows={2}
                  value={cardData.other_details}
                  onChange={(e) => onChangeCard({ ...cardData, other_details: e.target.value })}
                  placeholder="Additional notes printed on card"
                  className={`${getInputClass(isFieldLowConfidence('other_details', cardData.other_details))} min-h-[72px]`}
                />
              </div>
            </form>
          )}

          {/* Document Form */}
          {mode === 'document' && documentData && (
            <form
              id="review-form"
              onSubmit={handleSubmitReview}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  {renderLabel(
                    'doc-type',
                    'Document Type',
                    isFieldLowConfidence('document_type', documentData.document_type)
                  )}
                  <select
                    id="doc-type"
                    value={documentData.document_type}
                    onChange={(e) =>
                      onChangeDocument({
                        ...documentData,
                        document_type: e.target.value as DocumentType,
                      })
                    }
                    className={getInputClass(
                      isFieldLowConfidence('document_type', documentData.document_type)
                    )}
                  >
                    {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  {renderLabel(
                    'doc-number',
                    'Document Number',
                    isFieldLowConfidence('document_number', documentData.document_number)
                  )}
                  <input
                    id="doc-number"
                    type="text"
                    value={documentData.document_number}
                    onChange={(e) =>
                      onChangeDocument({ ...documentData, document_number: e.target.value })
                    }
                    placeholder="Invoice / LR / EWB number"
                    className={getInputClass(
                      isFieldLowConfidence('document_number', documentData.document_number),
                      true
                    )}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  {renderLabel(
                    'doc-date',
                    'Document Date',
                    isFieldLowConfidence('document_date', documentData.document_date),
                    'YYYY-MM-DD'
                  )}
                  <input
                    id="doc-date"
                    type="text"
                    value={documentData.document_date}
                    onChange={(e) =>
                      onChangeDocument({ ...documentData, document_date: e.target.value })
                    }
                    onBlur={() =>
                      onChangeDocument({
                        ...documentData,
                        document_date: normalizeDocumentDate(documentData.document_date),
                      })
                    }
                    placeholder="2026-12-10"
                    className={getInputClass(
                      isFieldLowConfidence('document_date', documentData.document_date),
                      true
                    )}
                  />
                </div>

                <div>
                  {renderLabel(
                    'doc-vehicle',
                    'Vehicle Number',
                    isFieldLowConfidence('vehicle_number', documentData.vehicle_number)
                  )}
                  <input
                    id="doc-vehicle"
                    type="text"
                    value={documentData.vehicle_number}
                    onChange={(e) =>
                      onChangeDocument({
                        ...documentData,
                        vehicle_number: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="OD05AB1234"
                    className={getInputClass(
                      isFieldLowConfidence('vehicle_number', documentData.vehicle_number),
                      true
                    )}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  {renderLabel(
                    'doc-from',
                    'From Party (Consignor)',
                    isFieldLowConfidence('from_party', documentData.from_party)
                  )}
                  <input
                    id="doc-from"
                    type="text"
                    value={documentData.from_party}
                    onChange={(e) =>
                      onChangeDocument({ ...documentData, from_party: e.target.value })
                    }
                    placeholder="Sender / Seller"
                    className={getInputClass(
                      isFieldLowConfidence('from_party', documentData.from_party)
                    )}
                  />
                </div>

                <div>
                  {renderLabel(
                    'doc-to',
                    'To Party (Consignee)',
                    isFieldLowConfidence('to_party', documentData.to_party)
                  )}
                  <input
                    id="doc-to"
                    type="text"
                    value={documentData.to_party}
                    onChange={(e) =>
                      onChangeDocument({ ...documentData, to_party: e.target.value })
                    }
                    placeholder="Receiver / Buyer"
                    className={getInputClass(
                      isFieldLowConfidence('to_party', documentData.to_party)
                    )}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  {renderLabel(
                    'doc-amount',
                    'Total Amount',
                    isFieldLowConfidence('amount_total', documentData.amount_total)
                  )}
                  <input
                    id="doc-amount"
                    type="text"
                    inputMode="decimal"
                    value={documentData.amount_total}
                    onChange={(e) =>
                      onChangeDocument({ ...documentData, amount_total: e.target.value })
                    }
                    placeholder="48500.00"
                    className={getInputClass(
                      isFieldLowConfidence('amount_total', documentData.amount_total),
                      true
                    )}
                  />
                </div>

                <div>
                  {renderLabel(
                    'doc-currency',
                    'Currency',
                    isFieldLowConfidence('currency', documentData.currency)
                  )}
                  <input
                    id="doc-currency"
                    type="text"
                    value={documentData.currency}
                    onChange={(e) =>
                      onChangeDocument({
                        ...documentData,
                        currency: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="INR"
                    className={getInputClass(
                      isFieldLowConfidence('currency', documentData.currency),
                      true
                    )}
                  />
                </div>
              </div>

              <div>
                {renderLabel(
                  'doc-summary',
                  'Key Details (English Summary)',
                  isFieldLowConfidence('key_details', documentData.key_details)
                )}
                <textarea
                  id="doc-summary"
                  rows={3}
                  value={documentData.key_details}
                  onChange={(e) =>
                    onChangeDocument({ ...documentData, key_details: e.target.value })
                  }
                  placeholder="2-4 line summary of goods, route, and weight"
                  className={`${getInputClass(
                    isFieldLowConfidence('key_details', documentData.key_details)
                  )} min-h-[96px]`}
                />
              </div>

              <div>
                {renderLabel(
                  'doc-fulltext',
                  'Full Extracted Text',
                  isFieldLowConfidence('full_text', documentData.full_text)
                )}
                <textarea
                  id="doc-fulltext"
                  rows={5}
                  value={documentData.full_text}
                  onChange={(e) =>
                    onChangeDocument({ ...documentData, full_text: e.target.value })
                  }
                  placeholder="All readable text from the document"
                  className={`${getInputClass(
                    isFieldLowConfidence('full_text', documentData.full_text)
                  )} min-h-[120px] text-sm`}
                />
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Sticky Bottom Save Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]">
        <div className="max-w-5xl mx-auto">
          {!hasAccessToken ? (
            <div className="flex items-center justify-between gap-3">
              <p className="hidden sm:block text-sm text-slate-700 font-medium">
                Sign in with Google to save this scan to Google Sheets &amp; Drive. Your edits are kept.
              </p>
              <div className="w-full sm:w-auto">
                <GoogleSignInButton
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  label="Sign in with Google to Save"
                  fullWidth
                />
              </div>
            </div>
          ) : !sheetConfig ? (
            <button
              type="button"
              onClick={onOpenSheetSetup}
              className="w-full min-h-[48px] px-5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-bold text-base transition-colors"
            >
              Choose Google Sheet to Save
            </button>
          ) : (
            <button
              type="submit"
              form="review-form"
              disabled={isSaving}
              className="w-full min-h-[48px] px-5 rounded-xl bg-navy-900 hover:bg-navy-800 active:scale-[0.99] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-all disabled:opacity-70"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>{saveStatusText || 'Saving to Sheet...'}</span>
                </>
              ) : (
                <>
                  <Check className="w-5 h-5" aria-hidden="true" />
                  <span>Save to Sheet</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Fullscreen Photo Lightbox */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged scanned photo"
        >
          <div className="flex justify-end mb-2">
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              aria-label="Close zoomed photo"
              className="min-w-[48px] min-h-[48px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center overflow-auto">
            <img
              src={zoomPhoto.dataUrl}
              alt="Enlarged scan preview"
              className="max-w-full max-h-full object-contain rounded-xl"
            />
          </div>
        </div>
      )}

      {/* Explicit Save Confirmation Modal */}
      {showConfirmSave && sheetConfig && !duplicateMatch && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-save-title"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 p-5 space-y-4">
            <h2 id="confirm-save-title" className="text-lg font-bold text-navy-950">
              Confirm Save to Google Sheet
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              This will upload <strong className="text-slate-900">{photos.length}</strong>{' '}
              {photos.length === 1 ? 'photo' : 'photos'} to Google Drive folder{' '}
              <strong className="text-slate-900">{DRIVE_FOLDER_NAME}</strong> and append 1 new row to{' '}
              <strong className="text-slate-900">
                {sheetConfig.sheetTitle} ({targetTabName})
              </strong>
              .
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={onConfirmSave}
                disabled={isSaving}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{saveStatusText || 'Saving...'}</span>
                  </>
                ) : (
                  <span>Confirm &amp; Save</span>
                )}
              </button>
              <button
                type="button"
                onClick={onCancelConfirmSave}
                disabled={isSaving}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Card Modal */}
      {duplicateMatch && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="duplicate-dialog-title"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 id="duplicate-dialog-title" className="text-lg font-bold text-navy-950">
                  Already saved on {duplicateMatch.scannedAt}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  A card for <strong className="text-slate-900">{duplicateMatch.existingName}</strong> already
                  exists with the same {duplicateMatch.matchedBy}{' '}
                  <span className="font-mono text-slate-900">{duplicateMatch.matchedValue}</span>.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={onSaveDuplicateAnyway}
                disabled={isSaving}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                Save anyway
              </button>
              <button
                type="button"
                onClick={onSkipDuplicate}
                disabled={isSaving}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors disabled:opacity-60"
              >
                Skip
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
