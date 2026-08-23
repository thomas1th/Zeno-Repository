// المتصفح بيرفض أي رابط مش http/https هنا (زي javascript: أو data:) —
// بنستخدمها في أي مكان بنحط فيه رابط جاي من باراميترز URL مباشرة كـ
// href أو redirect (صفحات /go و/go/collection)، عشان مفيش مجال لأي
// حاجة غير رابط منتج عادي يعدي من هنا.
export function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
