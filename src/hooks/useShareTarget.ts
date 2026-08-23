'use client';

import { useEffect } from 'react';
import type { GenderFilterValue } from '@/types';

// لازم يتطابقوا مع القيم في src/sw.ts
const SHARE_CACHE_NAME = 'share-target-shared';
const SHARE_CACHE_KEY = '/shared-image';

type HandleFile = (file: File | null, genderOverride?: GenderFilterValue, source?: 'camera' | 'gallery' | 'share') => void | Promise<void>;

/**
 * بيتحقق عند تحميل الصفحة إذا كان المستخدم جه من الـ Share Sheet (مشاركة
 * صورة من تطبيق تاني على Zeno). لو لقى صورة مخزنة في الـ Cache، بياخدها
 * ويبدأ البحث بيها زي أي صورة عادية، وبعدين بيمسحها من الـ Cache عشان
 * ميستخدمهاش تاني في المرة الجاية.
 */
export function useShareTarget(handleFile: HandleFile) {
  useEffect(() => {
    if (typeof window === 'undefined' || !('caches' in window)) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') !== '1') return;

    // ننضف الـ URL فورًا عشان لو المستخدم عمل refresh ما يحاولش يقرأ
    // الصورة تاني من غير داعي.
    window.history.replaceState(null, '', window.location.pathname);

    let cancelled = false;

    (async () => {
      try {
        const cache = await caches.open(SHARE_CACHE_NAME);
        const response = await cache.match(SHARE_CACHE_KEY);
        if (!response || cancelled) return;

        await cache.delete(SHARE_CACHE_KEY);

        const blob = await response.blob();
        const encodedName = response.headers.get('X-Shared-File-Name');
        const fileName = encodedName ? decodeURIComponent(encodedName) : 'shared-image.jpg';
        const file = new File([blob], fileName, { type: blob.type || 'image/jpeg' });

        if (!cancelled) {
          handleFile(file, undefined, 'share');
        }
      } catch {
        // لو حصل أي خطأ في قراءة الصورة المشاركة، منعملش حاجة ونسيب
        // المستخدم يرفع صورة يدويًا زي العادة.
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}