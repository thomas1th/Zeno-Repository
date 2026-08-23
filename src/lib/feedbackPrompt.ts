const COUNT_KEY = 'zeno-usage-count';
const PROMPTED_KEY = 'zeno-feedback-auto-prompted';

// بيزوّد عداد "عدد عمليات البحث الناجحة" في localStorage وبيرجع القيمة
// الجديدة. مخزّن على الجهاز نفسه، فبيفضل موجود حتى لو المستخدم قفل
// وفتح التطبيق تاني (مش زي state بيتصفر كل session).
export function bumpUsageCount(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const current = Number(window.localStorage.getItem(COUNT_KEY) || '0');
    const next = current + 1;
    window.localStorage.setItem(COUNT_KEY, String(next));
    return next;
  } catch {
    return 0;
  }
}

// هل سبق وظهر طلب الفيدباك التلقائي للمستخدم ده قبل كده؟ (مرة واحدة
// بس طول عمر التطبيق على الجهاز ده — مش مرة كل session).
export function hasAutoPrompted(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(PROMPTED_KEY) === '1';
  } catch {
    return true;
  }
}

export function markAutoPrompted(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROMPTED_KEY, '1');
  } catch {
    /* noop */
  }
}
