'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { useLocale } from '@/lib/LocaleContext';
import { SearchResult } from '@/types';
import { fmtPrice, fmtProductName } from '@/lib/format';
import { useShowdownWinners, clearShowdownWinner } from '@/hooks/useShowdown';
import { groupSavedItemsBySession } from '@/hooks/useSavedProducts';
import { buildCollectionShareUrl, buildProductShareUrl, shareOrCopyUrl } from '@/lib/share';
import { trackEvent } from '@/lib/trackEvent';
import ProductCard from './ProductCard';
import ShowdownView from './ShowdownView';

interface SavedViewProps {
  items: SearchResult[];
  onToggleSave: (result: SearchResult) => void;
  onRemoveItems: (ids: Array<string | number>) => void;
  onBack: () => void;
}

const SHOWDOWN_MIN_ITEMS = 2;
const ALL_SCOPE_ID = '__all__';
// المستخدم لازم يدوس مرتين عشان يمسح دفعة كاملة (منع مسح بالغلط
// بضغطة واحدة) — لو استنى أكتر من كده من غير ما يأكّد، بنرجّع الزرار
// لحالته العادية تلقائيًا.
const CONFIRM_TIMEOUT_MS = 3200;

interface ActiveShowdown {
  scopeId: string;
  items: SearchResult[];
}

