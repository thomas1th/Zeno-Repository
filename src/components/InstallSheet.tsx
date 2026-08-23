'use client';

import { useLocale } from '@/lib/LocaleContext';
import { trackEvent } from '@/lib/trackEvent';

interface InstallSheetProps {
  isOpen: boolean;
  platform: 'ios' | 'android' | 'desktop';
  onClose: () => void;
}

// أيقونات صغيرة توضيحية لكل خطوة — بتفرّق شكليًا بين خطوة وخطوة
// وبتلمّح لمكان الزرار فعليًا في المتصفح، بدل ما تكون كل الخطوات
// نص جامد مالوش أي دليل بصري.
const ShareIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 3v12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M8 7l4-4 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M6 12v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const AddHomeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" stroke="currentColor" strokeWidth="1.8" />
    <path d="M12 8v8M8 12h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);
const ConfirmIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
    <path d="M8.5 12.3l2.4 2.4 4.6-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const MenuIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="6" r="1.6" fill="currentColor" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    <circle cx="12" cy="18" r="1.6" fill="currentColor" />
  </svg>
);
const InstallIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 4v10m0 0 3.5-3.5M12 14 8.5 10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5 16v2.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);
const AddressBarIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="2.5" y="6" width="19" height="12" rx="3" stroke="currentColor" strokeWidth="1.8" />
    <path d="M12 9.5v5M9.7 12.2 12 14.5l2.3-2.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const CursorIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6 4.5 18 12l-5.2 1.3L11 19 6 4.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);
const AppWindowIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="4.5" width="18" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
    <path d="M3 9h18" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

const STEP_ICONS: Record<'ios' | 'android' | 'desktop', Array<() => React.JSX.Element>> = {
  ios: [ShareIcon, AddHomeIcon, ConfirmIcon],
  android: [MenuIcon, InstallIcon, ConfirmIcon],
  desktop: [AddressBarIcon, CursorIcon, AppWindowIcon],
};

export default function InstallSheet({ isOpen, platform, onClose }: InstallSheetProps) {
  const { t } = useLocale();
  const { install } = t;

  if (!isOpen) return null;

  const getSteps = () => {
    switch (platform) {
      case 'ios':
        return [install.ios.step1, install.ios.step2, install.ios.step3];
      case 'android':
        return [install.android.step1, install.android.step2, install.android.step3];
      default:
        return [install.desktop.step1, install.desktop.step2, install.desktop.step3];
    }
  };

  const steps = getSteps();
  const icons = STEP_ICONS[platform];

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const handleConfirmDone = () => {
    trackEvent('manual_install_confirmed');
    onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={handleBackdropClick} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="installSheetTitle">
        <button className="sheet-handle" aria-label="Close install guide" type="button" onClick={onClose}></button>
        <div className="sheet-emblem" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 3v12m0 0 4.5-4.5M12 15 7.5 10.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
        <h2 id="installSheetTitle" className="sheet-title">
          {install.title}
        </h2>
        <ol className="sheet-steps">
          {steps.map((stepText, index) => {
            const StepIcon = icons[index];
            return (
              <li key={index}>
                <span className="step-num">{index + 1}</span>
                <span className="step-icon" aria-hidden="true">
                  <StepIcon />
                </span>
                <span>{stepText}</span>
              </li>
            );
          })}
        </ol>
        <button id="btnCloseSheet" className="btn btn-primary sheet-close" type="button" onClick={handleConfirmDone}>
          {install.confirmDone}
        </button>
      </div>
    </div>
  );
}