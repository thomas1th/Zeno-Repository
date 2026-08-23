'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useLocale } from '@/lib/LocaleContext';
import { useInstall } from '@/hooks/useInstall';
import { fmtPrice, fmtProductName } from '@/lib/format';
import { trackEvent } from '@/lib/trackEvent';
import InstallSheet from '@/components/InstallSheet';

export interface GoLandingProps {
  productUrl: string | null;
  name: string | null;
  price: string | null;
  currency: string | null;
  store: string | null;
  image: string | null;
}

// الصفحة دي هي أول حاجة يشوفها حد فتح لينك منتج اتشارك من زينو
// (`ProductCard` بيبني اللينك ده بدل ما يشارك رابط المتجر مباشرة —
// راجع handleShareClick هناك). الهدف: نديله اختيار حقيقي — يجرب
// التطبيق أو يتخطى الموضوع كله ويشوف المنتج على طول — من غير ما
// نجبره يتفرج على أي حاجة أو يستنى.
export default function GoLanding({ productUrl, name, price, currency, store, image }: GoLandingProps) {
  const { t, locale } = useLocale();
  // showButton بيبقى false لو التطبيق أصلاً متثبّت وشغال standalone —
  // نفس الفحص اللي بيتحكم في زرار التثبيت في الهيدر (useInstall.ts).
  // في الحالة دي منعرضش اختيار "جرّب التطبيق" لأنه مالوش معنى.
  const { showButton, isSheetOpen, platform, promptInstall, closeSheet } = useInstall();
  const hasTrackedView = useRef(false);

  useEffect(() => {
    if (hasTrackedView.current || !productUrl) return;
    hasTrackedView.current = true;
    trackEvent('share_landing_view', locale);
  }, [productUrl, locale]);

  const handleInstallClick = () => {
    trackEvent('share_landing_install_click', locale);
    promptInstall();
  };

  const handleSkipClick = () => {
    if (!productUrl) return;
    trackEvent('share_landing_skip_click', locale);
    window.location.href = productUrl;
  };

  const priceText = price ? fmtPrice(price, currency, locale) : '';
  const productName = fmtProductName(name);

  // لينك ناقص بيانات المنتج (مثلاً لو حد عدّل اللينك يدويًا) — منعرضش
  // شاشة فاضية أو نوديه لصفحة بيضا، بنوريه رسالة واضحة وطريق رجوع
  // لزينو نفسه.
  if (!productUrl) {
    return (
      <main className="go-landing">
        <div className="go-card">
          <div className="go-emblem" aria-hidden="true">◧</div>
          <h1 className="go-title">{t.shareLanding.invalidTitle}</h1>
          <p className="go-subtitle">{t.shareLanding.invalidSubtitle}</p>
          <Link className="btn btn-primary go-btn" href="/">
            {t.shareLanding.openZeno}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="go-landing">
      <div className="go-card">
        <div className="go-emblem" aria-hidden="true">◧</div>
        <span className="go-eyebrow">{t.shareLanding.eyebrow}</span>
        <h1 className="go-title">{t.shareLanding.title}</h1>

        {(image || productName || priceText) && (
          <div className="go-product">
            {image && (
              <div className="go-product-img-wrap">
                <Image
                  src={image}
                  alt={productName || 'Product'}
                  fill
                  sizes="88px"
                  style={{ objectFit: 'cover' }}
                  referrerPolicy="no-referrer"
                  unoptimized
                />
              </div>
            )}
            <div className="go-product-info">
              {productName && <span className="go-product-name">{productName}</span>}
              <span className="go-product-meta">
                {priceText}
                {priceText && store ? ' · ' : ''}
                {store}
              </span>
            </div>
          </div>
        )}

        <p className="go-subtitle">{t.shareLanding.subtitle}</p>

        {showButton && (
          <>
            <button type="button" className="btn btn-primary go-btn" onClick={handleInstallClick}>
              {t.shareLanding.install}
            </button>
            <span className="go-install-hint">{t.shareLanding.installHint}</span>
          </>
        )}

        <button type="button" className={`btn go-btn go-skip${showButton ? ' btn-ghost' : ' btn-primary'}`} onClick={handleSkipClick}>
          {t.shareLanding.skip}
        </button>
      </div>

      <InstallSheet isOpen={isSheetOpen} platform={platform} onClose={closeSheet} />
    </main>
  );
}