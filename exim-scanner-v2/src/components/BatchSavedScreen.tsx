import React from 'react';
import { CheckCircle2, ExternalLink, Files, Plus } from 'lucide-react';
import type { BatchSaveSummary } from '../types/scanner';
import { CARDS_TAB_NAME, DOCUMENTS_TAB_NAME } from '../utils/normalizers';

interface BatchSavedScreenProps {
  summary: BatchSaveSummary;
  onScanAnother: () => void;
  onStartAnotherBatch: () => void;
}

export const BatchSavedScreen: React.FC<BatchSavedScreenProps> = ({
  summary,
  onScanAnother,
  onStartAnotherBatch,
}) => {
  const tabName = summary.mode === 'card' ? CARDS_TAB_NAME : DOCUMENTS_TAB_NAME;

  return (
    <div className="max-w-md mx-auto py-10 space-y-6">
      <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
          <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-navy-950">
            Saved {summary.savedCount} {summary.savedCount === 1 ? 'Scan' : 'Scans'} to Sheet
          </h1>
          <p className="text-sm text-slate-600">
            Added to {summary.sheetTitle} · {tabName} tab
          </p>
          {(summary.skippedCount > 0 || summary.failedCount > 0) && (
            <p className="text-xs text-slate-500 pt-1">
              {summary.skippedCount > 0 && `${summary.skippedCount} skipped`}
              {summary.skippedCount > 0 && summary.failedCount > 0 && ' · '}
              {summary.failedCount > 0 && `${summary.failedCount} failed to upload`}
            </p>
          )}
        </div>

        <div className="text-xs text-slate-500 border-t border-slate-100 pt-3">
          Files archived in Google Drive folder &ldquo;Exim Scanner Photos&rdquo;.
        </div>

        <div className="pt-2 space-y-3">
          <button
            type="button"
            onClick={onStartAnotherBatch}
            className="w-full min-h-[52px] px-5 rounded-xl bg-navy-900 hover:bg-navy-800 active:scale-[0.99] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-all"
          >
            <Files className="w-5 h-5" aria-hidden="true" />
            <span>Scan another batch</span>
          </button>

          <a
            href={summary.sheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[48px] px-5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-navy-900 font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Open sheet</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={onScanAnother}
            className="w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold text-slate-600 hover:text-navy-900 hover:bg-slate-100 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    </div>
  );
};
