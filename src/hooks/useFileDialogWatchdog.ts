'use client';

import { useCallback, useEffect, useRef } from 'react';

// ==========================================================================
// ليه النسخة القديمة كانت بتفشل بعد أول مرة (السبب الحقيقي):
// ==========================================================================
// في أندرويد، لو فيه أكتر من تطبيق ممكن يفتح صورة (الكاميرا + تطبيقات
// تانية زي مدير الملفات)، النظام بيفتح "قائمة اختيار التطبيق" الأول *قبل*
// ما يفتح الكاميرا فعليًا. فتح القائمة دي لوحده بيعمل blur/visibilitychange
// فورًا — والنسخة القديمة كانت بتاخد أول blur كدليل "الحوار فتح بنجاح"
// وتقفل نفسها فورًا (addEventListener بـ once:true)، حتى لو الكاميرا
// نفسها اتمنعت بعد كده ورجعت الصفحة تاني من غير أي صورة. يعني: أول ضغطة
// كانت بتظهر الدليل صح (لسه محدش ضغط حاجة تفتح أي نافذة)، لكن أي ضغطة
// بعدها كانت بتتلغى المراقبة بمجرد ما قائمة الاختيار (أو أي ومضة نظام
// تانية) تفتح، فمفيش حد بيتابع باقي الرحلة، ومفيش داعي يظهر أي دليل تاني.
//
// الحل: بدل ما نعتمد على "هل فيه أي blur حصل؟" (إشارة ضعيفة وغير دقيقة)،
// بنعتمد على "إمتى الصفحة رجعت تُري (focus/visible) تاني، وبعد قد إيه؟"
// لو الصفحة رجعت *بسرعة جدًا* من غير ما نحصل على ملف — ده مؤشر قوي إن
// حاجة اتمنعت أو اتلغت فورًا (مفيش وقت كافي إن مستخدم فعليًا اتفاعل مع
// كاميرا أو معرض). لو أخدت وقت معقول، يبقى الأرجح إن المستخدم فعليًا
// شاف الكاميرا/المعرض وقرر يلغي بنفسه — وده اختياره، مانعملش أي حاجة.
// ==========================================================================

// لو الصفحة رجعت تُري قبل ما يعدي الوقت ده، يبقى الأرجح جدًا إن حاجة
// اتمنعت أو اتلغت تلقائيًا من غير أي تفاعل حقيقي من المستخدم.
const FAST_RETURN_MS = 900;

// لو مفيش أي إشارة رجوع خالص (لا focus ولا visibilitychange) خلال الوقت
// ده، يبقى الأرجح إن مفتحش أي حاجة أصلًا من الأول (أقوى حالة حجب).
const HARD_TIMEOUT_MS = 1600;

export function useFileDialogWatchdog() {
  const clickTimeRef = useRef(0);
  const resolvedRef = useRef(true);
  const hardTimerRef = useRef<number | null>(null);
  const cleanupRef = useRef<() => void>(() => {});

  const cancel = useCallback(() => {
    resolvedRef.current = true;
    if (hardTimerRef.current !== null) {
      window.clearTimeout(hardTimerRef.current);
      hardTimerRef.current = null;
    }
    cleanupRef.current();
    cleanupRef.current = () => {};
  }, []);

  // hasFileNow: دالة بترجع true لو المستخدم فعلًا اختار ملف (بنستخدمها
  // عشان نفرّق "رجع بسرعة وما اختارش حاجة" (=محتمل حجب) عن "اختار صورة
  // بسرعة" (=نجاح، مش حجب). onLikelyBlocked: بينفّذ لو قررنا إن الأرجح
  // إن حاجة اتمنعت.
  const watch = useCallback(
    (onLikelyBlocked: () => void, hasFileNow: () => boolean) => {
      cancel();
      resolvedRef.current = false;
      clickTimeRef.current = Date.now();

      const resolveOnce = () => {
        if (resolvedRef.current) return;
        // بنستنى تك واحد بسيط عشان نضمن إن أي حدث change على الـ input
        // (لو المستخدم فعلًا اختار ملف) يتنفذ الأول قبل ما نحكم.
        window.setTimeout(() => {
          if (resolvedRef.current) return;
          cancel();
          if (hasFileNow()) return; // نجاح واضح — مفيش حجب

          const elapsed = Date.now() - clickTimeRef.current;
          if (elapsed < FAST_RETURN_MS) {
            onLikelyBlocked();
          }
          // غير كده: المستخدم فعليًا شاف الكاميرا/المعرض ولغى بنفسه —
          // ده اختياره، مانتدخلش.
        }, 50);
      };

      const onVisibilityChange = () => {
        if (document.visibilityState === 'visible') resolveOnce();
      };
      const onFocus = () => resolveOnce();

      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('focus', onFocus);
      cleanupRef.current = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('focus', onFocus);
      };

      // شبكة أمان أخيرة: لو مفيش أي إشارة رجوع خالص (حجب صامت 100%)،
      // بنعرض الدليل برضو بدل ما نفضل مستنيين للأبد.
      hardTimerRef.current = window.setTimeout(() => {
        if (resolvedRef.current) return;
        cancel();
        if (!hasFileNow()) onLikelyBlocked();
      }, HARD_TIMEOUT_MS);
    },
    [cancel]
  );

  useEffect(() => cancel, [cancel]);

  return { watch, cancel };
}
