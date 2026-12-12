import React from 'react';
import { Loader2 } from 'lucide-react';
import type { CapturedPhoto, ScanMode } from '../types/scanner';

interface ReadingScreenProps {
  mode: ScanMode;
  photos: CapturedPhoto[];
}

export const ReadingScreen: React.FC<ReadingScreenProps> = ({ mode, photos }) => {
  const isCard = mode === 'card';

  return (
    <div className="max-w-md mx-auto py-12 px-2 text-center space-y-6" role="status" aria-live="polite">
      {photos.length > 0 && (
        <div className="flex items-center justify-center gap-2">
          {photos.map((photo, idx) => (
            <div
              key={photo.id}
              className="w-20 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-xs"
            >
              <img
                src={photo.dataUrl}
                alt={`Captured photo ${idx + 1}`}
                className="w-full h-full object-cover opacity-90"
              />
            </div>
          ))}
        </div>
      )}

      <div className="w-14 h-14 mx-auto rounded-2xl bg-navy-900 text-white flex items-center justify-center shadow-sm">
        <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
      </div>

      <div className="space-y-2">
        <h1 className="text-xl font-bold text-navy-950">
          {isCard ? 'Reading card...' : 'Reading document...'}
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Extracting fields from {photos.length} {photos.length === 1 ? 'photo' : 'photos'} (English, Hindi, Odia, or Bengali). Nothing is saved until you review it.
        </p>
      </div>
    </div>
  );
};
