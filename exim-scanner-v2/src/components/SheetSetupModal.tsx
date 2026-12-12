import React, { useState } from 'react';
import { ExternalLink, FileSpreadsheet, Loader2, Plus, X } from 'lucide-react';
import type { SheetConfig } from '../types/scanner';
import { DEFAULT_SHEET_TITLE, parseSheetIdFromInput } from '../utils/normalizers';

interface SheetSetupModalProps {
  isOpen: boolean;
  currentConfig: SheetConfig | null;
  isBusy: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onCreateNewSheet: () => Promise<void>;
  onConnectUrl: (sheetId: string) => Promise<void>;
}

/**
 * Lets staff either create a new "Exim Scanner Data" Google Sheet or paste an
 * existing Google Sheet URL. Remembers the Sheet ID for future scans.
 */
export const SheetSetupModal: React.FC<SheetSetupModalProps> = ({
  isOpen,
  currentConfig,
  isBusy,
  errorMessage,
  onClose,
  onCreateNewSheet,
  onConnectUrl,
}) => {
  const [sheetInput, setSheetInput] = useState(currentConfig?.sheetUrl ?? '');
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const parsedId = parseSheetIdFromInput(sheetInput);
    if (!parsedId) {
      setValidationError(
        'Please paste a valid Google Sheets URL (https://docs.google.com/spreadsheets/d/...) or Sheet ID.'
      );
      return;
    }
    await onConnectUrl(parsedId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-setup-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-navy-900 shrink-0" aria-hidden="true" />
            <h2 id="sheet-setup-title" className="text-lg font-bold text-slate-900">
              Connect Google Sheet
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sheet setup"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {currentConfig && (
            <div className="rounded-xl bg-navy-50 border border-navy-100 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-600">Currently connected</p>
                <p className="text-sm font-semibold text-navy-900 truncate mt-0.5">
                  {currentConfig.sheetTitle}
                </p>
              </div>
              <a
                href={currentConfig.sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3.5 rounded-lg text-sm font-medium text-navy-900 hover:bg-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Open</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          )}

          {/* Option 1: Create new sheet */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900">Option 1: Create a new sheet</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Creates a spreadsheet named <strong className="font-semibold text-slate-900">{DEFAULT_SHEET_TITLE}</strong> in
              your Google Drive with <strong className="font-semibold text-slate-900">Cards</strong> and{' '}
              <strong className="font-semibold text-slate-900">Documents</strong> tabs and headers ready to use.
            </p>
            <button
              type="button"
              disabled={isBusy}
              onClick={onCreateNewSheet}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.99] disabled:opacity-60"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Setting up sheet...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Create &ldquo;{DEFAULT_SHEET_TITLE}&rdquo;</span>
                </>
              )}
            </button>
          </div>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="px-3 text-xs font-medium text-slate-500">or use an existing sheet</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {/* Option 2: Paste existing URL */}
          <form onSubmit={handleConnectSubmit} className="space-y-3">
            <div>
              <label htmlFor="sheet-url-input" className="block text-sm font-semibold text-slate-900 mb-1.5">
                Option 2: Paste Google Sheet URL
              </label>
              <input
                id="sheet-url-input"
                type="text"
                value={sheetInput}
                onChange={(e) => {
                  setSheetInput(e.target.value);
                  setValidationError(null);
                }}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                autoComplete="off"
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-900"
              />
              <p className="text-xs text-slate-500 mt-1.5">
                Missing Cards or Documents tabs and header rows will be added automatically.
              </p>
            </div>

            {(validationError || errorMessage) && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800"
              >
                {validationError || errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-white border border-navy-900 text-navy-900 hover:bg-navy-50 font-semibold text-sm transition-colors active:scale-[0.99] disabled:opacity-60"
            >
              {isBusy ? 'Connecting...' : 'Connect This Sheet'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
