'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale } from '@/lib/LocaleContext';
import { SearchResult, GenderFilterValue } from '@/types';
import ProductCard from './ProductCard';
import GenderFilter from './GenderFilter';

interface ResultsViewProps {
  results: SearchResult[];
  gender: GenderFilterValue;
  onGenderChange: (value: GenderFilterValue) => void;
  onBack: () => void;
  isSaved: (id: string | number) => boolean;
  onToggleSave: (result: SearchResult) => void;
}

type SortOption = 'relevance' | 'price_asc' | 'price_desc';

// لازم يبقى نفس العتبة المستخدمة جوه ProductCard.tsx عشان تقسيم
// "تطابق مضبوط" مقابل "ممكن يعجبك كمان" هنا يتوافق بالظبط مع لون
// وشكل الشارة اللي هتظهر فوق كل كارت.
const EXACT_MATCH_THRESHOLD = 92;

export default function ResultsView({ results, gender, onGenderChange, onBack, isSaved, onToggleSave }: ResultsViewProps) {
  const { t } = useLocale();
  const { results: resultsContent } = t;
  const [sortBy, setSortBy] = useState<SortOption>('relevance');

  // هيدر لاصق (زرار الرجوع/بحث جديد + عداد النتايج + فلتر الجندر +
  // فرز السعر) بيتخفى وهو نازل بالسكرول وبيرجع يظهر تاني بمجرد ما
  // المستخدم يعكس اتجاه السكرول لفوق — بالظبط زي أي تطبيق فيد كبير
  // (انستجرام/تويتر إلخ) — من غير ما يحتاج يرجع لأعلى الصفحة خالص.
  const scrollRef = useRef<HTMLElement | null>(null);
  const lastScrollY = useRef(0);
  const ticking = useRef(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  // "مرتفع" (elevated) = ظهور ظل خفيف تحت الهيدر لحظة ما المحتوى يبدأ
  // ينزلق تحته — نفس فكرة الـ elevation في Gmail/Twitter، بيدي إحساس إن
  // الهيدر طبقة فعلية فوق المحتوى مش لصقة عليه بالبانر، ومستقل تمامًا
  // عن حالة الإخفاء/الإظهار (بيفضل شغال حتى والهيدر ظاهر).
  const [headerElevated, setHeaderElevated] = useState(false);

  // كل مرة نتايج جديدة توصل (بحث جديد فعليًا، مش مجرد إعادة فرز/فلترة
  // محلية) بنرجّع السكرول لأعلى ونظهر الهيدر تاني، عشان المستخدم مايبقاش
  // عالق في نص الشاشة والهيدر مختفي من آخر مرة كان نازل فيها بالسكرول.
  useEffect(() => {
    setHeaderHidden(false);
    setHeaderElevated(false);
    lastScrollY.current = 0;
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [results]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const SHOW_NEAR_TOP = 40; // قفل من غير اختفاء طول ما لسه قريب من فوق
    const ELEVATE_AFTER = 4; // عتبة صغيرة جدًا عشان الظل يبان أول ما يبدأ سكرول حقيقي
    const DELTA_THRESHOLD = 6; // عتبة صغيرة عشان نتجاهل الاهتزاز الطبيعي

    const handleScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        const current = el.scrollTop;
        const delta = current - lastScrollY.current;

        if (current <= SHOW_NEAR_TOP) {
          setHeaderHidden(false);
        } else if (delta > DELTA_THRESHOLD) {
          setHeaderHidden(true); // نازل → استخبى
        } else if (delta < -DELTA_THRESHOLD) {
          setHeaderHidden(false); // طالع → اظهر فورًا
        }

        setHeaderElevated(current > ELEVATE_AFTER);

        lastScrollY.current = current;
        ticking.current = false;
      });
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, []);

  // 'relevance' بيرجع لنفس الترتيب اللي راجع من الـ backend (final_score:
  // embedding + color + category) — ده أساس المنتج ومنلمسوش. الترتيب
  // بالسعر بيبقى فرز إضافي على العميل بس، اختياري، فوق نفس مجموعة النتايج.
  const sortedResults = useMemo(() => {
    if (sortBy === 'relevance') return results;
    const withPrice = results.filter((r) => typeof r.price === 'number');
    const withoutPrice = results.filter((r) => typeof r.price !== 'number');
    const sorted = [...withPrice].sort((a, b) =>
      sortBy === 'price_asc' ? a.price - b.price : b.price - a.price
    );
    // المنتجات اللي مالهاش سعر بنسيبها في الآخر بدل ما تختفي
    return [...sorted, ...withoutPrice];
  }, [results, sortBy]);

  // ملحوظة: كارت "أفضل صفقة" (spotlight) وشارة "أفضل سعر" الصغيرة اتشالوا
  // بناءً على طلب توم — النتايج دلوقتي كلها بتتعرض بنفس الشكل من غير أي
  // تمييز خاص بالسعر، بس الترتيب حسب الصلة (relevance) أو السعر (لو
  // المستخدم اختار الفرز بالسعر) لسه شغال زي ما هو.

  // تقسيم النتايج بصريًا لقسمين: تطابق مضبوط، وممكن يعجبك كمان. لو
  // مفيش غير نوع واحد، بنعرض شبكة واحدة عادية من غير عناوين زيادة
  // عشان منضيفش تعقيد بصري من غير داعي.
  const exactResults = useMemo(
    () => sortedResults.filter((r) => Math.round((r.final_score || 0) * 100) >= EXACT_MATCH_THRESHOLD),
    [sortedResults]
  );
  const similarResults = useMemo(
    () => sortedResults.filter((r) => Math.round((r.final_score || 0) * 100) < EXACT_MATCH_THRESHOLD),
    [sortedResults]
  );
  const showSections = exactResults.length > 0 && similarResults.length > 0;
  // ترتيب العرض الفعلي على الشاشة (تطابق مضبوط الأول، بعدين الباقي) —
  // بنستخدمه بس عشان نحسب أول 4 كروت ظاهرين فورًا من غير سكرول ونديهم
  // priority، بغض النظر عن أي قسم هما فيه.
  const displayOrder = showSections ? [...exactResults, ...similarResults] : sortedResults;

  const renderCard = (r: (typeof sortedResults)[number]) => (
    <ProductCard
      key={r.id}
      result={r}
      priority={displayOrder.indexOf(r) < 4}
      isSaved={isSaved(r.id)}
      onToggleSave={onToggleSave}
    />
  );

  return (
    <section id="view-results" className="view" aria-label="Search results" ref={scrollRef}>
      <div
        className={`results-sticky-header${headerHidden ? ' results-sticky-header--hidden' : ''}${headerElevated ? ' results-sticky-header--elevated' : ''}`}
      >
        <div className="results-head">
          <button id="btnBack" className="btn-back" type="button" onClick={onBack} aria-label={resultsContent.newSearch}>
            <span aria-hidden="true">←</span>
            <span>{resultsContent.newSearch}</span>
          </button>
          <span id="resultsCount" className="results-count">
            {resultsContent.count.replace('{count}', String(results.length))}
          </span>
        </div>

        <GenderFilter value={gender} onChange={onGenderChange} />

        {results.length > 0 && (
          <div className="results-sort">
            <label htmlFor="sortBy" className="results-sort-label">
              {resultsContent.sortLabel}
            </label>
            <select
              id="sortBy"
              className="results-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
            >
              <option value="relevance">{resultsContent.sortRelevance}</option>
              <option value="price_asc">{resultsContent.sortPriceLowHigh}</option>
              <option value="price_desc">{resultsContent.sortPriceHighLow}</option>
            </select>
          </div>
        )}
      </div>

      {results.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.7" />
              <path d="M15.2 15.2 20 20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              <path d="M8 10.5h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </span>
          <span>{resultsContent.emptyState}</span>
        </div>
      ) : showSections ? (
        <>
          <div className="results-section">
            <div className="results-section-title results-section-title--exact">{resultsContent.exactMatches}</div>
            <div className="results-grid">{exactResults.map((r) => renderCard(r))}</div>
          </div>
          <div className="results-section">
            <div className="results-section-title">{resultsContent.similarMatches}</div>
            <div className="results-grid">{similarResults.map((r) => renderCard(r))}</div>
          </div>
        </>
      ) : (
        <div id="resultsGrid" className="results-grid">
          {/* أول صفين بس (4 كروت — 2 عمود × 2 صف) ظاهرين فوق الشاشة
              فورًا وقت ظهور النتايج من غير سكرول، فبناخدهم priority عشان
              يتحملوا فورًا بدل ما ينتظروا الـ lazy-load intersection
              observer. الباقي بيفضل lazy زي ما هو. */}
          {sortedResults.map((r) => renderCard(r))}
        </div>
      )}
    </section>
  );
}
