'use client';

import { useLocale } from '@/lib/LocaleContext';
import LanguageSwitcher from './LanguageSwitcher';

interface HeaderProps {
  showInstallBtn: boolean;
  onInstallClick: () => void;
  savedCount: number;
  onSavedClick: () => void;
}

export default function Header({ showInstallBtn, onInstallClick, savedCount, onSavedClick }: HeaderProps) {
  const { t } = useLocale();
  const { header, saved } = t;

  return (
    <header className="topbar" aria-label="App header">
      <div className="topbar-row">
        <div className="wordmark" aria-label="Zeno app name">
          <span className="wordmark-mark">◧</span>
          <span>{header.title}</span>
        </div>

        <div className="topbar-actions">
          <LanguageSwitcher />

          <button
            className="saved-btn"
            type="button"
            onClick={onSavedClick}
            aria-label={saved.openLabel}
            title={saved.openLabel}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path
                d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4-7 4V4.5a1 1 0 0 1 1-1Z"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
            {savedCount > 0 && <span className="saved-btn-badge">{savedCount > 99 ? '99+' : savedCount}</span>}
          </button>

          <button
            className={`install-btn${showInstallBtn ? '' : ' install-btn--hidden'}`}
            type="button"
            onClick={onInstallClick}
            aria-label={header.installApp}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M12 3v12m0 0 4.5-4.5M12 15 7.5 10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span>{header.installApp}</span>
          </button>
        </div>
      </div>
      <p className="tagline">{header.tagline}</p>
    </header>
  );
}
