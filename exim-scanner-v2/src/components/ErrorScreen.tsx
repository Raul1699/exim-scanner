import React from 'react';
import { AlertTriangle, Camera, RotateCcw } from 'lucide-react';
import type { ScanMode } from '../types/scanner';

interface ErrorScreenProps {
  mode: ScanMode;
  message: string;
  onTryAgain: () => void;
  onRetakePhotos: () => void;
  onGoHome: () => void;
}

export const ErrorScreen: React.FC<ErrorScreenProps> = ({
  mode,
  message,
  onTryAgain,
  onRetakePhotos,
  onGoHome,
}) => {
  return (
    <div className="max-w-md mx-auto py-10 space-y-6" role="alert">
      <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
          <AlertTriangle className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-bold text-navy-950">
            Could not read {mode === 'card' ? 'visiting card' : 'document'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
        </div>

        <div className="pt-2 space-y-3">
          <button
            type="button"
            onClick={onRetakePhotos}
            className="w-full min-h-[52px] px-5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Camera className="w-5 h-5" aria-hidden="true" />
            <span>Retake Photos</span>
          </button>

          <button
            type="button"
            onClick={onTryAgain}
            className="w-full min-h-[48px] px-5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Try again</span>
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="w-full min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 hover:text-navy-900 hover:bg-slate-100 transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    </div>
  );
};
