'use client';

import { useEffect, useState } from 'react';

export type CameraPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

// المشكلة الأصلية: لما المستخدم يرفض إذن الكاميرا مرة، المتصفح مابيعيدش
// عرض الـ prompt تاني أبدًا عند أي دوسة بعد كده — بيسيبها من غير أي رد
// فعل ظاهر، فحس المستخدم إن الزرار "مش شغال". هنا بنستخدم Permissions API
// عشان نعرف حالة الإذن *قبل* ما نحاول نفتح الكاميرا، ونرد بدليل إصلاح
// واضح بدل الصمت. الـ query دي حية كمان: أي تغيير للإذن (حتى لو حصل من
// إعدادات الموقع في تاب تاني) بيوصلنا فورًا عن طريق onchange.
export function useCameraPermission(): CameraPermissionState {
  const [state, setState] = useState<CameraPermissionState>('prompt');

  useEffect(() => {
    let status: PermissionStatus | null = null;
    let cancelled = false;

    async function query() {
      if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
        if (!cancelled) setState('unsupported');
        return;
      }
      try {
        status = await navigator.permissions.query({ name: 'camera' as PermissionName });
        if (cancelled) return;
        setState(status.state as CameraPermissionState);
        status.onchange = () => {
          if (status) setState(status.state as CameraPermissionState);
        };
      } catch {
        // بعض المتصفحات (سفاري على iOS/macOS مثلًا) مش بتعرف اسم 'camera'
        // في الـ Permissions API أصلًا وبترمي — بنرجع 'unsupported' بدل
        // ما نكسر التطبيق، وبنعتمد على المراقبة الاحتياطية (watchdog) بدلًا.
        if (!cancelled) setState('unsupported');
      }
    }

    query();
    return () => {
      cancelled = true;
      if (status) status.onchange = null;
    };
  }, []);

  return state;
}
