'use client';

import { useEffect } from 'react';
import { isStandalone } from '@/lib/pwa';
import { trackEvent } from '@/lib/trackEvent';

const LAST_PING_KEY = 'zeno-last-standalone-ping';

function alreadyPingedToday(): boolean {
  try {
    const last = window.localStorage.getItem(LAST_PING_KEY);
    if (!last) return false;
    const today = new Date().toISOString().slice(0, 10);
    return last === today;
  } catch {
    return false;
  }
}

function markPingedToday(): void {
  try {
    const today = new Date().toISOString().slice(0, 10);
    window.localStorage.setItem(LAST_PING_KEY, today);
  } catch {
    /* noop */
  }
}

// مفيش أي متصفح بيدي event لما المستخدم يمسح التطبيق. البديل العملي
// الوحيد: نسجّل "الجهاز ده لسه فاتح التطبيق مثبت" مرة كل يوم. لو
// جهاز كان بيبعت بانتظام وبعدين اختفى، ده أقرب مؤشر متاح لتسرّب/حذف
// المستخدمين (مش قياس مباشر، لكنه أفضل ما هو متاح فعليًا).
export function useSessionPing() {
  useEffect(() => {
    if (!isStandalone()) return;
    if (alreadyPingedToday()) return;

    markPingedToday();
    trackEvent('standalone_session');
  }, []);
}