export default function SavedView({ items, onToggleSave, onRemoveItems, onBack }: SavedViewProps) {
  const { t, locale } = useLocale();
  const { saved, showdown } = t;
  const [active, setActive] = useState<ActiveShowdown | null>(null);
  // أي مجموعة "باقي الصور" (اللي خسرت) متفتحة دلوقتي — بالمفتاح
  // (sessionId). افتراضيًا كل حاجة مقفولة، عشان اختيار زينو يكون هو
  // اللي واضح فورًا من غير ما تدور وسط باقي الصور.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // sessionId اللي حاليًا في وضع "متأكد إنك عايز تمسح؟" قبل التنفيذ فعليًا.
  const [confirmingGroup, setConfirmingGroup] = useState<string | null>(null);
  // مفتاح فريد لآخر زرار مشاركة "اتنسخ لينكه" (عشان نوري تلميح تأكيد
  // النسخ جنب الزرار الصح بالظبط، مش كل أزرار المشاركة مع بعض).
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const winners = useShowdownWinners();

  const flashCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1800);
  };

  // مشاركة دفعة كاملة (كل قطع الدفعة، والفايز أولًا لو موجود) كلينك
  // واحد بيودّي لصفحة /go/collection — عشان تبعتها لصاحبك يشوفها كلها
  // مرة واحدة بدل ما تبعتله كل منتج لوحده.
  const handleShareGroup = async (group: { sessionId: string; items: SearchResult[] }, champion?: SearchResult) => {
    const orderedItems = champion
      ? [champion, ...group.items.filter((i) => String(i.id) !== String(champion.id))]
      : group.items;
    const url = buildCollectionShareUrl(orderedItems);
    if (!url) return;
    const shareText = saved.shareCollectionText.replace('{count}', String(orderedItems.length));
    const outcome = await shareOrCopyUrl({ url, title: 'Zeno', text: shareText });
    const key = `group-${group.sessionId}`;
    if (outcome === 'native') trackEvent('share_collection_native', locale);
    else if (outcome === 'copied') {
      flashCopied(key);
      trackEvent('share_collection_copied', locale);
    }
  };

  // مشاركة "اختيار زينو" بتاع دفعة معينة لوحده — نفس اللينك اللي
  // بتشاركه شاشة الـ Showdown لحظة الفوز مباشرة (ShowdownView)، بس هنا
  // بتفضل متاحة لما ترجع تفتح المحفوظات تاني وتلاقي التاج محطوط.
  const handleShareWinner = async (champion: SearchResult, groupId: string) => {
    const url = buildProductShareUrl(champion);
    if (!url) return;
    const storeName = champion.store_name_en || champion.store_name_ar || 'Store';
    const priceText = fmtPrice(champion.price, champion.currency, 'en');
    const shareText = showdown.shareWinnerText
      .replace('{name}', fmtProductName(champion.name_en))
      .replace('{price}', priceText)
      .replace('{store}', storeName);
    const outcome = await shareOrCopyUrl({ url, title: fmtProductName(champion.name_en) || 'Zeno', text: shareText });
    const key = `winner-${groupId}`;
    if (outcome === 'native') trackEvent('share_winner_native', locale);
    else if (outcome === 'copied') {
      flashCopied(key);
      trackEvent('share_winner_copied', locale);
    }
  };

  // مشاركة كل حاجة محفوظة مع بعض (كل الدفعات مخلوطة)، مش دفعة واحدة
  // بس — عشان لما تكون عايز تبعت الكوليكشن كله لصاحبك يشوفه.
  const handleShareAll = async () => {
    const url = buildCollectionShareUrl(items);
    if (!url) return;
    const shareText = saved.shareCollectionText.replace('{count}', String(Math.min(items.length, 12)));
    const outcome = await shareOrCopyUrl({ url, title: 'Zeno', text: shareText });
    if (outcome === 'native') trackEvent('share_collection_native', locale);
    else if (outcome === 'copied') {
      flashCopied('all');
      trackEvent('share_collection_copied', locale);
    }
  };

  // بنقسّم القطع المحفوظة لدفعات حسب البحث اللي جابها، بدل ما تفضل
  // كلها مخلوطة مع بعض. كل دفعة ليها زرار مقارنة خاص بيها، فمقارنة
  // التيشرت الأحمر بتفضل بين نتايج التيشرت الأحمر بس.
  const groups = useMemo(() => groupSavedItemsBySession(items), [items]);

  if (active) {
    return <ShowdownView items={active.items} scopeId={active.scopeId} onExit={() => setActive(null)} />;
  }

  const toggleExpanded = (sessionId: string) =>
    setExpanded((prev) => ({ ...prev, [sessionId]: !prev[sessionId] }));

  const handleDeleteGroup = (group: { sessionId: string; items: SearchResult[] }) => {
    if (confirmingGroup !== group.sessionId) {
      // أول دوسة: بس نحط الزرار في وضع التأكيد، من غير أي مسح فعلي.
      setConfirmingGroup(group.sessionId);
      window.setTimeout(() => {
        setConfirmingGroup((current) => (current === group.sessionId ? null : current));
      }, CONFIRM_TIMEOUT_MS);
      return;
    }
    // ثاني دوسة (تأكيد فعلي): امسح كل قطع الدفعة دي مرة واحدة، وامسح
    // تاج "اختيار زينو" المخزّن ليها عشان ميفضلش يتيم في localStorage.
    onRemoveItems(group.items.map((item) => item.id));
    clearShowdownWinner(group.sessionId);
    setConfirmingGroup(null);
  };

  return (
    <section id="view-saved" className="view" aria-label="Saved products">
      <div className="results-head">
        <button className="btn-back" type="button" onClick={onBack} aria-label={saved.back}>
          <span aria-hidden="true">←</span>
          <span>{saved.back}</span>
        </button>
        <span className="results-count">{saved.count.replace('{count}', String(items.length))}</span>
      </div>

      <h2 className="saved-title">{saved.title}</h2>

      {items.length === 0 ? (
        <div className="empty-state">{saved.empty}</div>
      ) : (
        <>
          {groups.map((group) => {
            const championId = winners[group.sessionId];
            const champion = championId ? group.items.find((i) => String(i.id) === championId) : undefined;
            const rest = champion ? group.items.filter((i) => String(i.id) !== championId) : group.items;
            const isExpanded = !!expanded[group.sessionId];

            return (
              <div className="saved-group" key={group.sessionId}>
                <div className="saved-group-head">
                  <div className="saved-group-info">
                    {group.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element -- data URL صغيرة محليًا، مش محتاجة تحسين next/image
                      <img className="saved-group-thumb" src={group.thumbnail} alt="" />
                    ) : (
                      <span className="saved-group-thumb saved-group-thumb--placeholder" aria-hidden="true">
                        ✦
                      </span>
                    )}
                    <span className="saved-group-label">
                      {group.sessionId === '__ungrouped__' ? showdown.groupOther : showdown.groupLabel}
                      <span className="saved-group-count">{showdown.groupCount.replace('{count}', String(group.items.length))}</span>
                    </span>
                  </div>
                  <div className="saved-group-actions">
                    {group.items.length >= SHOWDOWN_MIN_ITEMS && (
                      <button
                        type="button"
                        className="saved-group-compare"
                        onClick={() => setActive({ scopeId: group.sessionId, items: group.items })}
                      >
                        <span aria-hidden="true">✦</span> {champion ? showdown.compareAgain : showdown.compareGroup}
                      </button>
                    )}
                    <button
                      type="button"
                      className="saved-group-share"
                      onClick={() => handleShareGroup(group, champion)}
                    >
                      {saved.share}
                      {copiedKey === `group-${group.sessionId}` && <span className="card-share-toast">{t.results.shareCopied}</span>}
                    </button>
                    <button
                      type="button"
                      className={`saved-group-delete${confirmingGroup === group.sessionId ? ' saved-group-delete--confirm' : ''}`}
                      onClick={() => handleDeleteGroup(group)}
                      aria-label={saved.deleteGroup}
                    >
                      {confirmingGroup === group.sessionId ? saved.deleteConfirm : saved.deleteGroup}
                    </button>
                  </div>
                </div>

                {champion ? (
                  // ------------------------------------------------------------------
                  // "بوديوم" اختيار زينو: الفايز واضح ومنفرد لوحده فوق، وباقي
                  // الصور اللي اتقارنت وخسرت بتتلم جوه قسم مقفول افتراضيًا —
                  // عشان الرسالة تبقى "دي هي" مش "دور تاني وسط 10 صور".
                  // ------------------------------------------------------------------
                  <div className="zeno-pick">
                    <span className="zeno-pick-ribbon">
                      <span aria-hidden="true">✦</span> {showdown.championBadge}
                    </span>
                    <div className="zeno-pick-body">
                      <div className="zeno-pick-imgwrap">
                        {champion.image_url ? (
                          <Image
                            src={champion.image_url}
                            alt={champion.name_en || 'Product'}
                            fill
                            sizes="(max-width: 520px) 34vw, 160px"
                            style={{ objectFit: 'contain' }}
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="card-img-fallback" aria-label="Image unavailable">
                            <span>{champion.store_name_en || champion.store_name_ar || 'Store'}</span>
                          </div>
                        )}
                      </div>
                      <div className="zeno-pick-info">
                        <span className="card-store">{champion.store_name_en || champion.store_name_ar || 'Store'}</span>
                        <span className="card-name">{fmtProductName(champion.name_en)}</span>
                        <span className="card-price">{fmtPrice(champion.price, champion.currency, locale)}</span>
                        <span className="zeno-pick-subtitle">
                          {showdown.spotlightSubtitle.replace('{count}', String(group.items.length))}
                        </span>
                      </div>
                    </div>
                    <div className="zeno-pick-actions">
                      <a
                        className="btn btn-primary zeno-pick-buy"
                        href={champion.product_url || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {showdown.buyNow}
                      </a>
                      <button
                        type="button"
                        className="zeno-pick-share"
                        onClick={() => handleShareWinner(champion, group.sessionId)}
                        aria-label={showdown.shareWinner}
                        title={showdown.shareWinner}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                          <path
                            d="M18 8a3 3 0 1 0-2.83-4H15a3 3 0 0 0 .09 2.6L8.83 9.87a3 3 0 1 0 0 4.26l6.26 3.27A3 3 0 1 0 15.7 16l-6.26-3.27a3 3 0 0 0 0-1.46L15.7 8a3 3 0 0 0 2.3 1Z"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                        </svg>
                        {copiedKey === `winner-${group.sessionId}` && <span className="card-share-toast">{t.results.shareCopied}</span>}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="results-grid">
                    {group.items.map((r, index) => (
                      <ProductCard
                        key={r.id || `${group.sessionId}-${index}`}
                        result={r}
                        priority={index < 4}
                        isSaved
                        onToggleSave={onToggleSave}
                      />
                    ))}
                  </div>
                )}

                {champion && rest.length > 0 && (
                  <>
                    <button type="button" className="saved-rest-toggle" onClick={() => toggleExpanded(group.sessionId)}>
                      {isExpanded ? showdown.hideRest : showdown.showRest.replace('{count}', String(rest.length))}
                      <span aria-hidden="true">{isExpanded ? '▲' : '▼'}</span>
                    </button>
                    {isExpanded && (
                      <div className="results-grid saved-rest-grid">
                        {rest.map((r, index) => (
                          <ProductCard
                            key={r.id || `${group.sessionId}-rest-${index}`}
                            result={r}
                            isSaved
                            onToggleSave={onToggleSave}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}

          {items.length >= SHOWDOWN_MIN_ITEMS && groups.length > 1 && (
            // اختيار ثانوي واعي بس لمين فعلًا عايز يقارن بين دفعات مختلفة
            // مع بعض (مثلًا هيدور على تيشرت عمومًا مش لون معين) — مش
            // الافتراضي، عشان مايحصلش خلط غير مقصود بين بحث وبحث تاني.
            <button
              type="button"
              className="saved-compare-all"
              onClick={() => setActive({ scopeId: ALL_SCOPE_ID, items })}
            >
              {showdown.compareAll}
            </button>
          )}

          {items.length > 0 && (
            // مشاركة كل المحفوظات مع بعض كلينك واحد — مفيد لما تكون
            // عايز تبعت الكوليكشن كله لصاحب/صاحبة تشوفه وتديك رأيها.
            <button type="button" className="saved-compare-all saved-share-all" onClick={handleShareAll}>
              {saved.shareAll}
              {copiedKey === 'all' && <span className="card-share-toast">{t.results.shareCopied}</span>}
            </button>
          )}
        </>
      )}
    </section>
  );
}
