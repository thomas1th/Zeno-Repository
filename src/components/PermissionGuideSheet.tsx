'use client';

import { useLocale } from '@/lib/LocaleContext';

export type PermissionGuideContext = 'camera' | 'gallery';

interface PermissionGuideSheetProps {
  isOpen: boolean;
  context: PermissionGuideContext;
  platform: 'ios' | 'android' | 'desktop';
  onClose: () => void;
  onTryAgain: () => void;
  onUseGalleryInstead?: () => void;
}

export default function PermissionGuideSheet({
  isOpen,
  context,
  platform,
  onClose,
  onTryAgain,
  onUseGalleryInstead,
}: PermissionGuideSheetProps) {
  const { t } = useLocale();
  const { permission } = t;

  if (!isOpen) return null;

  const steps =
    platform === 'ios'
      ? [permission.ios.step1, permission.ios.step2, permission.ios.step3]
      : platform === 'android'
        ? [permission.android.step1, permission.android.step2, permission.android.step3]
        : [permission.desktop.step1, permission.desktop.step2, permission.desktop.step3];

  const title = context === 'camera' ? permission.cameraTitle : permission.galleryTitle;
  const hint = context === 'camera' ? permission.cameraHint : permission.galleryHint;

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={handleBackdropClick} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="permissionSheetTitle">
        <button className="sheet-handle" aria-label={permission.close} type="button" onClick={onClose}></button>
        <h2 id="permissionSheetTitle" className="sheet-title">
          {title}
        </h2>
        <p className="sheet-hint">{hint}</p>
        <ol className="sheet-steps">
          {steps.map((stepText, index) => (
            <li key={index}>
              <span className="step-num">{index + 1}</span>
              <span>{stepText}</span>
            </li>
          ))}
        </ol>
        <button type="button" className="btn btn-primary sheet-close" onClick={onTryAgain}>
          {permission.tryAgain}
        </button>
        {context === 'camera' && onUseGalleryInstead && (
          <button type="button" className="btn btn-ghost sheet-secondary" onClick={onUseGalleryInstead}>
            {permission.useGalleryInstead}
          </button>
        )}
      </div>
    </div>
  );
}
