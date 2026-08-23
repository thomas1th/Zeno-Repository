'use client';

import { memo, useState } from 'react';
import Image from 'next/image';
import { SearchResult } from '@/types';
import { fmtPrice, fmtProductName } from '@/lib/format';
import { useLocale } from '@/lib/LocaleContext';
import { trackEvent } from '@/lib/trackEvent';
import { buildProductShareUrl, shareOrCopyUrl } from '@/lib/share';

interface ProductCardProps {
  result: SearchResult;
 
  priority?: boolean;
 
  isSaved?: boolean;
  onToggleSave?: (result: SearchResult) => void;
 
  isChampion?: boolean;
  championLabel?: string;
}

// نسبة تطابق فوق العتبة دي بتتحسب "تطابق مضبوط" مش مجرد نسبة شبه —
// بتغيّر لون شارة الكارت ونصها عشان العين توصل للفرق من غير ما تحتاج
// تقرا الرقم أصلًا.
const EXACT_MATCH_THRESHOLD = 92;

function ProductCard({ result, priority = false, isSaved = false, onToggleSave, isChampion = false, championLabel }: ProductCardProps) {
  const { t, locale } = useLocale();
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  // بنشغّل أنيميشن "pop" قصيرة كل ما المستخدم يدوس على القلب — إحساس
  // فيزيائي بسيط (bounce + حلقة بتتوسع وتختفي) بدل ما التبديل يحصل
  // بشكل جامد بلا حس. بنشيل الكلاس تاني بعد المدة عشان تقدر تتكرر.
  const [justToggled, setJustToggled] = useState(false);
  // بتتحط true لفترة قصيرة بعد ما نعمل fallback (نسخ اللينك) عشان
  // نوري تأكيد بصري إن اللينك اتنسخ فعلاً — من غير ما نحتاج نظام
  // toast عام على مستوى الصفحة كلها.
  const [shareCopied, setShareCopied] = useState(false);
  const matchPct = Math.round((result.final_score || 0) * 100);
  const isExactMatch = matchPct >= EXACT_MATCH_THRESHOLD;
  const matchLabel = isExactMatch ? t.results.exactBadge : t.results.matchLabel.replace('{pct}', String(matchPct));
  const storeName = result.store_name_en || result.store_name_ar || 'Store';

  const handleSaveClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault(); // منعرضش صفحة المنتج
    e.stopPropagation(); // ومنسيبش الضغطة توصل لرابط الـ <a> اللي لافّ الكارت
    onToggleSave?.(result);
    setJustToggled(true);
    window.setTimeout(() => setJustToggled(false), 420);
  };

  // زرار "Buy Now" قاعد جوه كارت هو نفسه لينك (<a> بيلف الكارت كله)،
  // فمنقدرش نحط <a> جوه <a> (HTML مش بتسمح بده وبيبوّظ الـ click).
  // فبنمنع الضغطة توصل للينك اللي برّه، وبنفتح رابط المنتج يدويًا في تاب جديد.
  const handleBuyNowClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (result.product_url) {
      window.open(result.product_url, '_blank', 'noopener,noreferrer');
    }
  };

  // بنبني رابط لصفحة هبوط بتاعتنا (/go) بدل ما نشارك رابط المتجر
  // مباشرة — راجع src/lib/share.ts. الصفحة دي (GoLanding) هي اللي
  // بتدّي الشخص الاختيار: يجرب التطبيق أو يتخطى ويشوف المنتج على طول.
  const handleShareClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const url = buildProductShareUrl(result);
    if (!url) return;
    const priceText = fmtPrice(result.price, result.currency, 'en');
    const shareText = t.results.shareText
      .replace('{name}', fmtProductName(result.name_en))
      .replace('{price}', priceText)
      .replace('{store}', storeName);

    const outcome = await shareOrCopyUrl({ url, title: fmtProductName(result.name_en) || 'Zeno', text: shareText });
    if (outcome === 'native') {
      trackEvent('share_native', locale);
    } else if (outcome === 'copied') {
      setShareCopied(true);
      trackEvent('share_link_copied', locale);
      window.setTimeout(() => setShareCopied(false), 1800);
    }
    // 'cancelled' أو 'failed': مفيش داعي نعمل حاجة، ومنسجّلش الحدث
    // لأن المشاركة فعليًا ملحصلتش.
  };

  return (
    <a className={`card${isExactMatch ? ' card--exact' : ''}`} href={result.product_url || '#'} target="_blank" rel="noopener noreferrer">
      <div className="card-img-wrap">
        {result.image_url && !imgFailed ? (
          <>
            {/* سكيلتون شيمر بيفضل ظاهر لحد ما onLoad يشتغل فعليًا —
                بيدّي إحساس إن التطبيق شغال وبيجيب حاجة، بدل مربع فاضي
                ساكن ممكن يبان زي التطبيق "علّق". */}
            {!imgLoaded && <span className="card-img-skeleton" aria-hidden="true" />}
            <Image
              src={result.image_url}
              alt={fmtProductName(result.name_en) || 'Product image'}
              fill
              // مقاسات الكروت في الشبكة صغيرة (نص الشاشة على الموبايل، 250px
              // على الأكبر)، فمفيش داعي نجيب الصورة بحجمها الأصلي الكامل من
              // متجر تاني. شيل unoptimized عشان يخلي Next.js/Vercel يصغّر
              // الصورة لنفس المقاس المعروض فعليًا ويحوّلها لـ WebP/AVIF —
              // ده اللي بيقلل حجم كل صورة بشكل كبير وبيسرّع تحميل النتايج.
              sizes="(max-width: 520px) 50vw, 250px"
              // object-fit: cover عشان الصورة تملا مساحة الكارت (نسبة
              // 3:4) وتبان تفاصيل القماش والقصّة واضحة، بدل ما تتصغّر
              // وسط مساحة فاضية زي ما كان بيحصل مع contain.
              style={{ objectFit: 'cover', objectPosition: 'center top', opacity: imgLoaded ? 1 : 0, transition: 'opacity 0.3s ease' }}
              loading={priority ? undefined : 'lazy'}
              priority={priority}
              fetchPriority={priority ? 'high' : 'auto'}
              // بعض المتاجر بترفض تحميل الصورة لو الطلب جاي من دومين
              // تاني (hotlink protection) بناءً على الـ Referer. منع
              // إرسال Referer خالص بيخلي بعض إعدادات الحماية دي تسمح
              // بالتحميل (بتفرّق بين "مفيش referer" و"referer غلط").
              referrerPolicy="no-referrer"
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgFailed(true)}
            />
          </>
        ) : (
          // لو الصورة اتمنعت برضه حتى بعد كده، منعرضش أيقونة مكسورة —
          // نوري بديل واضح بدل ما نسيب مربع فاضي أو شكل بايظ.
          <div className="card-img-fallback" aria-label="Image unavailable">
            <span>{storeName}</span>
          </div>
        )}
        <span className={`card-match${isExactMatch ? ' card-match--exact' : ''}`}>{matchLabel}</span>
        {isChampion && championLabel && (
          <span className="card-crown" aria-hidden="false">
            <span aria-hidden="true">✦</span> {championLabel}
          </span>
        )}

        {onToggleSave && (
          <button
            type="button"
            className={`card-save${isSaved ? ' card-save--active' : ''}${justToggled ? ' card-save--pop' : ''}`}
            onClick={handleSaveClick}
            aria-pressed={isSaved}
            aria-label={isSaved ? t.results.unsave : t.results.save}
            title={isSaved ? t.results.unsave : t.results.save}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill={isSaved ? 'currentColor' : 'none'} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path
                d="M12 20.4 4.9 13.3C2.6 11 2.6 7.3 4.9 5c2.2-2.2 5.7-2.2 7.9 0l-.8.8-.8-.8c2.2-2.2 5.7-2.2 7.9 0 2.3 2.3 2.3 6 0 8.3L12 20.4Z"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}

        {result.product_url && (
          <button type="button" className="card-share" onClick={handleShareClick} aria-label={t.results.share} title={t.results.share}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path
                d="M18 8a3 3 0 1 0-2.83-4H15a3 3 0 0 0 .09 2.6L8.83 9.87a3 3 0 1 0 0 4.26l6.26 3.27A3 3 0 1 0 15.7 16l-6.26-3.27a3 3 0 0 0 0-1.46L15.7 8a3 3 0 0 0 2.3 1Z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
            {shareCopied && <span className="card-share-toast">{t.results.shareCopied}</span>}
          </button>
        )}
      </div>
      <div className="card-body">
        <span className="card-store">{storeName}</span>
        <span className="card-name" title={result.name_en || ''}>
          {fmtProductName(result.name_en)}
        </span>
        <div className="card-price-row">
          <span className="card-price">
            {result.discount_pct && result.original_price ? (
              <>
                {fmtPrice(result.price, result.currency, 'en')}
                <span className="orig">{fmtPrice(result.original_price, result.currency, 'en')}</span>
              </>
            ) : (
              fmtPrice(result.price, result.currency, 'en')
            )}
          </span>
          {result.product_url && (
            <button type="button" className="card-buy-btn" onClick={handleBuyNowClick}>
              {t.results.buyNow}
            </button>
          )}
        </div>
      </div>
    </a>
  );
}


export default memo(ProductCard);
