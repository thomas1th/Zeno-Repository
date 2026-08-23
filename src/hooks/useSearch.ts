'use client';

import { useRef, useState } from 'react';
import { useLocale } from '@/lib/LocaleContext';
import { bumpUsageCount } from '@/lib/feedbackPrompt';
import { createThumbnailDataUrl } from '@/lib/thumbnail';
import { readSearchSession, writeSearchSession, clearSearchSession } from '@/lib/searchSession';
import { trackEvent } from '@/lib/trackEvent';
import { SearchResult, SearchResponse, GenderFilterValue } from '@/types';


const MAX_UPLOAD_DIMENSION = 1600;
const UPLOAD_JPEG_QUALITY = 0.85;
 
const COMPRESSION_SKIP_THRESHOLD_BYTES = 700 * 1024;


async function prepareImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= COMPRESSION_SKIP_THRESHOLD_BYTES) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const targetWidth = Math.round(bitmap.width * scale);
    const targetHeight = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();

    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', UPLOAD_JPEG_QUALITY)
    );

    // لو المضغوط لأي سبب طلع أكبر من الأصلي، منستخدموش.
    if (!blob || blob.size >= file.size) return file;

    const baseName = (file.name || 'query').replace(/\.[^./\\]+$/, '');
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export function useSearch() {
  const { t } = useLocale();
  const { capture, errors } = t;

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState('');
  const [isError, setIsError] = useState(false);
  // لو فيه جلسة بحث حديثة (آخر 6 ساعات) اتخزنت قبل ما التطبيق يتقفل
  // من النظام، نرجّعها هنا بدل ما نبدأ من الصفر — ده اللي بيخلي
  // المستخدم يحس إن التطبيق "فاكر" حتى لو فعليًا اتقفل وفتح تاني.
  const [results, setResults] = useState<SearchResult[] | null>(() => readSearchSession()?.results ?? null);
  const [gender, setGenderState] = useState<GenderFilterValue>(() => readSearchSession()?.gender ?? 'all');
  const [searchCount, setSearchCount] = useState(0);
  const lastFileRef = useRef<File | null>(null);
  const requestIdRef = useRef(0);
  // بتفضل نفس القيمة لو المستخدم غيّر فلتر الجندر بس على نفس الصورة
  // (نفس عملية البحث فعليًا)، وبتتجدد بس لما صورة جديدة تتبعت.
  const sessionRef = useRef<{ id: string; thumbnail?: string } | null>(null);

  const handleFile = async (file: File | null, genderOverride?: GenderFilterValue, source?: 'camera' | 'gallery' | 'share') => {
    if (!file) return;
    const isNewSearch = lastFileRef.current !== file;
    lastFileRef.current = file;

    const activeGender = genderOverride ?? gender;
    const thisRequestId = ++requestIdRef.current; // أحدث طلب دايمًا بياخد رقم أعلى

    // صورة جديدة = عملية بحث جديدة = "دفعة" جديدة لو المستخدم حفظ حاجة
    // منها. بيتولّد ID فريد لها + صورة مصغّرة (بالتوازي مع طلب البحث
    // نفسه) عشان نقدر نميّزها بعدين في شاشة المحفوظات.
    if (isNewSearch) {
      sessionRef.current = { id: crypto.randomUUID(), thumbnail: undefined };
    }
    const thumbnailPromise = isNewSearch
      ? createThumbnailDataUrl(file)
      : Promise.resolve(sessionRef.current?.thumbnail);
    const sessionForThisSearch = sessionRef.current;

    setResults(null);
    setIsError(false);

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);

    setScanning(true);
    setStatus(capture.searching);

    try {
      if (file.size === 0) {
        throw new Error(errors.emptyImage);
      }

      const uploadFile = await prepareImageForUpload(file);

      // لو المستخدم عمل reset أو بعت طلب تاني وإحنا لسه بنضغط الصورة،
      // منكملش نبعت طلب بقى قديم.
      if (thisRequestId !== requestIdRef.current) return;

      const formData = new FormData();
      formData.append('image', uploadFile, uploadFile.name || 'query.jpg');
      formData.append('top_k', '60');
      if (activeGender !== 'all') {
        formData.append('gender', activeGender);
      }

      const response = await fetch('/api/search', {
        method: 'POST',
        body: formData,
      });

      let data: SearchResponse;
      try {
        data = await response.json();
      } catch {
        throw new Error(errors.apiFailed.replace('{error}', response.statusText || 'Unknown error'));
      }

      // لو فيه طلب أحدث اتبعت بعد ده (المستخدم غيّر الفلتر بسرعة)، نتجاهل
      // الرد ده حتى لو رجع بعده — عشان النتايج المعروضة تفضل مطابقة
      // لآخر فلتر اختاره المستخدم فعليًا.
      if (thisRequestId !== requestIdRef.current) {
        return;
      }

      if (!response.ok) {
        throw new Error(data.error || errors.apiFailed.replace('{error}', 'Unknown error'));
      }

      // الصورة المصغّرة اتولدت بالتوازي مع طلب البحث — دلوقتي الاتنين
      // خلصوا. بنلزّق الجلسة (id + thumbnail) بكل نتيجة قبل ما نعرضها،
      // عشان لو المستخدم حفظ أي حاجة منها، شاشة "المحفوظات" تقدر بعدين
      // تعرف إنها جت من عملية البحث دي بالظبط (ومتخلطهاش مع بحث تاني).
      const resolvedThumbnail = await thumbnailPromise;
      if (thisRequestId !== requestIdRef.current) return; // طلب اتلغى وإحنا مستنيين الصورة المصغّرة

      const session = sessionForThisSearch ? { ...sessionForThisSearch, thumbnail: resolvedThumbnail } : undefined;
      const resultsWithSession = (data.results || []).map((r) => ({ ...r, _session: session }));

      setResults(resultsWithSession);
      setStatus('');
      writeSearchSession(resultsWithSession, activeGender);

      // بنعدّ بس على البحث "الجديد" (صورة جديدة)، مش على إعادة الفلترة
      // بالجندر لنفس الصورة، عشان العداد يعكس عدد مرات الاستخدام الفعلي.
      if (!genderOverride) {
        setSearchCount(bumpUsageCount());
        trackEvent('search_performed', undefined, {
          source: source ?? 'unknown',
          results_count: resultsWithSession.length,
          gender: activeGender,
        });
      }
    } catch (err) {
      if (thisRequestId !== requestIdRef.current) {
        return; // طلب قديم فشل بعد ما طلب أحدث بدأ — منعرضش خطأه
      }
      setIsError(true);
      const errMsg = err instanceof Error ? err.message : String(err);
      setStatus(capture.searchFailed.replace('{error}', errMsg));
    } finally {
      if (thisRequestId === requestIdRef.current) {
        setScanning(false);
      }
    }
  };

  const resetSearch = () => {
    requestIdRef.current += 1; // يلغي أي طلب لسه شغال في الخلفية
    setResults(null);
    setPreviewUrl(null);
    setStatus('');
    setIsError(false);
    setScanning(false);
    lastFileRef.current = null;
    clearSearchSession();
  };

  const setGender = (value: GenderFilterValue) => {
    setGenderState(value);
    // If we already have results for the current image, re-run the search
    // with the new filter instead of making the user re-scan the item.
    if (lastFileRef.current && results !== null) {
      handleFile(lastFileRef.current, value);
    }
  };

  return {
    previewUrl,
    scanning,
    status,
    isError,
    results,
    gender,
    setGender,
    handleFile,
    resetSearch,
    searchCount,
  };
}