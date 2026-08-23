'use client';

import { useLocale } from '@/lib/LocaleContext';

interface SourcePickerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onCamera: () => void;
  onGallery: () => void;
}

export default function SourcePickerSheet({ isOpen, onClose, onCamera, onGallery }: SourcePickerSheetProps) {
  const { t } = useLocale();
  const { capture, permission } = t;

  if (!isOpen) return null;

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={handleBackdropClick} role="presentation">
      <div className="sheet source-sheet" role="dialog" aria-modal="true" aria-labelledby="sourceSheetTitle">
        <span className="tape tl small" aria-hidden="true"></span>
        <span className="tape tr small" aria-hidden="true"></span>
        <button className="sheet-handle" aria-label={permission.close} type="button" onClick={onClose}></button>
        <h2 id="sourceSheetTitle" className="sheet-title">
          {capture.pickSourceTitle}
        </h2>

        <div className="source-options">
          <button type="button" className="source-option" onClick={onCamera}>
            <span className="source-option-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="2.5" y="7" width="19" height="13" rx="4" stroke="currentColor" strokeWidth="1.7" />
                <path d="M8 7V5.6a1.6 1.6 0 0 1 1.6-1.6h4.8A1.6 1.6 0 0 1 16 5.6V7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                <circle cx="12" cy="13.4" r="3.4" stroke="currentColor" strokeWidth="1.7" />
              </svg>
            </span>
            <span className="source-option-label">{capture.openCamera}</span>
          </button>

          <button type="button" className="source-option" onClick={onGallery}>
            <span className="source-option-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="3" y="4" width="18" height="16" rx="3.5" stroke="currentColor" strokeWidth="1.7" />
                <circle cx="8.5" cy="9.5" r="1.6" stroke="currentColor" strokeWidth="1.7" />
                <path d="M4.5 16.5 9 12l3.2 3.2L15.5 12 19.5 16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="source-option-label">{capture.selectGallery}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
