'use client';

import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { SearchResult } from '@/types';

// ============================================================================
// "زينو بيحسم" — Zeno Showdown
// ----------------------------------------------------------------------------
// بدل ما المستخدم يفضل عايم بين 6-7 قطع محفوظة من غير ما يقرر أي واحدة
// فعلاً هيشتريها (مشكلة الـ decision fatigue الكلاسيكية في أي تطبيق تسوق)،
// بنحول القرار لجولة إقصاء سريعة: قطعتين قدام بعض، يختار واحدة، اللي كسبت
// تكمل للجولة الجاية، لحد ما توصل لقطعة واحدة هي "الاختيار النهائي".
//
// النتيجة النفسية المقصودة:
//  - كل اختيار صغير وسهل (2 بس قدامك) بدل قرار كبير مرهق بين كل القايمة.
//  - Zeigarnik effect: بمجرد ما يبدأ الجولة، فيه ميل نفسي طبيعي إنه يكمل
//    لحد النهاية عشان "يقفل" الحلقة، مش يسيبها نص طريق.
//  - اللحظة النهائية (الكشف عن الفايز) بتدي إحساس حسم وارتياح حقيقي —
//    مش مجرد قايمة تانية، دي "نتيجة".
// ============================================================================

const WINNER_STORAGE_KEY = 'zeno_showdown_winners_v2';
const WINNER_STORAGE_EVENT = 'zeno-showdown-winner-changed';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function totalRoundsFor(n: number): number {
  return Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));
}

interface ShowdownState {
  round: number;
  totalRounds: number;
  contestants: number; // العدد الأصلي اللي بدأ بيه (لعرضه في شاشة الفوز)
  queue: SearchResult[];
  pointer: number;
  nextRoundWinners: SearchResult[];
  winner: SearchResult | null;
}

type ShowdownAction = { type: 'PICK'; winner: SearchResult } | { type: 'RESTART'; items: SearchResult[] };

function buildInitialState(items: SearchResult[]): ShowdownState {
  const queue = shuffle(items);
  return {
    round: 1,
    totalRounds: totalRoundsFor(items.length),
    contestants: items.length,
    queue,
    pointer: 0,
    nextRoundWinners: [],
    winner: queue.length === 1 ? queue[0] : null,
  };
}

// بيتخطى "الباي" (لما يفضل عنصر لوحده من غير منافس في آخر الطابور) —
// بيدخل تلقائي للجولة الجاية من غير ما ندي المستخدم اختيار وهمي بين
// قطعة ونفسها.
function resolveByes(state: ShowdownState): ShowdownState {
  if (state.winner) return state;

  const { queue, round, totalRounds, contestants } = state;
  let { pointer, nextRoundWinners } = state;

  while (pointer < queue.length && pointer === queue.length - 1) {
    nextRoundWinners = [...nextRoundWinners, queue[pointer]];
    pointer += 1;
  }

  if (pointer >= queue.length) {
    if (nextRoundWinners.length <= 1) {
      return {
        round,
        totalRounds,
        contestants,
        queue: nextRoundWinners,
        pointer: 0,
        nextRoundWinners: [],
        winner: nextRoundWinners[0] || null,
      };
    }
    return resolveByes({
      round: round + 1,
      totalRounds,
      contestants,
      queue: nextRoundWinners,
      pointer: 0,
      nextRoundWinners: [],
      winner: null,
    });
  }

  return { round, totalRounds, contestants, queue, pointer, nextRoundWinners, winner: null };
}

function reducer(state: ShowdownState, action: ShowdownAction): ShowdownState {
  switch (action.type) {
    case 'RESTART':
      return resolveByes(buildInitialState(action.items));
    case 'PICK': {
      if (state.winner) return state;
      return resolveByes({
        ...state,
        nextRoundWinners: [...state.nextRoundWinners, action.winner],
        pointer: state.pointer + 2,
      });
    }
    default:
      return state;
  }
}

