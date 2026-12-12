import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  ChevronUp,
  FileText,
  Loader2,
  Maximize2,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  DOCUMENT_TYPE_OPTIONS,
  type BatchScanItem,
  type CapturedPhoto,
  type DocumentData,
  type DocumentType,
  type ScanMode,
  type SheetConfig,
  type VisitingCardData,
} from '../types/scanner';
import { downloadBatchCsv } from '../utils/csv';
import {
  CARDS_TAB_NAME,
  DOCUMENTS_TAB_NAME,
  DRIVE_FOLDER_NAME,
  formatDocumentTypeLabel,
  parseCommaList,
} from '../utils/normalizers';
import { GoogleSignInButton } from './GoogleSignInButton';

interface BatchReviewScreenProps {
  mode: ScanMode;
  items: BatchScanItem[];
  isReadingBatch: boolean;
  hasAccessToken: boolean;
  isSigningIn: boolean;
  sheetConfig: SheetConfig | null;
  isSaving: boolean;
  saveStatusText: string;
  saveError: string | null;
  showConfirmSave: boolean;
  showDuplicateDialog: boolean;
  onToggleSelect: (id: string) => void;
  onSelectAllReady: (selected: boolean) => void;
  onUpdateCard: (id: string, updated: VisitingCardData) => void;
  onUpdateDocument: (id: string, updated: DocumentData) => void;
  onRetryItem: (id: string) => void;
  onRetryAllFailed: () => void;
  /** Stops reading: files already being read finish, the rest stay as "Try again". */
  onCancelReading: () => void;
  onRemoveItem: (id: string) => void;
  onBackToQueue: () => void;
  onSignIn: () => void;
  onOpenSheetSetup: () => void;
  onRequestSave: () => void;
  onConfirmSave: () => void;
  onCancelConfirmSave: () => void;
  onSaveSkippingDuplicates: () => void;
  onSaveAllIncludingDuplicates: () => void;
  onCloseDuplicateDialog: () => void;
}

