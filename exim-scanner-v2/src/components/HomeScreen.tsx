import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Contact,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Files,
  Settings2,
} from 'lucide-react';
import type { RecentScanItem, ScanMode, SheetConfig } from '../types/scanner';
import { formatScanTimestamp } from '../utils/normalizers';
import { GoogleSignInButton } from './GoogleSignInButton';

interface HomeScreenProps {
  userEmail: string | null;
  hasAccessToken: boolean;
  isSigningIn: boolean;
  authError: string | null;
  sheetConfig: SheetConfig | null;
  recentScans: RecentScanItem[];
  onSignIn: () => void;
  onOpenSheetSetup: () => void;
  onStartScan: (mode: ScanMode) => void;
  onStartBatchScan: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  userEmail,
  hasAccessToken,
  isSigningIn,
  authError,
  sheetConfig,
  recentScans,
  onSignIn,
  onOpenSheetSetup,
  onStartScan,
  onStartBatchScan,
}) => {
  const [recentFilter, setRecentFilter] = useState<'all' | 'card' | 'document'>('all');

  const filteredScans =
    recentFilter === 'all'
      ? recentScans
      : recentScans.filter((item) => item.mode === recentFilter);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Left / Primary Action Column */}
      <div className="lg:col-span-5 space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-navy-950">
            Scan &amp; Save to Sheet
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Capture visiting cards or logistics documents in English, Hindi, Odia, or Bengali.
          </p>
        </div>

        {/* Two big primary thumb-friendly buttons + Batch Scan */}
        <div className="grid grid-cols-1 gap-3">
          <button
            type="button"
            onClick={() => onStartScan('card')}
            className="group w-full min-h-[92px] p-5 rounded-2xl bg-navy-900 hover:bg-navy-800 active:scale-[0.99] text-left text-white shadow-sm transition-all flex items-center justify-between gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-900"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-13 h-13 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                <Contact className="w-7 h-7 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block font-display text-lg font-bold tracking-tight">
                  Scan Visiting Card
                </span>
                <span className="block text-sm text-slate-200 mt-0.5">
                  Front &amp; back · Duplicate check included
                </span>
              </div>
            </div>
            <ChevronRight
              className="w-5 h-5 text-slate-300 group-hover:translate-x-0.5 transition-transform shrink-0"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => onStartScan('document')}
            className="group w-full min-h-[92px] p-5 rounded-2xl bg-white hover:bg-navy-50 active:scale-[0.99] text-left text-navy-950 border border-slate-200 hover:border-navy-700/40 shadow-xs transition-all flex items-center justify-between gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-900"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-13 h-13 rounded-xl bg-navy-50 border border-navy-100 flex items-center justify-center shrink-0">
                <FileText className="w-7 h-7 text-navy-900" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block font-display text-lg font-bold tracking-tight">
                  Scan Document
                </span>
                <span className="block text-sm text-slate-600 mt-0.5">
                  Invoice, E-Way Bill, LR, Challan, Slip
                </span>
              </div>
            </div>
            <ChevronRight
              className="w-5 h-5 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={onStartBatchScan}
            className="group w-full min-h-[72px] px-5 py-3.5 rounded-2xl bg-navy-50/70 hover:bg-navy-100/70 active:scale-[0.99] text-left text-navy-950 border border-navy-100 transition-all flex items-center justify-between gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-900"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white border border-navy-100 flex items-center justify-center shrink-0">
                <Files className="w-5 h-5 text-navy-900" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block font-display text-base font-bold tracking-tight">
                  Batch Scan Multiple Files
                </span>
                <span className="block text-xs sm:text-sm text-slate-600 mt-0.5">
                  Up to 15 photos or PDFs at once
                </span>
              </div>
            </div>
            <ChevronRight
              className="w-5 h-5 text-navy-700 group-hover:translate-x-0.5 transition-transform shrink-0"
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Google Workspace Connection Card */}
        <section
          aria-label="Google Sheets destination"
          className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileSpreadsheet className="w-5 h-5 text-navy-900 shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900 truncate">
                Google Sheet Destination
              </h2>
            </div>
            {hasAccessToken && (
              <button
                type="button"
                onClick={onOpenSheetSetup}
                className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-navy-900 hover:bg-navy-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{sheetConfig ? 'Change sheet' : 'Set up sheet'}</span>
              </button>
            )}
          </div>

          {!hasAccessToken ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600 leading-relaxed">
                {userEmail
                  ? `Signed in as ${userEmail}. Reconnect Google to save rows to Sheets and photos to Drive.`
                  : 'Sign in with your Google account to save verified scans directly to Google Sheets and Drive.'}
              </p>
              {authError && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {authError}
                </p>
              )}
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label={userEmail ? 'Reconnect Google' : 'Sign in with Google'}
                fullWidth
              />
            </div>
          ) : sheetConfig ? (
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {sheetConfig.sheetTitle}
                </p>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {userEmail ? `${userEmail} · ` : ''}Cards &amp; Documents tabs
                </p>
              </div>
              <a
                href={sheetConfig.sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm font-medium text-navy-900 hover:bg-navy-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open sheet</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Choose an existing Google Sheet URL or create <strong className="font-semibold text-slate-900">Exim Scanner Data</strong>.
              </p>
              <button
                type="button"
                onClick={onOpenSheetSetup}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm transition-colors"
              >
                Connect or Create Google Sheet
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Right / Recent Saved Scans Column */}
      <section aria-labelledby="recent-scans-heading" className="lg:col-span-7">
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <h2 id="recent-scans-heading" className="text-base font-bold text-slate-900">
                Recent Saved Scans
              </h2>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {recentScans.length} of 10
              </span>
            </div>

            {recentScans.length > 0 && (
              <div
                role="group"
                aria-label="Filter recent scans"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100"
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'card', label: 'Cards' },
                    { id: 'document', label: 'Docs' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRecentFilter(tab.id)}
                    aria-pressed={recentFilter === tab.id}
                    className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      recentFilter === tab.id
                        ? 'bg-white text-navy-950 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {recentScans.length === 0 ? (
            <div className="px-5 py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">No saved scans on this device yet</p>
              <p className="text-sm text-slate-500 max-w-sm mx-auto">
                Your last 10 visiting cards and logistics documents saved to Google Sheets will appear here.
              </p>
            </div>
          ) : filteredScans.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                No {recentFilter === 'card' ? 'visiting cards' : 'documents'} in your last 10 scans
              </p>
              <button
                type="button"
                onClick={() => setRecentFilter('all')}
                className="text-xs font-semibold text-navy-900 hover:underline mt-1"
              >
                Show all recent scans
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100" data-testid="recent-scans-list">
              {filteredScans.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.sheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 px-5 py-3.5 min-h-[64px] hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-navy-50 text-navy-900 flex items-center justify-center shrink-0">
                        {item.mode === 'card' ? (
                          <Contact className="w-5 h-5" aria-hidden="true" />
                        ) : (
                          <FileText className="w-5 h-5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 truncate">
                          <span className="truncate">{item.subtitle}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums shrink-0">
                            {formatScanTimestamp(item.savedAt)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-semibold shrink-0">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Saved</span>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
