import { SearchResult, GenderFilterValue } from '@/types';

// المتصفحات (وخصوصًا iOS) بتقفل عملية الـ WebView بتاعت الـ PWA تمامًا
// لما تتبعت للخلفية لفترة — ده مش زي تطبيق native بيفضل شغال. يعني
// أي state في الذاكرة (نتايج البحث) بتتمسح خالص، ولما المستخدم يرجع
// للتطبيق بيبقى فعليًا "تشغيل جديد" من الصفر. الحل: نخزّن آخر نتيجة
// بحث في localStorage بمجرد ما توصل، ونرجّعها تلقائيًا عند الفتح لو
// كانت لسه حديثة — بيحس المستخدم إن التطبيق "فاكر" حتى لو فعليًا
// الصفحة اتحمّلت من جديد بالكامل.
const STORAGE_KEY = 'zeno_search_session_v1';

// لو الجلسة أقدم من كده، منرجعهاش تلقائيًا — رجوع المستخدم بعد ساعات
// طويلة (أو يوم تاني) لازم يبقى بحث جديد، مش نتايج قديمة ممكن تكون
// السلعة خلصت أو السعر اتغيّر فيها.
const MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6 ساعات

interface StoredSession {
  results: SearchResult[];
  gender: GenderFilterValue;
  savedAt: number;
}

export function readSearchSession(): { results: SearchResult[]; gender: GenderFilterValue } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed || !Array.isArray(parsed.results) || typeof parsed.savedAt !== 'number') {
      return null;
    }
    if (Date.now() - parsed.savedAt > MAX_AGE_MS) {
      window.localStorage.removeItem(STORAGE_KEY); // جلسة قديمة — منسيبهاش تتلمّ في التخزين من غير داعي
      return null;
    }

    return { results: parsed.results, gender: parsed.gender ?? 'all' };
  } catch {
    // بيانات تالفة أو localStorage معطّل (وضع تصفح خاص مثلاً) — منوقفش
    // التطبيق، نتعامل معاها كإنه مفيش جلسة محفوظة.
    return null;
  }
}

export function writeSearchSession(results: SearchResult[], gender: GenderFilterValue): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: StoredSession = { results, gender, savedAt: Date.now() };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* لو الكتابة فشلت (مساحة ممتلئة مثلاً)، تجربة الجلسة الحالية
       منتأثرش — بس مجرد استعادة تلقائية بعد قفل التطبيق مش هتشتغل. */
  }
}

export function clearSearchSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* تجاهل — مفيش حاجة نعملها لو المسح نفسه فشل. */
  }
}
