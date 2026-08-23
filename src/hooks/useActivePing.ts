'use client';

import { useEffect } from 'react';
import { trackEvent } from '@/lib/trackEvent';

const PING_INTERVAL_MS = 60_000;

// "standalone_session" (useSessionPing) بيقول لك بس إن الجهاز فتح
// التطبيق النهارده — بوليان مرة واحدة، مش مدة. الهوك ده بيدّي تقدير
// فعلي لعدد الدقايق: كل ما التبويب يبقى ظاهر وشغّال، بنبعت نبضة كل
// دقيقة. بعدين "ساعات الاستخدام" = عدد النبضات لكل جهاز ÷ 60.
//
// حدود معروفة (مش قياس مثالي، لكنه أفضل ما هو متاح من غير حساب
// مستخدمين): (1) لو نفس الجهاز فاتح أكتر من تبويب/نافذة في نفس
// الوقت، هيتحسب وقت مضاعف. (2) بيقيس "التبويب ظاهر"، مش "المستخدم
// فعليًا بيتفاعل" — تبويب مفتوح وسايبه من غير تفاعل برضو بيتحسب.
export function useActivePing() {
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const tick = () => {
      if (document.visibilityState === 'visible') {
        trackEvent('active_ping');
      }
    };

    const interval = window.setInterval(tick, PING_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, []);
}
