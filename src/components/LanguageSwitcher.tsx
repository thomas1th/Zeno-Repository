'use client';

import { useLocale } from '@/lib/LocaleContext';

export default function LanguageSwitcher() {
  const { t, toggleLocale } = useLocale();

  return (
    <button
      type="button"
      className="lang-switch"
      onClick={toggleLocale}
      aria-label="Switch language / تبديل اللغة"
    >
      {t.language.switchTo}
    </button>
  );
}
