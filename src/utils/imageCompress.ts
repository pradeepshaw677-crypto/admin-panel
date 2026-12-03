/**
 * Client-side image compressor.
 *
 * Large gallery photos (5 MB – 25 MB) are resized to a sensible long edge and
 * re-encoded in the browser before they ever leave the phone. The result is
 * usually 100–200 KB, so uploads finish quickly on slow mobile data while the
 * on-screen quality stays sharp (1600 px, high-quality re-sampling).
 */

export interface CompressionResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  compressed: boolean;
}

const MAX_EDGE = 1600;
const TARGET_BYTES = 180 * 1024;
const MAX_BYTES = 220 * 1024;
const MIN_EDGE = 640;
const SKIP_UNDER_BYTES = 200 * 1024;

let webpSupport: boolean | null = null;

function supportsWebp(): boolean {
  if (webpSupport !== null) return webpSupport;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    webpSupport = canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    webpSupport = false;
  }
  return webpSupport;
}

function renameToExtension(name: string, extension: string): string {
  const base = name.replace(/\.[^.]+$/, '') || 'image';
  return `${base}.${extension}`;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
}

async function decodeImage(
  file: File,
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, cleanup: () => bitmap.close() };
    } catch {
      /* fall back to <img> below (older Safari / unusual formats) */
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('This image could not be opened. Try a JPG, PNG or WebP file.'));
      element.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function compressImage(file: File): Promise<CompressionResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files can be uploaded.');
  }

  const originalBytes = file.size;
  const passthrough = (): CompressionResult => ({
    file,
    originalBytes,
    compressedBytes: originalBytes,
    width: 0,
    height: 0,
    compressed: false,
  });

  // Already small: keep the original bytes so quality is untouched.
  if (!file.type.includes('svg') && originalBytes <= SKIP_UNDER_BYTES) {
    return passthrough();
  }

  const decoded = await decodeImage(file);
  try {
    if (!decoded.width || !decoded.height) {
      throw new Error('This image appears to be empty.');
    }

    const scale = Math.min(1, MAX_EDGE / Math.max(decoded.width, decoded.height));
    let width = Math.max(1, Math.round(decoded.width * scale));
    let height = Math.max(1, Math.round(decoded.height * scale));

    // Small image that is already within limits — no need to lose quality.
    if (scale === 1 && originalBytes <= TARGET_BYTES) return passthrough();

    const useWebp = supportsWebp();
    const mime = useWebp ? 'image/webp' : 'image/jpeg';
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: mime === 'image/webp' });
    if (!context) throw new Error('Your browser could not process this image.');

    let quality = 0.9;
    let best: Blob | null = null;

    for (let attempt = 0; attempt < 14; attempt += 1) {
      canvas.width = width;
      canvas.height = height;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.clearRect(0, 0, width, height);
      if (mime === 'image/jpeg') {
        // JPEG has no alpha channel: paint white so transparent PNGs don't turn black.
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
      }
      context.drawImage(decoded.source, 0, 0, width, height);

      const blob = await canvasToBlob(canvas, mime, quality);
      if (!blob) break;
      best = blob;

      if (blob.size <= TARGET_BYTES) break;
      if (blob.size <= MAX_BYTES && quality >= 0.72) break;

      if (quality > 0.62) {
        quality = Math.max(0.6, quality - 0.07);
      } else {
        if (Math.min(width, height) <= MIN_EDGE) break;
        width = Math.max(1, Math.round(width * 0.85));
        height = Math.max(1, Math.round(height * 0.85));
        quality = 0.85;
      }
    }

    if (!best) throw new Error('Could not compress this image. Please try another photo.');

    // Never upload something bigger than the original when the original was fine.
    if (scale === 1 && best.size >= originalBytes) return passthrough();

    const extension = mime === 'image/webp' ? 'webp' : 'jpg';
    const compressedFile = new File([best], renameToExtension(file.name, extension), {
      type: mime,
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      originalBytes,
      compressedBytes: compressedFile.size,
      width,
      height,
      compressed: true,
    };
  } finally {
    decoded.cleanup();
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
