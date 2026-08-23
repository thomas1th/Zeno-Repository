'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { content, type Locale } from './content';

const COOKIE_KEY = 'zeno-locale';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // سنة — نفس مدة تخزين اللغة قبل كده في localStorage

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: (typeof content)['en']; // النصوص المترجمة بتاعة اللغة الحالية
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

interface LocaleProviderProps {
  children: React.ReactNode;
  // اللغة بتتحدد على السيرفر (من كوكيز أو من Accept-Language) في
  // layout.tsx وبتتبعت هنا كـ prop — يعني أول render في العميل
  // مطابق تمامًا للي السيرفر بعته من الأول. مفيش حاجة نصححها بعد
  // كده، فمحتاجينش نخبي المحتوى لحد ما الـ JS يشتغل زي الأول.
  initialLocale: Locale;
}

export function LocaleProvider({ children, initialLocale }: LocaleProviderProps) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    document.documentElement.lang = locale === 'ar' ? 'ar' : 'en';
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    // بنكتب كوكيز (مش localStorage) عشان السيرفر يقدر يقرأها في
    // الزيارة الجاية ويبعت اللغة الصح من أول HTML، مش بس المتصفح.
    document.cookie = `${COOKIE_KEY}=${next}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`;
  };

  const toggleLocale = () => setLocale(locale === 'ar' ? 'en' : 'ar');

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale, toggleLocale, t: content[locale] }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error('useLocale لازم يتنادى جوه LocaleProvider');
  }
  return ctx;
}