export interface ShowdownProgress {
  round: number;
  totalRounds: number;
  matchIndex: number; // 0-based داخل الجولة الحالية
  totalMatches: number;
  contestants: number;
}

export function useShowdown(initialItems: SearchResult[]) {
  const [state, dispatch] = useReducer(reducer, initialItems, (items) => resolveByes(buildInitialState(items)));

  const currentPair = useMemo((): [SearchResult, SearchResult] | null => {
    if (state.winner) return null;
    const a = state.queue[state.pointer];
    const b = state.queue[state.pointer + 1];
    return a && b ? [a, b] : null;
  }, [state]);

  const progress: ShowdownProgress = useMemo(
    () => ({
      round: state.round,
      totalRounds: state.totalRounds,
      matchIndex: Math.floor(state.pointer / 2),
      totalMatches: Math.max(1, Math.floor(state.queue.length / 2)),
      contestants: state.contestants,
    }),
    [state]
  );

  const pick = useCallback((winner: SearchResult) => dispatch({ type: 'PICK', winner }), []);
  const restart = useCallback((items: SearchResult[]) => dispatch({ type: 'RESTART', items }), []);

  return { currentPair, winner: state.winner, progress, pick, restart };
}

// ---------------------------------------------------------------------------
// تخزين "الفايز" لكل مجموعة مقارنة على حدة (مش فايز واحد عام للتطبيق
// كله). كل دفعة بحث (أو "قارن كل حاجة") ليها scopeId خاص بيها، فلو
// عملت مقارنة بين تيشرتات حمرا ورشّح زينو واحدة، وبعدين عملت مقارنة
// تانية بين تيشرتات خضرا، الاتنين بيفضلوا متاجين في نفس الوقت — كل
// مجموعة باختيارها، مش آخر مقارنة بس بتمسح اللي قبلها.
// ---------------------------------------------------------------------------

type WinnersMap = Record<string, { id: string; ts: number }>;

function readWinners(): WinnersMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(WINNER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function persistShowdownWinner(scopeId: string, id: string | number) {
  if (typeof window === 'undefined') return;
  try {
    const current = readWinners();
    current[scopeId] = { id: String(id), ts: Date.now() };
    window.localStorage.setItem(WINNER_STORAGE_KEY, JSON.stringify(current));
    window.dispatchEvent(new Event(WINNER_STORAGE_EVENT));
  } catch {
    /* localStorage مش متاح (تصفح خاص مثلاً) — التاج بس مش هيفضل، مفيش تأثير على باقي التطبيق */
  }
}

// بتشيل تاج "اختيار زينو" بتاع دفعة معينة (لما الدفعة كلها بتتمسح من
// المحفوظات، عشان الفوز المخزّن ليها ميفضلش يتيم في localStorage).
export function clearShowdownWinner(scopeId: string) {
  if (typeof window === 'undefined') return;
  try {
    const current = readWinners();
    if (!(scopeId in current)) return;
    delete current[scopeId];
    window.localStorage.setItem(WINNER_STORAGE_KEY, JSON.stringify(current));
    window.dispatchEvent(new Event(WINNER_STORAGE_EVENT));
  } catch {
    /* localStorage مش متاح — مفيش تأثير على باقي التطبيق */
  }
}

// خريطة scopeId -> id المنتج الفايز، بتتحدث تلقائيًا لو اتغيرت (حتى
// من تاب تاني مفتوح لنفس الموقع).
export function useShowdownWinners(): Record<string, string> {
  const [winners, setWinners] = useState<Record<string, string>>({});

  useEffect(() => {
    const load = () => {
      const raw = readWinners();
      const flat: Record<string, string> = {};
      for (const scopeId in raw) flat[scopeId] = raw[scopeId].id;
      setWinners(flat);
    };
    load();
    window.addEventListener(WINNER_STORAGE_EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(WINNER_STORAGE_EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);

  return winners;
}
