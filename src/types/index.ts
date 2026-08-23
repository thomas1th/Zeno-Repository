export type GenderFilterValue = 'all' | 'men' | 'women';

export interface SearchResult {
  id: number | string;
  name_en: string;
  price: number;
  original_price: number | null;
  discount_pct: number | null;
  currency: string;
  image_url: string;
  product_url: string;
  store_name_ar: string | null;
  store_name_en: string | null;
  embed_score?: number;
  color_score?: number;
  final_score?: number;
  // بتتحط تلقائيًا وقت البحث (useSearch.ts) وبتتخزن مع المنتج لو
  // المستخدم حفظه — عشان لما يرجع لشاشة "المحفوظات" نقدر نجمّع بس
  // القطع اللي جت من نفس عملية البحث (نفس الصورة) مع بعض، بدل ما نخلط
  // منتجات من بحث تيشرت أحمر مع بحث تيشرت أخضر في نفس المقارنة.
  _session?: {
    id: string;
    thumbnail?: string;
  };
}

export interface SearchResponse {
  results?: SearchResult[];
  error?: string;
}