export const BatchReviewScreen: React.FC<BatchReviewScreenProps> = ({
  mode,
  items,
  isReadingBatch,
  hasAccessToken,
  isSigningIn,
  sheetConfig,
  isSaving,
  saveStatusText,
  saveError,
  showConfirmSave,
  showDuplicateDialog,
  onToggleSelect,
  onSelectAllReady,
  onUpdateCard,
  onUpdateDocument,
  onRetryItem,
  onRetryAllFailed,
  onCancelReading,
  onRemoveItem,
  onBackToQueue,
  onSignIn,
  onOpenSheetSetup,
  onRequestSave,
  onConfirmSave,
  onCancelConfirmSave,
  onSaveSkippingDuplicates,
  onSaveAllIncludingDuplicates,
  onCloseDuplicateDialog,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<CapturedPhoto | null>(null);
  const [stopRequested, setStopRequested] = useState(false);
  useEffect(() => {
    if (!isReadingBatch) setStopRequested(false);
  }, [isReadingBatch]);

  const readyItems = items.filter((item) => item.status === 'ready');
  const errorItems = items.filter((item) => item.status === 'error');
  const completedCount = items.filter(
    (item) => item.status === 'ready' || item.status === 'error' || item.status === 'saved'
  ).length;
  const selectedReadyItems = readyItems.filter((item) => item.selected);
  const allReadySelected =
    readyItems.length > 0 && selectedReadyItems.length === readyItems.length;

  const duplicateItems = selectedReadyItems.filter((item) => item.duplicateMatch !== null);
  const nonDuplicateCount = selectedReadyItems.length - duplicateItems.length;
  const targetTabName = mode === 'card' ? CARDS_TAB_NAME : DOCUMENTS_TAB_NAME;

  const isFieldLowConfidence = (item: BatchScanItem, fieldKey: string, value: string): boolean => {
    const conf = mode === 'card' ? item.cardData?.confidence : item.documentData?.confidence;
    const list =
      mode === 'card'
        ? item.cardData?.low_confidence_fields ?? []
        : item.documentData?.low_confidence_fields ?? [];
    if (list.some((f) => f.toLowerCase() === fieldKey.toLowerCase())) return true;
    if (conf === 'low' && value.trim().length > 0) return true;
    return false;
  };

  const getInputClass = (highlighted: boolean, mono = false) =>
    `w-full min-h-[44px] px-3 py-2 rounded-xl border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
      mono ? 'font-mono tabular-nums' : ''
    } ${
      highlighted
        ? 'bg-amber-50 border-amber-300 focus:border-amber-500 focus:ring-amber-300/40'
        : 'bg-white border-slate-300 focus:border-navy-900 focus:ring-navy-900/15'
    }`;

  const renderFieldLabel = (id: string, label: string, highlighted: boolean) => (
    <div className="flex items-baseline justify-between gap-2 mb-1">
      <label htmlFor={id} className="text-xs font-semibold text-slate-700">
        {label}
      </label>
      {highlighted && <span className="text-[11px] font-semibold text-amber-800">Check this field</span>}
    </div>
  );

  const getItemHeadline = (item: BatchScanItem): { title: string; subtitle: string } => {
    if (mode === 'card' && item.cardData) {
      const title = item.cardData.name || item.cardData.company || item.file.name;
      const parts = [
        item.cardData.company && item.cardData.company !== title ? item.cardData.company : '',
        item.cardData.mobile_numbers[0] || item.cardData.emails[0] || '',
      ].filter(Boolean);
      return {
        title,
        subtitle: parts.join(' · ') || 'Visiting Card',
      };
    }

    if (mode === 'document' && item.documentData) {
      const typeLabel = formatDocumentTypeLabel(item.documentData.document_type);
      const title = item.documentData.document_number
        ? `${typeLabel} · ${item.documentData.document_number}`
        : typeLabel;
      const amount =
        item.documentData.amount_total && item.documentData.currency
          ? `${item.documentData.currency} ${item.documentData.amount_total}`
          : item.documentData.amount_total;
      const parts = [
        item.documentData.from_party || item.documentData.to_party,
        amount,
        item.documentData.document_date,
      ].filter(Boolean);
      return {
        title,
        subtitle: parts.join(' · ') || item.file.name,
      };
    }

    return {
      title: item.file.name,
      subtitle:
        item.status === 'reading'
          ? 'Reading with Gemini...'
          : item.status === 'error'
            ? 'Could not read file'
            : 'Waiting in queue',
    };
  };

  return (
    <div className="max-w-4xl mx-auto pb-28 space-y-5">
      {/* Sub-header */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToQueue}
          disabled={isReadingBatch || isSaving}
          className="min-h-[44px] min-w-[44px] -ml-2 px-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 hover:bg-navy-50 transition-colors disabled:opacity-50"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          <span>Files</span>
        </button>

        <div className="text-right text-xs text-slate-600 tabular-nums">
          <span className="font-semibold text-slate-900">
            {readyItems.length} Ready
          </span>
          {errorItems.length > 0 && (
            <>
              <span aria-hidden="true"> · </span>
              <span className="font-semibold text-amber-800">{errorItems.length} Needs check</span>
            </>
          )}
          <span aria-hidden="true"> · </span>
          <span>Tab: {targetTabName}</span>
        </div>
      </div>

      {/* Title & Live Progress */}
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-navy-950">
          {isReadingBatch
            ? `Reading ${Math.min(completedCount + 1, items.length)} of ${items.length} files...`
            : `Review Batch (${items.length} ${items.length === 1 ? 'File' : 'Files'})`}
        </h1>
        <p className="text-sm text-slate-600">
          Tap <strong className="font-semibold text-slate-800">Edit</strong> on any item to check or fix extracted fields. Only checked items will be saved.
        </p>

        {isReadingBatch && (
          <div className="pt-1 space-y-1.5" role="status" aria-live="polite">
            <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-navy-900 transition-all duration-300"
                style={{
                  width: `${Math.max(8, Math.round((completedCount / Math.max(1, items.length)) * 100))}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500 tabular-nums">
                Completed {completedCount} of {items.length} · Extracting English, Hindi, Odia, or Bengali text
              </p>
              <button
                type="button"
                onClick={() => {
                  setStopRequested(true);
                  onCancelReading();
                }}
                disabled={stopRequested}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors shrink-0 disabled:opacity-60"
              >
                <Square className="w-3 h-3" aria-hidden="true" />
                <span>{stopRequested ? 'Stopping…' : 'Stop'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {saveError && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">
          {saveError}
        </div>
      )}

      {/* Select All / Retry Failed Toolbar */}
      {!isReadingBatch && (readyItems.length > 0 || errorItems.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            {readyItems.length > 0 && (
              <button
                type="button"
                onClick={() => onSelectAllReady(!allReadySelected)}
                className="min-h-[40px] px-2 -ml-2 rounded-lg text-sm font-semibold text-navy-900 hover:bg-navy-50 transition-colors"
              >
                {allReadySelected ? 'Deselect all' : `Select all ready (${readyItems.length})`}
              </button>
            )}
            {errorItems.length > 0 && (
              <button
                type="button"
                disabled={isSaving}
                onClick={onRetryAllFailed}
                className="min-h-[40px] px-3 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold text-amber-900 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry failed ({errorItems.length})</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {readyItems.length > 0 && (
              <span className="text-xs font-medium text-slate-600 tabular-nums">
                {selectedReadyItems.length} selected to save
              </span>
            )}
            {items.some((it) => it.cardData || it.documentData) && (
              <button
                type="button"
                onClick={() => downloadBatchCsv(mode, items)}
                title="Download the extracted rows as a CSV file (opens in Excel / Google Sheets)"
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-navy-50 text-xs font-semibold text-navy-900 inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Batch Items List */}
      <div className="space-y-3" data-testid="batch-review-list">
        {items.map((item, idx) => {
          const isExpanded = expandedId === item.id;
          const isPdf = item.file.mimeType === 'application/pdf';
          const { title, subtitle } = getItemHeadline(item);
          const lowConfList =
            mode === 'card'
              ? item.cardData?.low_confidence_fields ?? []
              : item.documentData?.low_confidence_fields ?? [];
          const conf =
            mode === 'card' ? item.cardData?.confidence : item.documentData?.confidence;
          const needsAttention =
            item.status === 'ready' && (conf === 'low' || lowConfList.length > 0);

          return (
            <div
              key={item.id}
              className={`rounded-2xl border bg-white overflow-hidden transition-colors ${
                item.status === 'error'
                  ? 'border-red-200'
                  : needsAttention
                    ? 'border-amber-300'
                    : 'border-slate-200'
              }`}
            >
              {/* Item Summary Row */}
              <div className="p-3.5 sm:p-4 flex items-start gap-3">
                {/* Selection Checkbox */}
                <div className="pt-0.5">
                  <input
                    type="checkbox"
                    id={`select-item-${item.id}`}
                    checked={item.selected && item.status === 'ready'}
                    disabled={item.status !== 'ready' || isSaving}
                    onChange={() => onToggleSelect(item.id)}
                    aria-label={`Select ${title} to save`}
                    className="w-5 h-5 rounded border-slate-300 accent-navy-900 cursor-pointer disabled:opacity-40"
                  />
                </div>

                {/* Thumbnail */}
                {isPdf ? (
                  <div className="w-16 h-12 rounded-lg bg-navy-50 border border-navy-100 flex flex-col items-center justify-center text-navy-900 shrink-0">
                    <FileText className="w-5 h-5" aria-hidden="true" />
                    <span className="text-[10px] font-bold">PDF</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setZoomPhoto(item.file)}
                    aria-label={`Zoom preview for ${title}`}
                    className="relative w-16 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0 p-0.5 hover:border-navy-700"
                  >
                    <img
                      src={item.file.dataUrl}
                      alt={`Preview ${idx + 1}`}
                      className="max-w-full max-h-full object-contain"
                    />
                    <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded bg-navy-950/70 text-white flex items-center justify-center">
                      <Maximize2 className="w-2.5 h-2.5" aria-hidden="true" />
                    </span>
                  </button>
                )}

                {/* Details */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm sm:text-base font-bold text-slate-900 truncate">
                      {title}
                    </p>
                    {item.status === 'reading' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-navy-900 shrink-0">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>Reading</span>
                      </span>
                    )}
                    {item.status === 'queued' && (
                      <span className="text-xs font-medium text-slate-500 shrink-0">Queued</span>
                    )}
                    {item.status === 'saving' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-navy-900 shrink-0">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>Saving</span>
                      </span>
                    )}
                    {item.status === 'saved' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Saved</span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 truncate">{subtitle}</p>

                  {needsAttention && (
                    <p className="text-xs font-semibold text-amber-800 inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Check yellow fields before saving</span>
                    </p>
                  )}

                  {item.status === 'error' && item.error && (
                    <p className="text-xs text-red-700 leading-relaxed">{item.error}</p>
                  )}
                  {item.status === 'ready' && item.error && (
                    <p role="alert" className="text-xs text-amber-800 leading-relaxed">{item.error}</p>
                  )}

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1.5">
                    {item.status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        aria-expanded={isExpanded}
                        className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-navy-900 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <span>{isExpanded ? 'Hide fields' : 'Edit fields'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    )}

                    {item.status === 'error' && (
                      <button
                        type="button"
                        disabled={isReadingBatch || isSaving}
                        onClick={() => onRetryItem(item.id)}
                        className="min-h-[38px] px-3 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Try again</span>
                      </button>
                    )}

                    {!isReadingBatch && !isSaving && (
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={`Remove ${title} from batch`}
                        className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-slate-500 hover:text-red-700 hover:bg-red-50 inline-flex items-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Inline Expanded Editable Form */}
              {isExpanded && item.status === 'ready' && (
                <div className="border-t border-slate-100 bg-slate-50/70 p-4 space-y-4">
                  {!isPdf && (
                    <button
                      type="button"
                      onClick={() => setZoomPhoto(item.file)}
                      aria-label={`Open full preview of ${title}`}
                      className="w-full h-44 sm:h-52 rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-center relative hover:border-navy-700 transition-colors"
                    >
                      <img
                        src={item.file.dataUrl}
                        alt={`Full preview of ${title}`}
                        className="max-w-full max-h-full object-contain rounded"
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-navy-950/75 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                        <Maximize2 className="w-3 h-3" aria-hidden="true" />
                        <span>Zoom</span>
                      </span>
                    </button>
                  )}

                  {mode === 'card' && item.cardData && (
                    <CardInlineEditor
                      item={item}
                      card={item.cardData}
                      isFieldLowConfidence={(key, val) => isFieldLowConfidence(item, key, val)}
                      getInputClass={getInputClass}
                      renderFieldLabel={renderFieldLabel}
                      onChange={(updated) => onUpdateCard(item.id, updated)}
                    />
                  )}

                  {mode === 'document' && item.documentData && (
                    <DocumentInlineEditor
                      item={item}
                      doc={item.documentData}
                      isFieldLowConfidence={(key, val) => isFieldLowConfidence(item, key, val)}
                      getInputClass={getInputClass}
                      renderFieldLabel={renderFieldLabel}
                      onChange={(updated) => onUpdateDocument(item.id, updated)}
                    />
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => setExpandedId(null)}
                      className="min-h-[40px] px-4 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                    >
                      Done editing
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Sticky Bottom Save Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]">
        <div className="max-w-4xl mx-auto">
          {isReadingBatch ? (
            <button
              type="button"
              disabled
              className="w-full min-h-[48px] px-5 rounded-xl bg-slate-200 text-slate-600 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Reading files ({completedCount}/{items.length})...</span>
            </button>
          ) : !hasAccessToken ? (
            <div className="flex items-center justify-between gap-3">
              <p className="hidden sm:block text-sm text-slate-700 font-medium">
                Sign in with Google to save all selected scans. Your extracted fields are kept.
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
              type="button"
              disabled={selectedReadyItems.length === 0 || isSaving}
              onClick={onRequestSave}
              className="w-full min-h-[48px] px-5 rounded-xl bg-navy-900 hover:bg-navy-800 active:scale-[0.99] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-all disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>{saveStatusText || 'Saving batch...'}</span>
                </>
              ) : (
                <>
                  <Check className="w-5 h-5" aria-hidden="true" />
                  <span>
                    Save Selected ({selectedReadyItems.length}) to Sheet
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Photo Zoom Lightbox */}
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

      {/* Batch Duplicate Warning Dialog */}
      {showDuplicateDialog && duplicateItems.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-dup-title"
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 p-5 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 id="batch-dup-title" className="text-lg font-bold text-navy-950">
                  {duplicateItems.length} duplicate{' '}
                  {duplicateItems.length === 1 ? 'card' : 'cards'} found
                </h2>
                <p className="text-sm text-slate-600">
                  These contacts match an existing mobile number or email:
                </p>
              </div>
            </div>

            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-y-auto max-h-52">
              {duplicateItems.map((item) => (
                <li key={item.id} className="px-3.5 py-2.5 text-sm space-y-0.5">
                  <p className="font-semibold text-slate-900">
                    {item.cardData?.name || item.cardData?.company || item.file.name}
                  </p>
                  <p className="text-xs text-slate-600">
                    Already saved on{' '}
                    <strong className="text-slate-800">{item.duplicateMatch?.scannedAt}</strong> ·{' '}
                    <span className="font-mono">{item.duplicateMatch?.matchedValue}</span>
                  </p>
                </li>
              ))}
            </ul>

            <div className="space-y-2 pt-1">
              {nonDuplicateCount > 0 && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={onSaveSkippingDuplicates}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm transition-colors disabled:opacity-60"
                >
                  Skip duplicates &amp; save new ({nonDuplicateCount})
                </button>
              )}

              <button
                type="button"
                disabled={isSaving}
                onClick={onSaveAllIncludingDuplicates}
                className={`w-full min-h-[48px] px-4 rounded-xl font-semibold text-sm transition-colors disabled:opacity-60 ${
                  nonDuplicateCount > 0
                    ? 'bg-white border border-navy-900 text-navy-900 hover:bg-navy-50'
                    : 'bg-navy-900 hover:bg-navy-800 text-white'
                }`}
              >
                Save all anyway ({selectedReadyItems.length})
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={onCloseDuplicateDialog}
                className="w-full min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Batch Save Confirmation Dialog */}
      {showConfirmSave && sheetConfig && !showDuplicateDialog && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-confirm-title"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 p-5 space-y-4">
            <h2 id="batch-confirm-title" className="text-lg font-bold text-navy-950">
              Confirm Batch Save to Google Sheet
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              This will upload <strong className="text-slate-900">{selectedReadyItems.length}</strong>{' '}
              {selectedReadyItems.length === 1 ? 'file' : 'files'} to Google Drive folder{' '}
              <strong className="text-slate-900">{DRIVE_FOLDER_NAME}</strong> and append{' '}
              <strong className="text-slate-900">{selectedReadyItems.length}</strong> new{' '}
              {selectedReadyItems.length === 1 ? 'row' : 'rows'} to{' '}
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
                  <span>Confirm &amp; Save All</span>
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
    </div>
  );
};

interface CardInlineEditorProps {
  item: BatchScanItem;
  card: VisitingCardData;
  isFieldLowConfidence: (key: string, val: string) => boolean;
  getInputClass: (highlighted: boolean, mono?: boolean) => string;
  renderFieldLabel: (id: string, label: string, highlighted: boolean) => React.ReactNode;
  onChange: (updated: VisitingCardData) => void;
}

const CardInlineEditor: React.FC<CardInlineEditorProps> = ({
  item,
  card,
  isFieldLowConfidence,
  getInputClass,
  renderFieldLabel,
  onChange,
}) => {
  const [mobilesText, setMobilesText] = useState(() => card.mobile_numbers.join(', '));
  const [landlinesText, setLandlinesText] = useState(() => card.landline_numbers.join(', '));
  const [emailsText, setEmailsText] = useState(() => card.emails.join(', '));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          {renderFieldLabel(`b-name-${item.id}`, 'Full Name', isFieldLowConfidence('name', card.name))}
          <input
            id={`b-name-${item.id}`}
            type="text"
            value={card.name}
            onChange={(e) => onChange({ ...card, name: e.target.value })}
            className={getInputClass(isFieldLowConfidence('name', card.name))}
          />
        </div>
        <div>
          {renderFieldLabel(
            `b-desig-${item.id}`,
            'Designation',
            isFieldLowConfidence('designation', card.designation)
          )}
          <input
            id={`b-desig-${item.id}`}
            type="text"
            value={card.designation}
            onChange={(e) => onChange({ ...card, designation: e.target.value })}
            className={getInputClass(isFieldLowConfidence('designation', card.designation))}
          />
        </div>
        <div>
          {renderFieldLabel(`b-comp-${item.id}`, 'Company', isFieldLowConfidence('company', card.company))}
          <input
            id={`b-comp-${item.id}`}
            type="text"
            value={card.company}
            onChange={(e) => onChange({ ...card, company: e.target.value })}
            className={getInputClass(isFieldLowConfidence('company', card.company))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          {renderFieldLabel(
            `b-mob-${item.id}`,
            'Mobile(s)',
            isFieldLowConfidence('mobile_numbers', mobilesText)
          )}
          <input
            id={`b-mob-${item.id}`}
            type="text"
            inputMode="tel"
            value={mobilesText}
            onChange={(e) => {
              setMobilesText(e.target.value);
              onChange({ ...card, mobile_numbers: parseCommaList(e.target.value) });
            }}
            className={getInputClass(isFieldLowConfidence('mobile_numbers', mobilesText), true)}
          />
        </div>
        <div>
          {renderFieldLabel(
            `b-land-${item.id}`,
            'Landline(s)',
            isFieldLowConfidence('landline_numbers', landlinesText)
          )}
          <input
            id={`b-land-${item.id}`}
            type="text"
            inputMode="tel"
            value={landlinesText}
            onChange={(e) => {
              setLandlinesText(e.target.value);
              onChange({ ...card, landline_numbers: parseCommaList(e.target.value) });
            }}
            className={getInputClass(isFieldLowConfidence('landline_numbers', landlinesText), true)}
          />
        </div>
        <div>
          {renderFieldLabel(`b-email-${item.id}`, 'Email(s)', isFieldLowConfidence('emails', emailsText))}
          <input
            id={`b-email-${item.id}`}
            type="text"
            inputMode="email"
            value={emailsText}
            onChange={(e) => {
              setEmailsText(e.target.value);
              onChange({ ...card, emails: parseCommaList(e.target.value) });
            }}
            className={getInputClass(isFieldLowConfidence('emails', emailsText))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          {renderFieldLabel(`b-addr-${item.id}`, 'Address', isFieldLowConfidence('address', card.address))}
          <input
            id={`b-addr-${item.id}`}
            type="text"
            value={card.address}
            onChange={(e) => onChange({ ...card, address: e.target.value })}
            className={getInputClass(isFieldLowConfidence('address', card.address))}
          />
        </div>
        <div>
          {renderFieldLabel(`b-web-${item.id}`, 'Website', isFieldLowConfidence('website', card.website))}
          <input
            id={`b-web-${item.id}`}
            type="text"
            value={card.website}
            onChange={(e) => onChange({ ...card, website: e.target.value })}
            className={getInputClass(isFieldLowConfidence('website', card.website))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          {renderFieldLabel(`b-city-${item.id}`, 'City', isFieldLowConfidence('city', card.city))}
          <input
            id={`b-city-${item.id}`}
            type="text"
            value={card.city}
            onChange={(e) => onChange({ ...card, city: e.target.value })}
            className={getInputClass(isFieldLowConfidence('city', card.city))}
          />
        </div>
        <div>
          {renderFieldLabel(`b-state-${item.id}`, 'State', isFieldLowConfidence('state', card.state))}
          <input
            id={`b-state-${item.id}`}
            type="text"
            value={card.state}
            onChange={(e) => onChange({ ...card, state: e.target.value })}
            className={getInputClass(isFieldLowConfidence('state', card.state))}
          />
        </div>
        <div>
          {renderFieldLabel(`b-pin-${item.id}`, 'Pincode', isFieldLowConfidence('pincode', card.pincode))}
          <input
            id={`b-pin-${item.id}`}
            type="text"
            inputMode="numeric"
            value={card.pincode}
            onChange={(e) => onChange({ ...card, pincode: e.target.value })}
            className={getInputClass(isFieldLowConfidence('pincode', card.pincode), true)}
          />
        </div>
        <div>
          {renderFieldLabel(
            `b-other-${item.id}`,
            'Other Details',
            isFieldLowConfidence('other_details', card.other_details)
          )}
          <input
            id={`b-other-${item.id}`}
            type="text"
            value={card.other_details}
            onChange={(e) => onChange({ ...card, other_details: e.target.value })}
            className={getInputClass(isFieldLowConfidence('other_details', card.other_details))}
          />
        </div>
      </div>
    </div>
  );
};

interface DocumentInlineEditorProps {
  item: BatchScanItem;
  doc: DocumentData;
  isFieldLowConfidence: (key: string, val: string) => boolean;
  getInputClass: (highlighted: boolean, mono?: boolean) => string;
  renderFieldLabel: (id: string, label: string, highlighted: boolean) => React.ReactNode;
  onChange: (updated: DocumentData) => void;
}

const DocumentInlineEditor: React.FC<DocumentInlineEditorProps> = ({
  item,
  doc,
  isFieldLowConfidence,
  getInputClass,
  renderFieldLabel,
  onChange,
}) => {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          {renderFieldLabel(
            `b-dtype-${item.id}`,
            'Document Type',
            isFieldLowConfidence('document_type', doc.document_type)
          )}
          <select
            id={`b-dtype-${item.id}`}
            value={doc.document_type}
            onChange={(e) => onChange({ ...doc, document_type: e.target.value as DocumentType })}
            className={getInputClass(isFieldLowConfidence('document_type', doc.document_type))}
          >
            {DOCUMENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          {renderFieldLabel(
            `b-dnum-${item.id}`,
            'Document Number',
            isFieldLowConfidence('document_number', doc.document_number)
          )}
          <input
            id={`b-dnum-${item.id}`}
            type="text"
            value={doc.document_number}
            onChange={(e) => onChange({ ...doc, document_number: e.target.value })}
            className={getInputClass(isFieldLowConfidence('document_number', doc.document_number), true)}
          />
        </div>
        <div>
          {renderFieldLabel(
            `b-ddate-${item.id}`,
            'Document Date (YYYY-MM-DD)',
            isFieldLowConfidence('document_date', doc.document_date)
          )}
          <input
            id={`b-ddate-${item.id}`}
            type="text"
            value={doc.document_date}
            onChange={(e) => onChange({ ...doc, document_date: e.target.value })}
            className={getInputClass(isFieldLowConfidence('document_date', doc.document_date), true)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          {renderFieldLabel(`b-from-${item.id}`, 'From Party', isFieldLowConfidence('from_party', doc.from_party))}
          <input
            id={`b-from-${item.id}`}
            type="text"
            value={doc.from_party}
            onChange={(e) => onChange({ ...doc, from_party: e.target.value })}
            className={getInputClass(isFieldLowConfidence('from_party', doc.from_party))}
          />
        </div>
        <div>
          {renderFieldLabel(`b-to-${item.id}`, 'To Party', isFieldLowConfidence('to_party', doc.to_party))}
          <input
            id={`b-to-${item.id}`}
            type="text"
            value={doc.to_party}
            onChange={(e) => onChange({ ...doc, to_party: e.target.value })}
            className={getInputClass(isFieldLowConfidence('to_party', doc.to_party))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          {renderFieldLabel(
            `b-veh-${item.id}`,
            'Vehicle Number',
            isFieldLowConfidence('vehicle_number', doc.vehicle_number)
          )}
          <input
            id={`b-veh-${item.id}`}
            type="text"
            value={doc.vehicle_number}
            onChange={(e) => onChange({ ...doc, vehicle_number: e.target.value.toUpperCase() })}
            className={getInputClass(isFieldLowConfidence('vehicle_number', doc.vehicle_number), true)}
          />
        </div>
        <div>
          {renderFieldLabel(
            `b-amt-${item.id}`,
            'Amount Total',
            isFieldLowConfidence('amount_total', doc.amount_total)
          )}
          <input
            id={`b-amt-${item.id}`}
            type="text"
            inputMode="decimal"
            value={doc.amount_total}
            onChange={(e) => onChange({ ...doc, amount_total: e.target.value })}
            className={getInputClass(isFieldLowConfidence('amount_total', doc.amount_total), true)}
          />
        </div>
        <div>
          {renderFieldLabel(`b-cur-${item.id}`, 'Currency', isFieldLowConfidence('currency', doc.currency))}
          <input
            id={`b-cur-${item.id}`}
            type="text"
            value={doc.currency}
            onChange={(e) => onChange({ ...doc, currency: e.target.value.toUpperCase() })}
            className={getInputClass(isFieldLowConfidence('currency', doc.currency), true)}
          />
        </div>
      </div>

      <div>
        {renderFieldLabel(
          `b-sum-${item.id}`,
          'Key Details (English Summary)',
          isFieldLowConfidence('key_details', doc.key_details)
        )}
        <textarea
          id={`b-sum-${item.id}`}
          rows={2}
          value={doc.key_details}
          onChange={(e) => onChange({ ...doc, key_details: e.target.value })}
          className={`${getInputClass(isFieldLowConfidence('key_details', doc.key_details))} min-h-[68px]`}
        />
      </div>

      <div>
        {renderFieldLabel(`b-full-${item.id}`, 'Full Text', isFieldLowConfidence('full_text', doc.full_text))}
        <textarea
          id={`b-full-${item.id}`}
          rows={3}
          value={doc.full_text}
          onChange={(e) => onChange({ ...doc, full_text: e.target.value })}
          className={`${getInputClass(isFieldLowConfidence('full_text', doc.full_text))} min-h-[84px]`}
        />
      </div>
    </div>
  );
};
