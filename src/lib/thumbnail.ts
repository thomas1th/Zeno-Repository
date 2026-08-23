// بنولّد صورة مصغّرة (data URL) من صورة البحث نفسها عشان نقدر نخزّنها
// جوه localStorage مع القطع المحفوظة. الـ previewUrl العادي (اللي بيتعمل
// بـ URL.createObjectURL) بيموت بمجرد ما التاب يتقفل، فمينفعش نعتمد عليه
// كـ "لابل" دايم لمجموعة البحث بعد ما المستخدم يرجع للتطبيق تاني.
const THUMBNAIL_MAX_DIMENSION = 96;
const THUMBNAIL_JPEG_QUALITY = 0.6;

export async function createThumbnailDataUrl(file: File): Promise<string | undefined> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) return undefined;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, THUMBNAIL_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return undefined;
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    return canvas.toDataURL('image/jpeg', THUMBNAIL_JPEG_QUALITY);
  } catch {
    // فشل توليد الصورة المصغّرة (متصفح قديم، صورة تالفة...) — منوقفش
    // البحث عشان كده، بس المجموعة هتظهر من غير صورة (بس رقم/عداد).
    return undefined;
  }
}
