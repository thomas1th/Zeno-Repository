'use client';

import { useCallback, useEffect, useState } from 'react';
import { SearchResult } from '@/types';

// كل نتايج البحث بترجع من الباك اند وقت البحث بس — لو المستخدم مسكرش
// التاب وقفل التطبيق، مفيش أي حفظ. عشان كده بنسيب المنتج نفسه (مش بس
// الـ id) مخزّن محليًا، فلما نعرض شاشة "المحفوظات" منحتاجش نرجع نتصل
// بالباك اند تاني أو نضيّع بيانات المنتج (السعر/الصورة/الرابط).
const STORAGE_KEY = 'zeno_saved_products_v1';
const STORAGE_EVENT = 'zeno-saved-products-changed';

function readFromStorage(): SearchResult[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // بيانات تالفة أو localStorage معطّل (وضع تصفح خاص مثلاً) — منوقفش
    // التطبيق، نرجع قايمة فاضية بدل ما نرمي خطأ.
    return [];
  }
}

function writeToStorage(items: SearchResult[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    // بنبعت event مخصوص عشان أي مكان تاني في نفس الصفحة (أو تابات تانية
    // مفتوحة لنفس الموقع) يعرف إن قايمة المحفوظات اتغيرت ويحدّث نفسه.
    window.dispatchEvent(new Event(STORAGE_EVENT));
  } catch {
    /* لو الكتابة فشلت (مساحة ممتلئة مثلاً)، الحالة في الميموري لسه
       شغالة لحد ما الصفحة تتقفل — تجربة المستخدم في الجلسة دي منتأثرش. */
  }
}

export function useSavedProducts() {
  const [savedItems, setSavedItems] = useState<SearchResult[]>([]);

  useEffect(() => {
    setSavedItems(readFromStorage());

    const handleExternalChange = () => setSavedItems(readFromStorage());
    window.addEventListener(STORAGE_EVENT, handleExternalChange);
    window.addEventListener('storage', handleExternalChange); // تابات تانية لنفس الأوريجن
    return () => {
      window.removeEventListener(STORAGE_EVENT, handleExternalChange);
      window.removeEventListener('storage', handleExternalChange);
    };
  }, []);

  const isSaved = useCallback(
    (id: string | number) => savedItems.some((item) => String(item.id) === String(id)),
    [savedItems]
  );

  // toggle واحدة بس لكل حاجة: لو المنتج محفوظ بالفعل بتشيله، لو لأ
  // بتضيفه فوق القايمة (الأحدث أولًا، زي أي "saved" list طبيعية).
  const toggleSave = useCallback((product: SearchResult) => {
    setSavedItems((prev) => {
      const exists = prev.some((item) => String(item.id) === String(product.id));
      const next = exists
        ? prev.filter((item) => String(item.id) !== String(product.id))
        : [product, ...prev];
      writeToStorage(next);
      return next;
    });
  }, []);

  // بتشيل مجموعة IDs مرة واحدة (مش واحد واحد) — مستخدمة لما المستخدم
  // يمسح دفعة بحث كاملة (الفايز + الصور اللي خسرت) من شاشة المحفوظات
  // بضغطة واحدة، بدل ما يفتح كل قطعة ويشيلها لوحدها.
  const removeItems = useCallback((ids: Array<string | number>) => {
    const idSet = new Set(ids.map(String));
    setSavedItems((prev) => {
      const next = prev.filter((item) => !idSet.has(String(item.id)));
      writeToStorage(next);
      return next;
    });
  }, []);

  return { savedItems, isSaved, toggleSave, removeItems };
}

export interface SavedGroup {
  sessionId: string;
  thumbnail?: string;
  items: SearchResult[];
}

const UNGROUPED_KEY = '__ungrouped__';

// بتقسّم القطع المحفوظة لدفعات حسب عملية البحث اللي جابتها (نفس
// الصورة اللي اتصورت/اترفعت) بدل ما تفضل كلها في سلة واحدة. من غير
// كده، لو المستخدم دور على تيشرت أحمر وحفظ منه، وبعدين دور على تيشرت
// أخضر وحفظ منه، هيلاقي نفسه بيقارن الأحمر بالأخضر مع بعض وهو أصلاً
// مقصده كان يقارن بس بين اختيارات نفس البحث. القطع القديمة اللي
// اتحفظت قبل ما الجلسة تتضاف (أو لو الجلسة ضاعت لأي سبب) بتتجمع في
// دفعة واحدة عامة في الآخر بدل ما تختفي.
export function groupSavedItemsBySession(items: SearchResult[]): SavedGroup[] {
  const order: string[] = [];
  const map = new Map<string, SavedGroup>();

  for (const item of items) {
    const key = item._session?.id || UNGROUPED_KEY;
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
      if (!existing.thumbnail && item._session?.thumbnail) existing.thumbnail = item._session.thumbnail;
    } else {
      order.push(key);
      map.set(key, { sessionId: key, thumbnail: item._session?.thumbnail, items: [item] });
    }
  }

  // الدفعة العامة (من غير جلسة) دايمًا آخر واحدة في الترتيب، حتى لو
  // كانت أول حاجة اتحفظت زمنيًا — عشان الدفعات "الحقيقية" (بحث فعلي)
  // تفضل هي الأبرز فوق.
  return order
    .sort((a, b) => (a === UNGROUPED_KEY ? 1 : b === UNGROUPED_KEY ? -1 : 0))
    .map((key) => map.get(key)!);
}
