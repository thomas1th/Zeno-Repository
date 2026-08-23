'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { SearchResult } from '@/types';
import { fmtPrice, fmtProductName } from '@/lib/format';
import { useLocale } from '@/lib/LocaleContext';
import { useShowdown, persistShowdownWinner } from '@/hooks/useShowdown';
import { buildProductShareUrl, shareOrCopyUrl } from '@/lib/share';
import { trackEvent } from '@/lib/trackEvent';

interface ShowdownViewProps {
  items: SearchResult[];
  scopeId: string;
  onExit: () => void;
}

export default function ShowdownView({ items, scopeId, onExit }: ShowdownViewProps) {
  const { t, locale } = useLocale();
  const { showdown } = t;
  const { currentPair, winner, progress, pick, restart } = useShowdown(items);
  // بنستخدمها عشان نعمل أنيميشن "فوز/خسارة" قصيرة قبل ما نتقل فعليًا
  // للزوج الجاي، بدل ما التبديل يحصل فجأة من غير أي حس بصري.
  const [pickedId, setPickedId] = useState<string | number | null>(null);
  // تأكيد بصري بسيط لما لينك مشاركة الفايز يتنسخ للـ clipboard
  // (ديسكتوب أو أي حالة مفيش فيها شيت مشاركة أصلي).
  const [shareCopied, setShareCopied] = useState(false);

  // القرار بيتاخد فعليًا لحظة ما القطعة توصل لآخر الجولة وتتحط عليها
  // تاج "اختيار زينو" — مش لحظة الشراء. المستخدم ممكن يوصل للنتيجة
  // ويقرر يفكر شوية قبل ما يشتري، ومنطقيًا يفضل شايف تاجها في المحفوظات
  // برضه حتى لو قفل من غير ما يدوس "روح اشتريها".
  useEffect(() => {
    if (!winner) return;
    persistShowdownWinner(scopeId, winner.id);
    // لو المقارنة كانت "كل حاجة محفوظة مع بعض" (scope مش بتاع دفعة
    // معينة)، بنسجل الفوز كمان تحت الدفعة الأصلية اللي القطعة دي جاية
    // منها — عشان لما يرجع لشاشة المحفوظات، يلاقيها بارزة في مكانها
    // الطبيعي جوه دفعتها، مش بس في مكان منفصل محدش هيدور عليه.
    const ownGroupId = winner._session?.id;
    if (ownGroupId && ownGroupId !== scopeId) {
      persistShowdownWinner(ownGroupId, winner.id);
    }
  }, [winner, scopeId]);

  // نفس فكرة مشاركة كارت المنتج (رابط /go بدل رابط المتجر مباشرة)،
  // بس هنا بنستخدم نص مخصص بيقول إن ده "اختيار زينو" مش مجرد منتج
  // عادي — عشان اللي بيستقبل اللينك يفهم السياق (ده الفايز من مقارنة).
  const handleShareWinner = async () => {
    if (!winner) return;
    const url = buildProductShareUrl(winner);
    if (!url) return;
    const storeName = winner.store_name_en || winner.store_name_ar || 'Store';
    const priceText = fmtPrice(winner.price, winner.currency, 'en');
    const shareText = showdown.shareWinnerText
      .replace('{name}', fmtProductName(winner.name_en))
      .replace('{price}', priceText)
      .replace('{store}', storeName);

    const outcome = await shareOrCopyUrl({ url, title: fmtProductName(winner.name_en) || 'Zeno', text: shareText });
    if (outcome === 'native') {
      trackEvent('share_winner_native', locale);
    } else if (outcome === 'copied') {
      setShareCopied(true);
      trackEvent('share_winner_copied', locale);
      window.setTimeout(() => setShareCopied(false), 1800);
    }
  };

  if (winner) {
    return (
      <section className="view showdown-view" aria-label="Showdown winner">
        <div className="showdown-reveal">
          <span className="showdown-reveal-crown" aria-hidden="true">
            ✦
          </span>
          <h2 className="showdown-reveal-title">{showdown.winnerTitle}</h2>
          <p className="showdown-reveal-subtitle">
            {showdown.winnerSubtitle.replace('{count}', String(progress.contestants))}
          </p>

          <div className="showdown-reveal-card">
            <div className="showdown-reveal-imgwrap">
              {winner.image_url ? (
                <Image
                  src={winner.image_url}
                  alt={winner.name_en || 'Winning product'}
                  fill
                  sizes="(max-width: 520px) 80vw, 360px"
                  style={{ objectFit: 'contain' }}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="card-img-fallback" aria-label="Image unavailable">
                  <span>{winner.store_name_en || winner.store_name_ar || 'Store'}</span>
                </div>
              )}
            </div>
            <div className="showdown-reveal-info">
              <span className="card-store">{winner.store_name_en || winner.store_name_ar || 'Store'}</span>
              <span className="card-name">{winner.name_en || ''}</span>
              <span className="card-price">{fmtPrice(winner.price, winner.currency, locale)}</span>
            </div>
          </div>

          <div className="showdown-reveal-actions">
            <a
              className="btn btn-primary"
              href={winner.product_url || '#'}
              target="_blank"
              rel="noopener noreferrer"
            >
              {showdown.buyNow}
            </a>
            <button type="button" className="btn btn-ghost" onClick={() => restart(items)}>
              {showdown.playAgain}
            </button>
            <button type="button" className="btn btn-ghost showdown-share" onClick={handleShareWinner}>
              {showdown.shareWinner}
              {shareCopied && <span className="card-share-toast">{t.results.shareCopied}</span>}
            </button>
            <button type="button" className="btn-back showdown-back" onClick={onExit}>
              {showdown.backToSaved}
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!currentPair) return null;
  const [a, b] = currentPair;
  const pairKey = `${a.id}-${b.id}`;

  const handlePick = (chosen: SearchResult) => {
    if (pickedId !== null) return; // منع دبل تاب أثناء أنيميشن الانتقال
    setPickedId(chosen.id);
    window.setTimeout(() => {
      pick(chosen);
      setPickedId(null);
    }, 320);
  };

  const roundLabel = showdown.roundLabel
    .replace('{round}', String(progress.round))
    .replace('{totalRounds}', String(progress.totalRounds));

  const progressPct = Math.round(((progress.matchIndex + (pickedId ? 1 : 0)) / progress.totalMatches) * 100);

  return (
    <section className="view showdown-view" aria-label="Showdown">
      <div className="results-head">
        <button className="btn-back" type="button" onClick={onExit} aria-label={showdown.backToSaved}>
          <span aria-hidden="true">←</span>
          <span>{showdown.backToSaved}</span>
        </button>
      </div>

      <h2 className="showdown-title">{showdown.title}</h2>
      <p className="showdown-hint">{showdown.tapHint}</p>

      <div className="showdown-progress" aria-hidden="true">
        <div className="showdown-progress-bar" style={{ width: `${Math.min(100, Math.max(6, progressPct))}%` }} />
      </div>
      <span className="showdown-round-label">{roundLabel}</span>

      <div className="showdown-vs" key={pairKey}>
        {[a, b].map((item) => {
          const isPicked = pickedId === item.id;
          const isLoser = pickedId !== null && pickedId !== item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`showdown-card${isPicked ? ' showdown-card--winner' : ''}${isLoser ? ' showdown-card--loser' : ''}`}
              onClick={() => handlePick(item)}
              disabled={pickedId !== null}
            >
              <div className="showdown-card-imgwrap">
                {item.image_url ? (
                  <Image
                    src={item.image_url}
                    alt={item.name_en || 'Product'}
                    fill
                    sizes="(max-width: 520px) 42vw, 220px"
                    style={{ objectFit: 'contain' }}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="card-img-fallback" aria-label="Image unavailable">
                    <span>{item.store_name_en || item.store_name_ar || 'Store'}</span>
                  </div>
                )}
              </div>
              <span className="card-name showdown-card-name">{item.name_en || ''}</span>
              <span className="card-price">{fmtPrice(item.price, item.currency, locale)}</span>
            </button>
          );
        })}
        <span className="showdown-vs-badge" aria-hidden="true">
          {showdown.vs}
        </span>
      </div>
    </section>
  );
}
