import { useState } from 'react';
import { WifiOff } from 'lucide-react';
import { appAssetUrl } from '../../lib/assets';
import type { BreedVisualProfile } from '../../domain/types';

function AnimalSilhouetteSvg({ profile }: { profile: BreedVisualProfile }) {
  const { silhouette, coatPrimary, coatSecondary = '#F5F2EB', pattern } = profile;
  const clipId = `coat-${silhouette}-${coatPrimary.replace('#', '')}-${pattern}`;
  const isLightBody = ['#EAE4D8', '#DFDBD3', '#E3D9C8', '#EFECE6', '#F2EFEA'].includes(coatPrimary);
  const strokeColor = isLightBody ? 'rgba(30,41,59,0.35)' : 'rgba(15,23,42,0.22)';

  const renderMarkings = () => {
    if (pattern === 'spotted') {
      return (
        <>
          <ellipse cx="118" cy="76" rx="22" ry="15" fill={coatSecondary} opacity="0.95" />
          <ellipse cx="164" cy="94" rx="18" ry="13" fill={coatSecondary} opacity="0.92" />
          <ellipse cx="86" cy="96" rx="15" ry="11" fill={coatSecondary} opacity="0.9" />
          <rect x="78" y="102" width="12" height="32" fill={coatSecondary} opacity="0.95" />
          <rect x="166" y="102" width="12" height="32" fill={coatSecondary} opacity="0.95" />
        </>
      );
    }
    if (pattern === 'white_face') {
      return (
        <>
          <ellipse cx="64" cy="72" rx="18" ry="22" fill={coatSecondary} />
          <rect x="72" y="104" width="90" height="14" rx="7" fill={coatSecondary} opacity="0.9" />
          <rect x="116" y="72" width="16" height="18" rx="6" fill={coatSecondary} opacity="0.88" />
        </>
      );
    }
    if (pattern === 'black_head') {
      return <ellipse cx="64" cy="70" rx="26" ry="28" fill={coatSecondary} />;
    }
    if (pattern === 'gradient') {
      return (
        <>
          <ellipse cx="152" cy="74" rx="34" ry="22" fill={coatSecondary} opacity="0.22" />
          <ellipse cx="70" cy="72" rx="20" ry="18" fill={coatSecondary} opacity="0.25" />
        </>
      );
    }
    return null;
  };

  const renderShape = () => {
    switch (silhouette) {
      case 'chicken':
        return (
          <g>
            {/* Comb */}
            <path d="M98 46c2-8 10-8 12-2 3-5 10-3 10 4 4-2 8 2 6 7h-28v-9z" fill="#B91C1C" />
            {/* Body */}
            <path
              d="M90 66c4-14 26-18 32-4 5 12 24 14 42 4 6-4 14-8 18-16 4 10 2 24-8 34 8 4 12 10 10 14-14 14-36 22-58 18-24-4-40-20-36-50z"
              fill={coatPrimary}
              stroke={strokeColor}
              strokeWidth="1.5"
            />
            {/* Tail feathers */}
            <path d="M168 62c12-12 24-10 28 2-6-2-14 2-18 10 10-6 20-2 22 8-12-2-22 2-28 12" fill={coatSecondary} />
            {/* Wing accent */}
            <path d="M112 86c14-10 34-6 42 6-14 10-32 8-42-6z" fill={coatSecondary} opacity="0.45" />
            {/* Beak */}
            <path d="M90 62l-11 4 10 5z" fill="#D97706" />
            {/* Legs */}
            <path d="M116 116l-2 24m-6 0h12m18-23l2 23m-6 0h12" stroke="#B45309" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="99" cy="59" r="2.2" fill="#111827" />
          </g>
        );
      case 'pig':
        return (
          <g>
            {/* Body */}
            <path
              d="M52 80c0-18 18-26 44-26h58c24 0 38 12 38 28 0 18-14 28-36 28H92c-18 0-32-6-38-16l-10-2c-3-1-4-4-4-7 0-4 3-6 12-5z"
              fill={coatPrimary}
              stroke={strokeColor}
              strokeWidth="1.5"
            />
            {/* Saddle band */}
            <rect x="108" y="54" width="22" height="56" fill={coatSecondary} opacity="0.2" />
            {/* Ear */}
            <path d="M68 58l14-10 2 18z" fill={coatSecondary} opacity="0.65" />
            {/* Legs */}
            <path d="M84 108v26M104 108v26M152 108v26M172 108v26" stroke={coatPrimary} strokeWidth="9" strokeLinecap="round" />
            <path d="M84 108v26M104 108v26M152 108v26M172 108v26" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
            {/* Curly tail */}
            <path d="M192 78c8-6 12 4 4 8" fill="none" stroke={coatSecondary} strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="66" cy="73" r="2.2" fill="#1F2937" />
          </g>
        );
      case 'sheep':
        return (
          <g>
            <defs>
              <clipPath id={clipId}>
                <path d="M78 66c6-12 22-18 46-18h36c20 0 34 10 34 26s-10 28-28 30H94c-14 0-22-10-22-24 0-5 2-10 6-14z" />
              </clipPath>
            </defs>
            <path d="M84 100v32M102 102v30M156 102v30M174 100v32" stroke="#2D3136" strokeWidth="6.5" strokeLinecap="round" />
            <path
              d="M78 66c6-12 22-18 46-18h36c20 0 34 10 34 26s-10 28-28 30H94c-14 0-22-10-22-24 0-5 2-10 6-14z"
              fill={coatPrimary}
              stroke={strokeColor}
              strokeWidth="1.5"
            />
            <g clipPath={`url(#${clipId})`}>{renderMarkings()}</g>
            <path d="M80 62l-26-4c-8 1-14 8-12 16 1 6 8 10 16 8l24-4" fill={pattern === 'black_head' ? coatSecondary : coatPrimary} stroke={strokeColor} strokeWidth="1.2" />
            <path d="M70 59l-10-6 4 11z" fill={pattern === 'black_head' ? coatSecondary : coatPrimary} />
          </g>
        );
      case 'goat':
        return (
          <g>
            <path d="M88 96v36M106 98v34M154 98v34M170 96v36" stroke={coatPrimary} strokeWidth="5" strokeLinecap="round" />
            <path
              d="M78 68c8-10 24-14 48-12h34c16 0 28 8 28 20 0 12-8 22-24 24H96c-14 0-22-8-22-20 0-4 1-8 4-12z"
              fill={coatPrimary}
              stroke={strokeColor}
              strokeWidth="1.5"
            />
            {/* Neck & head */}
            <path d="M86 68l-18-24-22 6c-4 2-4 8 2 10l20 4 10 18z" fill={coatPrimary} stroke={strokeColor} strokeWidth="1.4" />
            <path d="M68 44l10-12M74 46l12-8" stroke="#6B5E51" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M188 68l10-12" stroke={coatPrimary} strokeWidth="4" strokeLinecap="round" />
          </g>
        );
      case 'longhorn':
        return (
          <g>
            <defs>
              <clipPath id={clipId}>
                <path d="M52 72l14-14h108c16 0 24 10 24 26 0 16-8 26-24 26H86c-12 0-22-6-28-14l-14-4c-4-1-4-8 0-12z" />
              </clipPath>
            </defs>
            <path d="M86 106v30M106 106v30M162 106v30M180 106v30" stroke={coatPrimary} strokeWidth="6" strokeLinecap="round" />
            {/* Dramatic Ankole lyre horns */}
            <path d="M62 56C44 40 38 18 52 10" fill="none" stroke="#E7DFD3" strokeWidth="5.5" strokeLinecap="round" />
            <path d="M72 54C78 32 94 14 114 12" fill="none" stroke="#D9CEBC" strokeWidth="5.5" strokeLinecap="round" />
            <path d="M62 56C44 40 38 18 52 10M72 54C78 32 94 14 114 12" fill="none" stroke="rgba(45,35,25,0.22)" strokeWidth="1.2" strokeLinecap="round" />
            <path
              d="M52 72l14-14h108c16 0 24 10 24 26 0 16-8 26-24 26H86c-12 0-22-6-28-14l-14-4c-4-1-4-8 0-12z"
              fill={coatPrimary}
              stroke={strokeColor}
              strokeWidth="1.5"
            />
            <g clipPath={`url(#${clipId})`}>{renderMarkings()}</g>
            <path d="M198 76l6 34" stroke={coatSecondary} strokeWidth="2.5" strokeLinecap="round" />
          </g>
        );
      case 'zebu_cow':
        return (
          <g>
            <defs>
              <clipPath id={clipId}>
                <path d="M46 72l16-14c12-12 24-18 36-18 10 0 16 10 22 14h52c16 0 26 10 26 28 0 16-10 28-26 28H88c-14 0-24-6-32-16l-14-4c-4-1-4-10 4-18z" />
              </clipPath>
            </defs>
            <path d="M84 106v30M106 106v30M162 106v30M182 106v30" stroke={coatPrimary} strokeWidth="7" strokeLinecap="round" />
            <path d="M84 106v30M106 106v30M162 106v30M182 106v30" stroke={strokeColor} strokeWidth="1" opacity="0.4" />
            <path
              d="M46 72l16-14c12-12 24-18 36-18 10 0 16 10 22 14h52c16 0 26 10 26 28 0 16-10 28-26 28H88c-14 0-24-6-32-16l-14-4c-4-1-4-10 4-18z"
              fill={coatPrimary}
              stroke={strokeColor}
              strokeWidth="1.5"
            />
            <g clipPath={`url(#${clipId})`}>{renderMarkings()}</g>
            {/* Dewlap curve */}
            <path d="M58 84c4 14 14 18 24 14" fill="none" stroke={strokeColor} strokeWidth="1.4" opacity="0.55" />
            {/* Drooping Zebu ear */}
            <path d="M64 62l-8 16 10-4z" fill={coatSecondary || coatPrimary} opacity="0.8" />
            <path d="M198 76l6 36" stroke={coatSecondary || coatPrimary} strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 'beef_bull':
        return (
          <g>
            <defs>
              <clipPath id={clipId}>
                <path d="M44 68l18-16h112c20 0 30 12 30 30 0 20-12 30-32 30H86c-16 0-28-6-36-16l-12-4c-5-2-5-14 6-24z" />
              </clipPath>
            </defs>
            <path d="M84 106v30M106 106v30M162 106v30M184 106v30" stroke={coatPrimary} strokeWidth="8.5" strokeLinecap="round" />
            <path
              d="M44 68l18-16h112c20 0 30 12 30 30 0 20-12 30-32 30H86c-16 0-28-6-36-16l-12-4c-5-2-5-14 6-24z"
              fill={coatPrimary}
              stroke={strokeColor}
              strokeWidth="1.5"
            />
            <g clipPath={`url(#${clipId})`}>{renderMarkings()}</g>
            <path d="M204 76l5 36" stroke={coatSecondary || coatPrimary} strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 'dual_cow':
      case 'dairy_cow':
      default:
        return (
          <g>
            <defs>
              <clipPath id={clipId}>
                <path d="M48 68l16-14h110c16 0 26 10 26 26 0 18-10 28-28 28H90c-16 0-28-6-36-16l-12-4c-4-2-4-12 6-20z" />
              </clipPath>
            </defs>
            {/* Udder hint */}
            <path d="M138 104c0 10 10 16 18 14 6-2 10-8 10-14z" fill="#E8C2BE" stroke={strokeColor} strokeWidth="1" />
            <path d="M86 102v34M104 104v32M164 104v32M180 102v34" stroke={coatPrimary} strokeWidth="6.2" strokeLinecap="round" />
            <path
              d="M48 68l16-14h110c16 0 26 10 26 26 0 18-10 28-28 28H90c-16 0-28-6-36-16l-12-4c-4-2-4-12 6-20z"
              fill={coatPrimary}
              stroke={strokeColor}
              strokeWidth="1.5"
            />
            <g clipPath={`url(#${clipId})`}>{renderMarkings()}</g>
            <path d="M200 72l6 38" stroke={coatSecondary || coatPrimary} strokeWidth="2.6" strokeLinecap="round" />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 240 156"
      role="img"
      aria-label={`Illustrated identification silhouette showing ${profile.keyMarkings}`}
      className="w-full h-full"
    >
      <rect width="240" height="156" fill="#F4F2EC" />
      {/* Subtle meadow ground band */}
      <path d="M0 130 Q120 120 240 130 L240 156 L0 156 Z" fill="#DDE4D6" />
      <line x1="20" y1="136" x2="220" y2="136" stroke="rgba(45,62,48,0.16)" strokeWidth="1" />
      {renderShape()}
    </svg>
  );
}

export function BreedVisualCard({
  breedName,
  breedCode,
  photoUrl,
  visualProfile,
  dataSaver = false,
  size = 'card',
}: {
  breedName: string;
  breedCode?: string;
  photoUrl?: string;
  visualProfile?: BreedVisualProfile;
  dataSaver?: boolean;
  size?: 'card' | 'hero';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedPhoto = photoUrl || visualProfile?.photoUrl;
  const showPhoto = Boolean(resolvedPhoto && !dataSaver && !imgFailed);
  const heightClass = size === 'hero' ? 'h-[260px] sm:h-[300px]' : 'h-[168px]';

  if (showPhoto && resolvedPhoto) {
    return (
      <div className={`relative w-full ${heightClass} overflow-hidden rounded-[10px] bg-[var(--bg-zebra)]`}>
        <img
          src={appAssetUrl(resolvedPhoto)}
          alt={visualProfile?.photoAlt || `${breedName} reference photo`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
        />
        <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2 text-white">
          <span className="text-[12px] font-semibold leading-tight truncate">
            {visualProfile?.origin || `${breedName} field photo`}
          </span>
          {breedCode && (
            <span className="text-[11px] font-mono tabular-nums tracking-wide opacity-90 shrink-0">
              {breedCode}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} overflow-hidden rounded-[10px] border border-[var(--line)] bg-[#F4F2EC]`}>
      {visualProfile ? (
        <AnimalSilhouetteSvg profile={visualProfile} />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)] text-[13px] font-semibold">
          {breedName}
        </div>
      )}

      {/* Quiet bottom coat-swatch identification strip */}
      <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-[#F4F2EC]/95 border-t border-black/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {visualProfile && (
            <span className="inline-flex items-center shrink-0" aria-hidden="true">
              <span
                className="w-3 h-3 rounded-sm border border-black/15"
                style={{ backgroundColor: visualProfile.coatPrimary }}
              />
              {visualProfile.coatSecondary && (
                <span
                  className="w-3 h-3 -ml-1 rounded-sm border border-black/15"
                  style={{ backgroundColor: visualProfile.coatSecondary }}
                />
              )}
            </span>
          )}
          <span className="text-[11px] font-medium text-slate-700 truncate">
            {dataSaver && resolvedPhoto
              ? 'Illustrated · Data Saver'
              : visualProfile?.origin || 'Illustrated ID plate'}
          </span>
        </div>
        {dataSaver && resolvedPhoto ? (
          <WifiOff className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-label="Photo paused for Data Saver" />
        ) : (
          breedCode && (
            <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-600 shrink-0">
              {breedCode}
            </span>
          )
        )}
      </div>
    </div>
  );
}
