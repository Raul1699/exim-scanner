import type { CapturedPhoto } from '../types/scanner';

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.84;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

/**
 * Compresses large phone camera photos on an offscreen canvas (max 1600px) so
 * OCR stays sharp while uploads stay fast on mobile connections.
 * PDF files are preserved directly as base64 for Gemini and Google Drive.
 */
export async function processCapturedFile(file: File): Promise<CapturedPhoto> {
  const originalDataUrl = await readFileAsDataUrl(file);
  const id = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const base64 = originalDataUrl.split(',')[1] ?? '';
    return {
      id,
      name: file.name || 'document.pdf',
      mimeType: 'application/pdf',
      base64,
      dataUrl: originalDataUrl,
    };
  }

  try {
    const img = await loadImageElement(originalDataUrl);
    const { naturalWidth: width, naturalHeight: height } = img;

    let targetWidth = width;
    let targetHeight = height;
    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      const scale = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
      targetWidth = Math.max(1, Math.round(width * scale));
      targetHeight = Math.max(1, Math.round(height * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const compressedDataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
      const base64 = compressedDataUrl.split(',')[1] ?? '';
      return {
        id,
        name: file.name || 'scan.jpg',
        mimeType: 'image/jpeg',
        base64,
        dataUrl: compressedDataUrl,
      };
    }
  } catch {
    // Fall back to original file bytes if canvas compression is unavailable
  }

  const [header, base64 = ''] = originalDataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mimeType = mimeMatch?.[1] || file.type || 'image/jpeg';

  return {
    id,
    name: file.name || 'scan.jpg',
    mimeType,
    base64,
    dataUrl: originalDataUrl,
  };
}
