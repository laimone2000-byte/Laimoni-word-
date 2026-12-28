export interface CompressedImage {
  base64: string;
  mimeType: string;
  previewUrl: string;
}

/**
 * Compresses and resizes an uploaded or camera-captured image on the client
 * before sending it to /api/ocr so extraction is fast even on mobile networks.
 */
export async function compressImageForOCR(file: File, maxDimension = 1600): Promise<CompressedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG أو PNG أو WebP).');
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const naturalW = img.naturalWidth || img.width;
        const naturalH = img.naturalHeight || img.height;

        const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
        const targetW = Math.max(1, Math.round(naturalW * scale));
        const targetH = Math.max(1, Math.round(naturalH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('تعذّر تجهيز الصورة للمعالجة.'));
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, 0.85);
        const base64 = dataUrl.split(',')[1] || '';

        URL.revokeObjectURL(objectUrl);

        if (!base64) {
          reject(new Error('تعذّر قراءة بيانات الصورة.'));
          return;
        }

        resolve({
          base64,
          mimeType,
          previewUrl: dataUrl,
        });
      } catch {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('تعذّر ضغط الصورة. جرّب صورة أخرى.'));
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('صيغة الصورة غير مدعومة. جرّب JPG أو PNG أو WebP.'));
    };

    img.src = objectUrl;
  });
}
