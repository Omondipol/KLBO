/**
 * Single source of truth for the KLBA logo.
 * Replace this path with "/klba-logo.png" once the official PNG is placed in /public/klba-logo.png.
 */
export const KLBA_LOGO_SRC = '/src/assets/images/klba_logo_1798083752442.jpg';

interface KlbaLogoProps {
  size?: number;
  className?: string;
}

export function KlbaLogo({ size = 40, className = '' }: KlbaLogoProps) {
  return (
    <img
      src={KLBA_LOGO_SRC}
      alt="Kenya Livestock Breeders Association logo"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      style={{ height: `${size}px`, width: `${size}px` }}
      className={`object-contain rounded-full bg-white shrink-0 ${className}`}
    />
  );
}
