import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, FileText, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import type { CapturedPhoto, ScanMode } from '../types/scanner';
import { processCapturedFile } from '../utils/image';

interface CaptureScreenProps {
  mode: ScanMode;
  photos: CapturedPhoto[];
  /** Card: 3 (front/back/extra). Document: 8 pages. Comes from MAX_FILES_PER_SCAN. */
  maxPhotos: number;
  onAddPhotos: (newPhotos: CapturedPhoto[]) => void;
  onRemovePhoto: (id: string) => void;
  onBack: () => void;
  onProceed: () => void;
}

export const CaptureScreen: React.FC<CaptureScreenProps> = ({
  mode,
  photos,
  maxPhotos,
  onAddPhotos,
  onRemovePhoto,
  onBack,
  onProceed,
}) => {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  const remainingSlots = maxPhotos - photos.length;
  const isCard = mode === 'card';

  /** Shared by the file pickers and by Ctrl+V / Cmd+V paste. */
  const ingestFiles = async (incoming: File[]) => {
    if (incoming.length === 0) return;

    setCaptureError(null);
    setIsProcessing(true);

    try {
      if (incoming.length > remainingSlots) {
        setCaptureError(`Only ${maxPhotos} ${isCard ? 'photos' : 'pages'} fit in one scan. Extra files were left out.`);
      }
      const filesToRead = incoming.slice(0, Math.max(0, remainingSlots));
      const processed: CapturedPhoto[] = [];

      for (const file of filesToRead) {
        const isImage = file.type.startsWith('image/');
        const isPdf =
          !isCard &&
          (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'));
        if (!isImage && !isPdf) {
          setCaptureError(
            isCard
              ? 'Please choose an image photo (JPEG, PNG, or WebP).'
              : 'Please choose an image (JPEG, PNG, WebP) or PDF file.'
          );
          continue;
        }
        const photo = await processCapturedFile(file);
        processed.push(photo);
      }

      if (processed.length > 0) {
        onAddPhotos(processed);
      }
    } catch {
      setCaptureError('Could not load that photo. Please try taking it again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFilesSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    // Reset input value so selecting the same file or taking another photo always triggers onChange
    event.target.value = '';
    await ingestFiles(files);
  };

  // Desktop convenience: paste a screenshot or copied image straight into the scan.
  const ingestRef = useRef(ingestFiles);
  ingestRef.current = ingestFiles;
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []);
      if (files.length === 0) return;
      event.preventDefault();
      void ingestRef.current(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const getPhotoLabel = (index: number) => {
    if (isCard) {
      if (index === 0) return 'Front';
      if (index === 1) return 'Back';
      return 'Photo 3';
    }
    return `Page ${index + 1}`;
  };

  return (
    <div className="max-w-2xl mx-auto pb-24 space-y-6">
      {/* Sub-header */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] min-w-[44px] -ml-2 px-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 hover:bg-navy-50 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          <span>Home</span>
        </button>
        <span className="text-sm font-semibold text-slate-600 tabular-nums">
          {photos.length} of {maxPhotos} {isCard ? 'photos' : 'pages'}
        </span>
      </div>

      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold text-navy-950">
          {isCard ? 'Take Visiting Card Photo' : 'Take Document Photos'}
        </h1>
        <p className="text-sm text-slate-600">
          {isCard
            ? `Snap the front of the card. You can add up to ${maxPhotos} photos (for example, front and back).`
            : `Snap each page clearly in good light. You can attach up to ${maxPhotos} pages or PDFs per document. On a computer you can also paste an image (Ctrl+V).`}
        </p>
      </div>

      {/* Hidden native inputs: primary uses capture="environment" for Android & iPhone back camera */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFilesSelected}
        className="sr-only"
        aria-label={isCard ? 'Take visiting card photo with back camera' : 'Take document photo with back camera'}
        data-testid="camera-file-input"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept={isCard ? 'image/*' : 'image/*,application/pdf'}
        multiple
        onChange={handleFilesSelected}
        className="sr-only"
        aria-label={isCard ? 'Choose photos from gallery' : 'Choose photos or PDF files'}
        data-testid="gallery-file-input"
      />

      {/* Capture Triggers */}
      {remainingSlots > 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => cameraInputRef.current?.click()}
            className="w-full min-h-[64px] px-5 py-4 rounded-xl bg-navy-900 hover:bg-navy-800 active:scale-[0.99] text-white font-semibold text-base inline-flex items-center justify-center gap-3 transition-all disabled:opacity-60"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Preparing photo...</span>
              </>
            ) : (
              <>
                <Camera className="w-6 h-6" aria-hidden="true" />
                <span>
                  {photos.length === 0
                    ? 'Open Back Camera'
                    : isCard
                      ? 'Take Another Photo (Back / Side)'
                      : `Take Page ${photos.length + 1} Photo`}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => galleryInputRef.current?.click()}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <ImagePlus className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <span>{isCard ? 'Choose from Phone Gallery' : 'Choose Photo or PDF'}</span>
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-navy-50 border border-navy-100 px-4 py-3 text-sm text-navy-900 font-medium">
          Maximum of {maxPhotos} {isCard ? 'photos' : 'pages'} reached. Delete one below if you want to retake it.
        </div>
      )}

      {captureError && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">
          {captureError}
        </div>
      )}

      {/* Photo Thumbnails Grid */}
      {photos.length > 0 && (
        <section aria-label="Captured photos" className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Captured Photos</h2>
          <div className="grid grid-cols-3 gap-3" data-testid="photo-thumbnails">
            {photos.map((photo, index) => (
              <div
                key={photo.id}
                className="relative rounded-xl overflow-hidden border border-slate-200 bg-white flex flex-col"
              >
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden p-1 flex items-center justify-center">
                  {photo.mimeType === 'application/pdf' ? (
                    <div className="flex flex-col items-center justify-center gap-1 text-navy-900 px-2 text-center">
                      <FileText className="w-6 h-6" aria-hidden="true" />
                      <span className="text-[11px] font-bold">PDF</span>
                    </div>
                  ) : (
                    <img
                      src={photo.dataUrl}
                      alt={`${getPhotoLabel(index)} preview`}
                      className="max-w-full max-h-full object-contain rounded-sm"
                    />
                  )}
                </div>
                <div className="px-2.5 py-2 flex items-center justify-between gap-1 bg-white border-t border-slate-100">
                  <span className="text-xs font-semibold text-slate-700 truncate">
                    {getPhotoLabel(index)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemovePhoto(photo.id)}
                    aria-label={`Delete ${getPhotoLabel(index)}`}
                    className="min-w-[36px] min-h-[36px] -mr-1.5 rounded-lg text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sticky Bottom CTA */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="max-w-2xl mx-auto">
          <button
            type="button"
            disabled={photos.length === 0 || isProcessing}
            onClick={onProceed}
            className="w-full min-h-[52px] px-5 rounded-xl bg-navy-900 hover:bg-navy-800 active:scale-[0.99] text-white font-bold text-base transition-all disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
          >
            {isCard ? 'Read Visiting Card' : 'Read Document'}
          </button>
        </div>
      </div>
    </div>
  );
};
