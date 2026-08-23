'use client';

import { useRef, useState } from 'react';
import { useLocale } from '@/lib/LocaleContext';
import { getPlatform } from '@/lib/pwa';
import { useCameraPermission } from '@/hooks/useCameraPermission';
import { trackEvent } from '@/lib/trackEvent';
import ScanFrame from './ScanFrame';
import GenderFilter from './GenderFilter';
import SourcePickerSheet from './SourcePickerSheet';
import PermissionGuideSheet, { type PermissionGuideContext } from './PermissionGuideSheet';
import type { GenderFilterValue } from '@/types';

interface CaptureViewProps {
  previewUrl: string | null;
  scanning: boolean;
  status: string;
  isError: boolean;
  gender: GenderFilterValue;
  onGenderChange: (value: GenderFilterValue) => void;
  onFileSelected: (file: File, source?: 'camera' | 'gallery') => void;
}

export default function CaptureView({
  previewUrl,
  scanning,
  status,
  isError,
  gender,
  onGenderChange,
  onFileSelected,
}: CaptureViewProps) {
  const { t } = useLocale();
  const { capture } = t;
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [platform] = useState(getPlatform);

  // ==========================================================================
  // ملاحظة مهمة جدًا عن حدود المتصفح نفسه (مش حاجة إحنا بنتحكم فيها):
  // ==========================================================================
  // نافذة إذن الكاميرا *الأصلية* بتاعة النظام مستحيل تتفتح تاني بأمر من
  // أي كود JavaScript بعد ما المستخدم يرفضها مرة — ده قرار أمان متعمد من
  // المتصفح/نظام التشغيل نفسه، ومفيش موقع في الدنيا يقدر يلف عليه. أقصى
  // حاجة نقدر نعملها: نكتشف إن الوصول متمنوع، ونعرض للمستخدم *دليلنا
  // إحنا* اللي بيوضحله إزاي يرجع يسمح من إعدادات هاتفه بنفسه، بدل ما
  // نسيبه يدوس على الزرار وميحصلش أي رد فعل ظاهر.
  //
  // Chrome على أندرويد بيدّينا معرفة دقيقة وموثوقة عن حالة إذن الكاميرا
  // عن طريق الـ Permissions API (useCameraPermission تحت). لكن Safari
  // على iOS ومتصفحات تانية كتير *مش بتدعم* الاستعلام ده أصلًا، فمفيش أي
  // طريقة برمجية 100% موثوقة نكتشف بيها الحجب في المتصفحات دي. عشان كده
  // — بدل ما نحاول "نخمّن" بتوقيتات وأحداث blur/focus (اللي جربناها
  // وطلعت غير موثوقة وسببت مشاكل)، الحل الاحترافي والمضمون هو: زرار
  // مساعدة *ظاهر دايمًا* تحت الأزرار الرئيسية، بيفتح نفس دليل الإصلاح
  // بدوسة واحدة، أيًا كانت حالة الجهاز أو المتصفح. كده المستخدم عنده
  // دايمًا طريقة أكيدة يوصل بيها لحل المشكلة، من غير ما نعتمد على تخمين
  // ممكن يفشل.
  const cameraPermission = useCameraPermission();
  const [showGuide, setShowGuide] = useState(false);
  // شيت اختيار المصدر — بيتفتح لما المستخدم يدوس على الفريم نفسه، بدل
  // ما زرارين "الكاميرا"/"المعرض" يفضلوا ظاهرين طول الوقت تحته.
  const [showSourcePicker, setShowSourcePicker] = useState(false);
  // سياق الدليل الظاهر دلوقتي (كاميرا/معرض) — عشان "جرّب تاني" يرجع
  // يفتح نفس اللي كان المستخدم بيحاول يفتحه، مش الكاميرا بس دايمًا.
  const [guideContext, setGuideContext] = useState<PermissionGuideContext>('camera');

  const openGuide = (context: PermissionGuideContext) => {
    setGuideContext(context);
    setShowGuide(true);
  };

  const handleFrameTap = () => {
    if (scanning) return;
    setShowSourcePicker(true);
  };

  const closeSourcePicker = () => setShowSourcePicker(false);

  const handlePickCamera = () => {
    closeSourcePicker();
    handleCameraClick();
  };

  const handlePickGallery = () => {
    closeSourcePicker();
    handleGalleryClick();
  };

  const handleCameraClick = () => {
    trackEvent('camera_opened');
    // معروف بالتأكيد إنه متمنوع (Chrome/أندرويد بيدّينا القرار ده
    // بثقة) — منضيّعش وقت المستخدم بمحاولة فاشلة، بنعرض الدليل فورًا.
    if (cameraPermission === 'denied') {
      openGuide('camera');
      return;
    }
    // غير كده (مسموح، أول مرة، أو مش معروف)، بنسيب الـ input الأصلي
    // يشتغل عادي تمامًا من غير أي تدخل إضافي — ده أضمن حاجة تخلي
    // النافذة الأصلية تفتح لما تكون متاحة فعلًا.
    cameraInputRef.current?.click();
  };

  const handleGalleryClick = () => {
    trackEvent('gallery_selected');
    galleryInputRef.current?.click();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const source = e.target === cameraInputRef.current ? 'camera' : 'gallery';
      onFileSelected(file, source);
    }
  };

  const closeGuide = () => setShowGuide(false);

  const handleTryAgain = () => {
    closeGuide();
    if (guideContext === 'gallery') {
      handleGalleryClick();
    } else {
      handleCameraClick();
    }
  };

  const handleUseGalleryInstead = () => {
    closeGuide();
    handleGalleryClick();
  };

  return (
    <main id="view-capture" className="view" aria-label="Search by image">
      {/* الهيرو بيفضل مضغوط ومختصر عن قصد: هدفه يوضح فورًا إن زينو
          "بحث بصري ذكي" مش تطبيق كاميرا عادي، من غير ما ياكل مساحة
          كبيرة فوق إطار المسح اللي هو أهم عنصر تفاعلي في الشاشة. */}
      <div className="hero">
        <h1 className="hero-title" dangerouslySetInnerHTML={{ __html: capture.heroTitle }} />
        <p className="hero-subtitle">{capture.heroSubtitle}</p>
      </div>

      <div className="capture-spotlight">
        <GenderFilter value={gender} onChange={onGenderChange} disabled={scanning} />
        <ScanFrame previewUrl={previewUrl} scanning={scanning} onTap={handleFrameTap} />

        <input
          ref={cameraInputRef}
          id="fileInput"
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden-input"
          onChange={handleInputChange}
          disabled={scanning}
        />

        <input
          ref={galleryInputRef}
          id="galleryInput"
          type="file"
          // بعض أجهزة الأندرويد (خصوصًا MIUI/شاومي) بتفتح "الملفات" بدل
          // "المعرض/الصور" لما الـ accept بيبقى "image/*" عام. تحديد أنواع
          // الصور المعروفة صراحةً (بدل النجمة العامة) بيخلي النظام يتعرف
          // عليه كطلب صور تحديدًا، فبيرشّح تطبيق المعرض/الصور كأول خيار
          // في قائمة الاختيار على أغلب الأجهزة. مفيش ضمان 100% لأن اختيار
          // التطبيق الافتراضي في الآخر قرار من نظام التشغيل نفسه، لكن ده
          // أقوى حاجة نقدر نتحكم فيها من الكود.
          accept="image/png,image/jpeg,image/jpg,image/webp,image/heic,image/heif,image/gif"
          className="hidden-input"
          onChange={handleInputChange}
          disabled={scanning}
        />

        {/* أزرار "افتح الكاميرا"/"اختر من المعرض" الثابتة اتشالت من هنا —
            دلوقتي الفريم نفسه هو اللي بتدوس عليه، وشيت الاختيار (تحت)
            هو اللي بيوضّفهم. وقت البحث الفعلي بس بيظهر شريط حالة بسيط
            يوضح إننا بندور، من غير ما يحتاج المستخدم يدوس حاجة. */}
        {scanning && (
          <div className="actions">
            <button id="btnCamera" className="btn btn-primary" type="button" disabled>
              <span className="spinner" aria-hidden="true"></span>
              {capture.searchingBtn}
            </button>
          </div>
        )}

        {cameraPermission === 'denied' ? (
          // حالة أكيدة 100% (المتصفح نفسه بيأكدها): تلميح ظاهر وواضح من
          // غير ما المستخدم يحتاج يدوس الأول عشان يكتشف إن فيه مشكلة.
          <button type="button" className="permission-hint" onClick={() => openGuide('camera')}>
            {capture.cameraBlockedHint}
          </button>
        ) : (
          // شبكة أمان دايمة: في المتصفحات اللي مش بتقدر تأكدلنا حالة
          // الإذن (Safari/iOS وغيرها)، أو لو حصل أي حجب من غير ما نلاحظه،
          // الرابط ده بيفضل موجود ومتاح للمستخدم يدوس عليه بنفسه في أي
          // وقت — حل مضمون 100%، من غير أي اعتماد على تخمين أو توقيت.
          <button type="button" className="permission-hint permission-hint-subtle" onClick={() => openGuide('camera')}>
            {capture.cameraTroubleHint}
          </button>
        )}

        <p id="statusLine" className={`status-line ${isError ? 'error' : ''}`} aria-live="polite">
          {status}
        </p>
      </div>

      <SourcePickerSheet
        isOpen={showSourcePicker}
        onClose={closeSourcePicker}
        onCamera={handlePickCamera}
        onGallery={handlePickGallery}
      />

      <PermissionGuideSheet
        isOpen={showGuide}
        context={guideContext}
        platform={platform}
        onClose={closeGuide}
        onTryAgain={handleTryAgain}
        onUseGalleryInstead={guideContext === 'camera' ? handleUseGalleryInstead : undefined}
      />
    </main>
  );
}