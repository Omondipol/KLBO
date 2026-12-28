/**
 * Single source of truth for the official KLBA logo.
 */
export const KLBA_LOGO_SRC = '/assets/aistudio/image_a2245cda.png';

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
