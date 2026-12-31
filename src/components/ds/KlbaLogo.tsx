import { useState } from 'react';
import { appAssetUrl } from '../../lib/assets';

/**
 * Single source of truth for the official KLBA logo.
 */
export const KLBA_LOGO_SRC = '/assets/aistudio/image_a2245cda.png';

interface KlbaLogoProps {
  size?: number;
  className?: string;
}

export function KlbaLogo({ size = 56, className = '' }: KlbaLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        aria-label="Kenya Livestock Breeders Association logo"
        style={{ height: `${size}px`, width: `${size}px` }}
        className={`inline-flex items-center justify-center rounded-full bg-[#3E7D1F] text-white font-bold tracking-tight shrink-0 ring-1 ring-black/10 ${className}`}
      >
        <span style={{ fontSize: Math.max(10, Math.round(size * 0.28)) }}>KLBA</span>
      </span>
    );
  }

  return (
    <img
      src={appAssetUrl(KLBA_LOGO_SRC)}
      alt="Kenya Livestock Breeders Association logo"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ height: `${size}px`, width: `${size}px` }}
      className={`object-contain rounded-full bg-white p-[2px] shrink-0 ring-1 ring-black/10 dark:ring-white/20 shadow-[0_1px_2px_rgba(0,0,0,0.06)] ${className}`}
    />
  );
}
