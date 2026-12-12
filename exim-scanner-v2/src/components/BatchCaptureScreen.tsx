import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Contact,
  FileText,
  Files,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CapturedPhoto, ScanMode } from '../types/scanner';
import { processCapturedFile } from '../utils/image';

export const MAX_BATCH_FILES = 30;

/** Same file name and same size = almost certainly the same file picked twice. */
const fileKey = (f: CapturedPhoto) => `${f.name}|${f.base64.length}`;

interface BatchCaptureScreenProps {
  mode: ScanMode;
  files: CapturedPhoto[];
  onChangeMode: (mode: ScanMode) => void;
  onAddFiles: (newFiles: CapturedPhoto[]) => void;
  onRemoveFile: (id: string) => void;
  onClearAll: () => void;
  onBack: () => void;
  onStartReading: () => void;
}

export const BatchCaptureScreen: React.FC<BatchCaptureScreenProps> = ({
  mode,
  files,
  onChangeMode,
  onAddFiles,
  onRemoveFile,
  onClearAll,
  onBack,
  onStartReading,
}) => {
  const multiFileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const remainingSlots = MAX_BATCH_FILES - files.length;

  const ingestFileList = async (incoming: File[]) => {
    if (incoming.length === 0) return;

    setUploadError(null);
    setIsProcessing(true);

    try {
      const skippedCount = Math.max(0, incoming.length - remainingSlots);
      const batchSlice = incoming.slice(0, remainingSlots);
      const processed: CapturedPhoto[] = [];
      const seen = new Set(files.map(fileKey));
      let unsupportedCount = 0;
      let duplicateCount = 0;

      for (const file of batchSlice) {
        const isImage = file.type.startsWith('image/');
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        if (!isImage && !isPdf) {
          unsupportedCount += 1;
          continue;
        }
        const prepared = await processCapturedFile(file);
        const key = fileKey(prepared);
        if (seen.has(key)) {
          duplicateCount += 1;
          continue;
        }
        seen.add(key);
        processed.push(prepared);
      }

      if (processed.length > 0) {
        onAddFiles(processed);
      }

      const notices: string[] = [];
      if (unsupportedCount > 0) {
        notices.push(
          `${unsupportedCount} unsupported ${unsupportedCount === 1 ? 'file was' : 'files were'} skipped (use images or PDFs).`
        );
      }
      if (duplicateCount > 0) {
        notices.push(
          `${duplicateCount} ${duplicateCount === 1 ? 'file is' : 'files are'} already in the queue and ${duplicateCount === 1 ? 'was' : 'were'} skipped.`
        );
      }
      if (skippedCount > 0) {
        notices.push(`Only up to ${MAX_BATCH_FILES} files can be scanned per batch.`);
      }
      if (notices.length > 0) {
        setUploadError(notices.join(' '));
      }
    } catch {
      setUploadError('Could not load one or more selected files. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    await ingestFileList(Array.from(fileList));
    event.target.value = '';
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (remainingSlots <= 0 || isProcessing) return;
    const dropped = Array.from(event.dataTransfer.files ?? []);
    await ingestFileList(dropped);
  };

  // Desktop convenience: paste screenshots / copied images (Ctrl+V or Cmd+V) into the queue.
  const ingestRef = useRef(ingestFileList);
  ingestRef.current = ingestFileList;
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const pasted = Array.from(event.clipboardData?.files ?? []);
      if (pasted.length === 0) return;
      event.preventDefault();
      void ingestRef.current(pasted);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  return (
    <div className="max-w-3xl mx-auto pb-24 space-y-5">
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
          {files.length} of {MAX_BATCH_FILES} files
        </span>
      </div>

      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold text-navy-950">Batch Scan Multiple Files</h1>
        <p className="text-sm text-slate-600">
          Each uploaded photo or PDF is read as its own row. You will review all extracted rows before saving to Google Sheets.
        </p>
      </div>

      {/* Batch Mode Segmented Control */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-600">What are you scanning in this batch?</p>
        <div
          role="group"
          aria-label="Batch scan type"
          className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/75 rounded-xl"
        >
          <button
            type="button"
            onClick={() => onChangeMode('card')}
            aria-pressed={mode === 'card'}
            className={`min-h-[44px] px-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              mode === 'card'
                ? 'bg-white text-navy-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Contact className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Visiting Cards</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeMode('document')}
            aria-pressed={mode === 'document'}
            className={`min-h-[44px] px-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              mode === 'document'
                ? 'bg-white text-navy-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Documents</span>
          </button>
        </div>
      </div>

      {/* Hidden native file inputs */}
      <input
        ref={multiFileInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Select multiple images or PDFs to scan"
        data-testid="batch-file-input"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Add a camera photo to batch"
        data-testid="batch-camera-input"
      />

      {/* Upload Dropzone & Action Buttons */}
      {remainingSlots > 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-5 space-y-3 transition-colors ${
            isDragging
              ? 'border-navy-900 bg-navy-50'
              : 'border-slate-300 bg-white'
          }`}
        >
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => multiFileInputRef.current?.click()}
            className="w-full min-h-[60px] px-5 py-3.5 rounded-xl bg-navy-900 hover:bg-navy-800 active:scale-[0.99] text-white font-semibold text-base inline-flex items-center justify-center gap-2.5 transition-all disabled:opacity-60"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Preparing files...</span>
              </>
            ) : (
              <>
                <Upload className="w-5 h-5" aria-hidden="true" />
                <span>
                  {files.length === 0
                    ? 'Select Multiple Files (Images / PDFs)'
                    : 'Add More Files'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => cameraInputRef.current?.click()}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <Camera className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <span>Snap Photo with Back Camera</span>
          </button>

          <p className="text-xs text-slate-500 text-center">
            Supports JPEG, PNG, WebP, and PDF · Up to {MAX_BATCH_FILES} files per batch · Drag &amp; drop or paste (Ctrl+V) on a computer
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-navy-50 border border-navy-100 px-4 py-3 text-sm text-navy-900 font-medium">
          Maximum of {MAX_BATCH_FILES} files reached. Remove any file below to add another.
        </div>
      )}

      {uploadError && (
        <div role="alert" className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
          {uploadError}
        </div>
      )}

      {/* Queued Files List */}
      {files.length > 0 && (
        <section aria-label="Queued files" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
              <Files className="w-4 h-4 text-navy-900" aria-hidden="true" />
              <span>Queued Files ({files.length})</span>
            </h2>
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 transition-colors"
            >
              Clear all
            </button>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            data-testid="batch-queued-files"
          >
            {files.map((file, index) => {
              const isPdf = file.mimeType === 'application/pdf';
              return (
                <div
                  key={file.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 flex items-center gap-3"
                >
                  <div className="w-16 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0 p-0.5">
                    {isPdf ? (
                      <div className="flex flex-col items-center justify-center text-navy-900">
                        <FileText className="w-5 h-5" aria-hidden="true" />
                        <span className="text-[10px] font-bold">PDF</span>
                      </div>
                    ) : (
                      <img
                        src={file.dataUrl}
                        alt={file.name}
                        className="max-w-full max-h-full object-contain rounded-xs"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {file.name || `File ${index + 1}`}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Item {index + 1} · {isPdf ? 'PDF document' : 'Image'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveFile(file.id)}
                    aria-label={`Remove ${file.name || `file ${index + 1}`}`}
                    className="min-w-[44px] min-h-[44px] -mr-1 rounded-xl text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Sticky Bottom CTA */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto">
          <button
            type="button"
            disabled={files.length === 0 || isProcessing}
            onClick={onStartReading}
            className="w-full min-h-[48px] px-5 rounded-xl bg-navy-900 hover:bg-navy-800 active:scale-[0.99] text-white font-bold text-base transition-all disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
          >
            {files.length === 0
              ? 'Select Files to Continue'
              : `Read All (${files.length} ${files.length === 1 ? 'File' : 'Files'})`}
          </button>
        </div>
      </div>
    </div>
  );
};
