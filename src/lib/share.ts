import { SearchResult } from '@/types';
import { fmtProductName } from '@/lib/format';

// أقصى عدد قطع بنحطها في رابط مشاركة "كوليكشن" واحد. لو زوّدنا العدد
// كتير، اللينك هيطول جدًا (كل قطعة معاها اسم/سعر/رابط/صورة) وبعض
// تطبيقات المراسلة بترفض أو بتقطع اللينكات الطويلة جدًا. 12 قطعة
// كافية لأي مقارنة/دفعة حفظ واقعية.
const COLLECTION_MAX_ITEMS = 12;

// بعض متصفحات الديسكتوب (خصوصًا Chrome/Edge على ويندوز) فيها باج معروف:
// لو المستخدم فتح شيت المشاركة بتاع النظام وقفله من غير ما يختار حاجة،
// الـ navigator.share() المفروض يرمي استثناء (رفض/إلغاء) لكن بيرجع
// "نجاح" غلط. عشان كده منعتمدش على navigator.share() على الديسكتوب
// أصلًا — بنستخدمه بس على الموبايل (iOS/Android) اللي فعليًا بيفتح
// شيت مشاركة حقيقي، وعلى الديسكتوب بننسخ اللينك مباشرة.
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  // iPadOS الحديث بيبعت UA بتاع ديسكتوب Safari، فبنضيف شرط اللمس
  // كمعامل إضافي (touch + ماكس نقطة واحدة كحد أدنى) عشان نمسكه.
  const isIpadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /Android|iPhone|iPod|iPad|Mobile/i.test(ua) || isIpadOS;
}

// بدل ما نشارك رابط المتجر مباشرة، بنبني رابط لصفحة هبوط بتاعتنا
// (/go) وبنحط فيها بيانات المنتج كباراميترز — راجع GoLanding.tsx.
export function buildProductShareUrl(result: SearchResult): string | null {
  if (typeof window === 'undefined' || !result.product_url) return null;
  const params = new URLSearchParams({ u: result.product_url });
  const name = fmtProductName(result.name_en);
  if (name) params.set('n', name);
  if (result.price != null) params.set('pr', String(result.price));
  if (result.currency) params.set('cur', result.currency);
  const storeName = result.store_name_en || result.store_name_ar;
  if (storeName) params.set('st', storeName);
  if (result.image_url) params.set('img', result.image_url);
  return `${window.location.origin}/go?${params.toString()}`;
}

export interface CollectionShareItem {
  u: string; // product_url
  n?: string; // name
  p?: number; // price
  c?: string; // currency
  s?: string; // store
  i?: string; // image_url
}

// لينك مشاركة "كوليكشن" كامل (كل قطع دفعة معينة، أو كل المحفوظات مع
// بعض) — بنكوّد قايمة مصغّرة من القطع كـ JSON مبني base64 داخل باراميتر
// واحد (`c`) وبنوجّه على صفحة /go/collection اللي بتعرضهم كلهم.
export function buildCollectionShareUrl(results: SearchResult[]): string | null {
  if (typeof window === 'undefined') return null;
  const usable = results.filter((r) => !!r.product_url).slice(0, COLLECTION_MAX_ITEMS);
  if (usable.length === 0) return null;

  const compact: CollectionShareItem[] = usable.map((r) => {
    const item: CollectionShareItem = { u: r.product_url };
    const name = fmtProductName(r.name_en);
    if (name) item.n = name;
    if (r.price != null) item.p = Number(r.price);
    if (r.currency) item.c = r.currency;
    const storeName = r.store_name_en || r.store_name_ar;
    if (storeName) item.s = storeName;
    if (r.image_url) item.i = r.image_url;
    return item;
  });

  try {
    const json = JSON.stringify(compact);
    // btoa بيتعامل بس مع Latin1، فبنمرّر النص عن طريق encodeURIComponent
    // الأول عشان أي حروف عربي/يونيكود في الأسماء متتكودش غلط.
    const encoded = window.btoa(encodeURIComponent(json).replace(/%([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))));
    const params = new URLSearchParams({ c: encoded });
    return `${window.location.origin}/go/collection?${params.toString()}`;
  } catch {
    return null;
  }
}

export function decodeCollectionShareParam(encoded: string): CollectionShareItem[] {
  try {
    const binary = atob(encoded);
    const json = decodeURIComponent(
      Array.from(binary)
        .map((ch) => '%' + ch.charCodeAt(0).toString(16).padStart(2, '0'))
        .join('')
    );
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is CollectionShareItem => item && typeof item.u === 'string');
  } catch {
    return [];
  }
}

export type ShareOutcome = 'native' | 'copied' | 'cancelled' | 'failed';

// على الموبايل (Android/iOS) بنستخدم الـ Web Share API الأصلية (بتفتح
// شيت المشاركة بتاع النظام نفسه). على الديسكتوب، أو لو المستخدم قفل
// شيت المشاركة من غير ما يشارك، بننسخ اللينك للـ clipboard مباشرة.
export async function shareOrCopyUrl(opts: { url: string; title: string; text: string }): Promise<ShareOutcome> {
  const canNativeShare = typeof navigator !== 'undefined' && !!navigator.share && isMobileDevice();

  if (canNativeShare) {
    try {
      await navigator.share({ title: opts.title, text: opts.text, url: opts.url });
      return 'native';
    } catch {
      // المستخدم قفل شيت المشاركة أو الجهاز رفض الطلب — مش خطأ حقيقي،
      // ومنرجعش لنسخ اللينك تلقائيًا (ده كان هيبقى مفاجئ لمستخدم أصلًا
      // شاف شيت مشاركة حقيقي وقرر يقفله بنفسه).
      return 'cancelled';
    }
  }

  try {
    await navigator.clipboard.writeText(opts.url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
