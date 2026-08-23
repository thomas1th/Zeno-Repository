'use client';

import { useLocale } from '@/lib/LocaleContext';

interface ScanFrameProps {
  previewUrl: string | null;
  scanning: boolean;
  onTap?: () => void;
}

export default function ScanFrame({ previewUrl, scanning, onTap }: ScanFrameProps) {
  const { t } = useLocale();
  const { capture } = t;
  const tappable = Boolean(onTap) && !scanning;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!tappable) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onTap?.();
    }
  };

  return (
    <div
      className={`scanframe ${scanning ? 'scanning' : ''} ${tappable ? 'tappable' : ''}`}
      id="scanframe"
      role={tappable ? 'button' : undefined}
      tabIndex={tappable ? 0 : undefined}
      aria-label={tappable ? capture.pickSourceTitle : undefined}
      onClick={tappable ? onTap : undefined}
      onKeyDown={handleKeyDown}
    >
      <span className="corner ctl" aria-hidden="true"></span>
      <span className="corner ctr" aria-hidden="true"></span>
      <span className="corner cbl" aria-hidden="true"></span>
      <span className="corner cbr" aria-hidden="true"></span>
      <span className="sparkle s1" aria-hidden="true">✦</span>
      <span className="sparkle s2" aria-hidden="true">✧</span>
      <span className="sparkle s3" aria-hidden="true">✦</span>

      {tappable && !previewUrl && (
        <span className="tap-badge" aria-hidden="true">
          <span className="tap-badge-sparkle">✦</span>
          {capture.tapHint}
        </span>
      )}

      {previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img id="previewImg" className="preview-img" src={previewUrl} alt={capture.placeholder} decoding="async" />
      ) : (
        <div id="scanIdle" className="scan-idle">
          <span className="scan-idle-glow" aria-hidden="true"></span>
          <svg className="mascot-cam" width="52" height="52" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <defs>
              <linearGradient id="scanIdleGradient" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2f7bff" />
                <stop offset="55%" stopColor="#4fa8ff" />
                <stop offset="100%" stopColor="#ffcc4d" />
              </linearGradient>
            </defs>
            {/* body */}
            <rect x="2.5" y="7" width="19" height="13" rx="4" stroke="url(#scanIdleGradient)" strokeWidth="1.6" />
            {/* viewfinder bump */}
            <path d="M8 7V5.6a1.6 1.6 0 0 1 1.6-1.6h4.8A1.6 1.6 0 0 1 16 5.6V7" stroke="url(#scanIdleGradient)" strokeWidth="1.6" strokeLinecap="round" />
            {/* winking eye (lens) */}
            <circle className="mascot-lens" cx="9" cy="13.4" r="3" stroke="url(#scanIdleGradient)" strokeWidth="1.6" />
            <circle className="mascot-lens-pupil" cx="9" cy="13.4" r="1" fill="url(#scanIdleGradient)" />
            <path className="mascot-wink" d="M15.4 13.4c.9-.9 2.3-.9 3.2 0" stroke="url(#scanIdleGradient)" strokeWidth="1.6" strokeLinecap="round" />
            {/* flash */}
            <circle cx="18.4" cy="9.4" r="0.9" fill="var(--gold)" />
          </svg>
          <span>{capture.placeholder}</span>
        </div>
      )}
    </div>
  );
}