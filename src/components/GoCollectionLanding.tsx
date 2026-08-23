'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useLocale } from '@/lib/LocaleContext';
import { useInstall } from '@/hooks/useInstall';
import { fmtPrice, fmtProductName } from '@/lib/format';
import { trackEvent } from '@/lib/trackEvent';
import { CollectionShareItem } from '@/lib/share';
import InstallSheet from '@/components/InstallSheet';

export interface GoCollectionLandingProps {
  items: CollectionShareItem[];
}

// نفس فكرة GoLanding (صفحة /go) بس لمجموعة قطع مع بعض بدل قطعة واحدة —
// بتفتح من لينك "شارك الكوليكشن" (SavedView) أو "شارك اختيار زينو"
// لما بيكون فيه أكتر من قطعة. كل قطعة تقدر تتفتح لوحدها عند المتجر،
// وفيه اختيار عام في الآخر يجرب تطبيق زينو.
export default function GoCollectionLanding({ items }: GoCollectionLandingProps) {
  const { t, locale } = useLocale();
  const { showButton, isSheetOpen, platform, promptInstall, closeSheet } = useInstall();
  const hasTrackedView = useRef(false);

  useEffect(() => {
    if (hasTrackedView.current || items.length === 0) return;
    hasTrackedView.current = true;
    trackEvent('collection_landing_view', locale);
  }, [items.length, locale]);

  const handleInstallClick = () => {
    trackEvent('collection_landing_install_click', locale);
    promptInstall();
  };

  const handleItemClick = () => {
    trackEvent('collection_landing_item_click', locale);
  };

  if (items.length === 0) {
    return (
      <main className="go-landing">
        <div className="go-card">
          <div className="go-emblem" aria-hidden="true">◧</div>
          <h1 className="go-title">{t.collectionLanding.invalidTitle}</h1>
          <p className="go-subtitle">{t.collectionLanding.invalidSubtitle}</p>
          <Link className="btn btn-primary go-btn" href="/">
            {t.collectionLanding.openZeno}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="go-landing">
      <div className="go-card go-card--collection">
        <div className="go-emblem" aria-hidden="true">◧</div>
        <span className="go-eyebrow">{t.collectionLanding.eyebrow}</span>
        <h1 className="go-title">{t.collectionLanding.title.replace('{count}', String(items.length))}</h1>
        <p className="go-subtitle">{t.collectionLanding.subtitle}</p>

        <ul className="go-collection-list">
          {items.map((item, index) => {
            const name = fmtProductName(item.n);
            const priceText = item.p != null ? fmtPrice(item.p, item.c, locale) : '';
            return (
              <li key={`${item.u}-${index}`} className="go-collection-item">
                {item.i && (
                  <div className="go-collection-img-wrap">
                    <Image
                      src={item.i}
                      alt={name || 'Product'}
                      fill
                      sizes="52px"
                      style={{ objectFit: 'cover' }}
                      referrerPolicy="no-referrer"
                      unoptimized
                    />
                  </div>
                )}
                <div className="go-product-info">
                  {name && <span className="go-product-name">{name}</span>}
                  <span className="go-product-meta">
                    {priceText}
                    {priceText && item.s ? ' · ' : ''}
                    {item.s}
                  </span>
                </div>
                <a
                  className="go-collection-view"
                  href={item.u}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleItemClick}
                >
                  {t.collectionLanding.viewItem}
                </a>
              </li>
            );
          })}
        </ul>

        {showButton && (
          <>
            <button type="button" className="btn btn-primary go-btn" onClick={handleInstallClick}>
              {t.collectionLanding.install}
            </button>
            <span className="go-install-hint">{t.collectionLanding.installHint}</span>
          </>
        )}
      </div>

      <InstallSheet isOpen={isSheetOpen} platform={platform} onClose={closeSheet} />
    </main>
  );
}
