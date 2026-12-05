'use client';

/**
 * Turn an uploaded backdrop photo into something small enough to store: fitted inside 1600px and
 * encoded as WebP, then JPEG, stepping the quality down until it fits. It sits dimmed behind the
 * whole site, so detail past this is never seen. Redrawing on a canvas also strips anything in
 * the file beyond pixels (location data included).
 */

export const BACKDROP_PX = 1600;
export const MAX_BACKDROP_BYTES = 450 * 1024;

const ENCODERS: { type: string; quality: number }[] = [
  { type: 'image/webp', quality: 0.8 }, { type: 'image/webp', quality: 0.65 }, { type: 'image/webp', quality: 0.5 },
  { type: 'image/jpeg', quality: 0.75 }, { type: 'image/jpeg', quality: 0.55 },
];

const bytesOf = (dataUri: string) => Math.floor((dataUri.length - dataUri.indexOf(',') - 1) * 0.75);

export async function fileToBackdropDataUri(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('That file is not an image.'));
      i.src = url;
    });
    for (const px of [BACKDROP_PX, 1200]) {
      const scale = Math.min(1, px / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Your browser could not process the image.');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const e of ENCODERS) {
        const out = canvas.toDataURL(e.type, e.quality);
        if (out.startsWith(`data:${e.type}`) && bytesOf(out) <= MAX_BACKDROP_BYTES) return out;
      }
    }
    throw new Error('That photo is too detailed to store. Try a smaller one.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
