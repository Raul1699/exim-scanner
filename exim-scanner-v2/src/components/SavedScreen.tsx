import React from 'react';
import { CheckCircle2, ExternalLink, Plus } from 'lucide-react';
import type { RecentScanItem } from '../types/scanner';
import { CARDS_TAB_NAME, DOCUMENTS_TAB_NAME } from '../utils/normalizers';

interface SavedScreenProps {
  savedItem: RecentScanItem;
  sheetTitle: string;
  onScanAnother: () => void;
}

export const SavedScreen: React.FC<SavedScreenProps> = ({
  savedItem,
  sheetTitle,
  onScanAnother,
}) => {
  const tabName = savedItem.mode === 'card' ? CARDS_TAB_NAME : DOCUMENTS_TAB_NAME;

  return (
    <div className="max-w-md mx-auto py-10 space-y-6">
      <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
          <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-navy-950">Saved to Sheet</h1>
          <p className="text-base font-semibold text-slate-800">{savedItem.title}</p>
          <p className="text-sm text-slate-600">
            Added to {sheetTitle} · {tabName} tab
          </p>
        </div>

        {savedItem.photoLink && (
          <div className="text-xs text-slate-500 border-t border-slate-100 pt-3">
            Photo archived in Google Drive folder &ldquo;Exim Scanner Photos&rdquo;.
          </div>
        )}

        <div className="pt-2 space-y-3">
          <button
            type="button"
            onClick={onScanAnother}
            className="w-full min-h-[54px] px-5 rounded-xl bg-navy-900 hover:bg-navy-800 active:scale-[0.99] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-all"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>Scan another</span>
          </button>

          <a
            href={savedItem.sheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[50px] px-5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-navy-900 font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Open sheet</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
};
