/**
 * Formats a product price for the English UI while preserving the original
 * currency values returned by the backend.
 */
export function fmtPrice(
  value: number | string | null | undefined,
  currency: string | null | undefined,
  locale: string
): string {
  if (value === null || value === undefined || value === '') return '';

  const n = Number(value);
  if (Number.isNaN(n)) return '';

  const cleanCurrency = currency || (locale === 'ar' ? 'ج.م' : 'EGP');
  const normalizedCurrency = cleanCurrency === 'ج.م' ? 'EGP' : cleanCurrency;
  const formattedNum = n.toLocaleString('en-US', { maximumFractionDigits: 0 });

  return `${formattedNum} ${normalizedCurrency}`;
}

/**
 * بعض المتاجر بترجع اسم المنتج كأنه اسم ملف/slug (فواصل تحتية بدل
 * مسافات، وأحيانًا كل الحروف صغيرة) بدل عنوان منتج مقروء — ده اللي كان
 * بيخلي الاسم يطلع زي "button_down_collar_long_sleeves_shirt_tan_beige"
 * وبيفيض بره الكارت لأن مفيش أي مسافة تسمح بكسر السطر. هنا بنحوّله
 * لشكل مقروء وموحّد، من غير ما نلمس الأسماء اللي أصلًا متظبطة كويس.
 */
export function fmtProductName(raw: string | null | undefined): string {
  if (!raw) return '';

  let name = raw
    .replace(/_/g, ' ') // فواصل السلاج -> مسافات حقيقية قابلة للكسر
    .replace(/\s+/g, ' ')
    .trim();

  // لو الاسم كله حروف صغيرة (نمط تايبيكال لأسماء الملفات)، بنحوّله
  // لـ Title Case عشان يبقى شكله زي عنوان منتج حقيقي. لو فيه حروف كبيرة
  // أصلًا (يعني اسم متظبط من المتجر)، منلمسوش عشان منكسرش حاجات زي
  // "LC WAIKIKI" أو اختصارات مقصودة.
  const hasUpperCase = /[A-Z]/.test(name);
  if (!hasUpperCase) {
    name = name.replace(/\p{L}[\p{L}\p{N}']*/gu, (word) => word.charAt(0).toUpperCase() + word.slice(1));
  }

  return name;
}
