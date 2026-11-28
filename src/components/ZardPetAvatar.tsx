import { useId } from 'react';
import type { PetShopItem } from '../types/advisor.ts';

interface ZardPetAvatarProps {
  backdropId?: string | null;
  accessoryId?: string | null;
  className?: string;
  roundedFull?: boolean;
}

function renderBackdropScene(backdropId: string | null | undefined, uid: string) {
  switch (backdropId) {
    case 'bg-sunrise':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${uid}-sunrise)`} />
          <circle cx="88" cy="36" r="18" fill="#FDE68A" fillOpacity="0.85" />
          <circle cx="88" cy="36" r="26" fill="#FCD34D" fillOpacity="0.24" />
          <path d="M0 94Q38 82 72 90T120 86V120H0Z" fill="#065F46" fillOpacity="0.18" />
        </g>
      );
    case 'bg-canopy':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${uid}-canopy)`} />
          <path d="M-4 32C18 14 42 18 52 38C30 42 12 42 -4 32Z" fill="#10B981" fillOpacity="0.32" />
          <path d="M124 26C102 10 80 18 72 38C92 42 110 38 124 26Z" fill="#34D399" fillOpacity="0.28" />
          <path d="M0 96Q40 76 80 92T120 88V120H0Z" fill="#022C22" fillOpacity="0.55" />
        </g>
      );
    case 'bg-counter':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${uid}-counter)`} />
          {/* Striped shop awning at top */}
          <rect x="0" y="0" width="20" height="22" fill="#0F766E" />
          <rect x="20" y="0" width="20" height="22" fill="#F8FAFC" />
          <rect x="40" y="0" width="20" height="22" fill="#0F766E" />
          <rect x="60" y="0" width="20" height="22" fill="#F8FAFC" />
          <rect x="80" y="0" width="20" height="22" fill="#0F766E" />
          <rect x="100" y="0" width="20" height="22" fill="#F8FAFC" />
          <rect x="0" y="22" width="120" height="3" fill="#0D9488" fillOpacity="0.35" />
          {/* Timber shop counter at bottom */}
          <rect x="0" y="96" width="120" height="24" fill="#92400E" />
          <rect x="0" y="96" width="120" height="5" fill="#B45309" />
        </g>
      );
    case 'bg-vault':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${uid}-vault)`} />
          <circle cx="60" cy="60" r="46" stroke="#F59E0B" strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="5 5" />
          <circle cx="60" cy="60" r="34" stroke="#34D399" strokeOpacity="0.25" strokeWidth="1.5" />
          <circle cx="24" cy="26" r="2.2" fill="#FCD34D" fillOpacity="0.7" />
          <circle cx="96" cy="30" r="1.8" fill="#FCD34D" fillOpacity="0.6" />
          <circle cx="94" cy="94" r="2" fill="#34D399" fillOpacity="0.6" />
        </g>
      );
    default:
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${uid}-default)`} />
          <circle cx="60" cy="60" r="42" fill="#FFFFFF" fillOpacity="0.06" />
        </g>
      );
  }
}

function renderAccessoryOverlay(accessoryId: string | null | undefined) {
  switch (accessoryId) {
    case 'acc-cap':
      return (
        <g data-testid="zard-accessory-acc-cap">
          {/* Crown of cap perched cleanly on Zard's head */}
          <path
            d="M44 37C44 26 53 20 63 21C71 22 77 27 77 35L44 37Z"
            fill="#0F766E"
            stroke="#064E3B"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Cap brim */}
          <path
            d="M42 36C55 34 72 34 85 37C87 38 86 41 82 41C68 39 54 39 42 39Z"
            fill="#14B8A6"
            stroke="#064E3B"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="28" r="3" fill="#FDE68A" />
        </g>
      );
    case 'acc-shades':
      return (
        <g data-testid="zard-accessory-acc-shades">
          {/* Sleek sunglasses over eyes */}
          <path d="M44 43L49 44" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M75 44L81 42" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="49" y="40" width="11" height="8" rx="2.5" fill="#0F172A" stroke="#E2E8F0" strokeWidth="1" />
          <rect x="64" y="40" width="11" height="8" rx="2.5" fill="#0F172A" stroke="#E2E8F0" strokeWidth="1" />
          <path d="M60 43.5H64" stroke="#0F172A" strokeWidth="2" />
          <path d="M51 42L54 46" stroke="#38BDF8" strokeWidth="1.3" strokeLinecap="round" strokeOpacity="0.8" />
          <path d="M66 42L69 46" stroke="#38BDF8" strokeWidth="1.3" strokeLinecap="round" strokeOpacity="0.8" />
        </g>
      );
    case 'acc-scarf':
      return (
        <g data-testid="zard-accessory-acc-scarf">
          {/* Woven merchant scarf around Zard's neck */}
          <path
            d="M49 58C54 63 68 63 72 57C74 60 73 65 69 67C62 69 54 68 48 64Z"
            fill="#0D9488"
            stroke="#064E3B"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M65 64L74 78L66 80L61 66Z"
            fill="#14B8A6"
            stroke="#064E3B"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M52 63C58 65 64 65 69 62" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      );
    case 'acc-crown':
      return (
        <g data-testid="zard-accessory-acc-crown">
          {/* 3-point golden coin crown */}
          <path
            d="M47 33L45 19L55 26L61 15L67 26L76 19L74 33Z"
            fill="#F59E0B"
            stroke="#92400E"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="47" y="31" width="27" height="4" rx="1.5" fill="#FBBF24" stroke="#92400E" strokeWidth="1.3" />
          <circle cx="61" cy="24" r="2.2" fill="#FEF3C7" />
        </g>
      );
    default:
      return null;
  }
}

export function ZardPetAvatar({
  backdropId = null,
  accessoryId = null,
  className = 'h-24 w-24',
  roundedFull = false,
}: ZardPetAvatarProps) {
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, '');

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Zard mascot avatar"
    >
      <defs>
        <linearGradient id={`${uid}-default`} x1="12" y1="8" x2="108" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F766E" />
          <stop offset="100%" stopColor="#064E3B" />
        </linearGradient>
        <linearGradient id={`${uid}-sunrise`} x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="55%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id={`${uid}-canopy`} x1="10" y1="0" x2="110" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#065F46" />
          <stop offset="100%" stopColor="#022C22" />
        </linearGradient>
        <linearGradient id={`${uid}-counter`} x1="0" y1="20" x2="0" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <radialGradient id={`${uid}-vault`} cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#0F766E" />
          <stop offset="100%" stopColor="#0F172A" />
        </radialGradient>
        <clipPath id={`${uid}-clip`}>
          {roundedFull ? (
            <circle cx="60" cy="60" r="60" />
          ) : (
            <rect width="120" height="120" rx="22" />
          )}
        </clipPath>
      </defs>

      <g clipPath={`url(#${uid}-clip)`}>
        {renderBackdropScene(backdropId, uid)}

        {/* Ground shadow beneath Zard */}
        <ellipse cx="60" cy="99" rx="28" ry="6" fill="#022C22" fillOpacity="0.28" />

        {/* Friendly Gecko Character (facing forward-right, upright torso & curling tail) */}
        {/* Curving tail */}
        <path
          d="M52 84C35 86 24 81 23 70C22 61 30 57 35 61C39 64 36 70 32 69"
          stroke="#10B981"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M52 84C35 86 24 81 23 70C22 61 30 57 35 61"
          stroke="#047857"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Hind legs */}
        <path
          d="M49 84L41 94L35 95M41 94L40 99M41 94L46 98"
          stroke="#059669"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M69 84L77 94L83 95M77 94L78 99M77 94L72 98"
          stroke="#059669"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Torso */}
        <ellipse cx="60" cy="74" rx="14" ry="18" fill="#10B981" stroke="#065F46" strokeWidth="1.8" />
        {/* Soft belly highlight */}
        <ellipse cx="61" cy="76" rx="8.5" ry="12" fill="#A7F3D0" />

        {/* Front arms */}
        <path
          d="M48 66L38 72L34 69M38 72L35 76"
          stroke="#059669"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M72 66L82 72L86 69M82 72L85 76"
          stroke="#059669"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Gecko Head */}
        <path
          d="M43 47C42 36 51 30 62 31C72 32 79 38 79 47C79 55 71 60 61 60C50 60 44 55 43 47Z"
          fill="#10B981"
          stroke="#065F46"
          strokeWidth="1.8"
        />
        {/* Smile */}
        <path
          d="M54 53C58 56 66 56 71 52"
          stroke="#064E3B"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Cheek spots */}
        <circle cx="49" cy="50" r="2.2" fill="#34D399" />
        <circle cx="74" cy="50" r="2.2" fill="#34D399" />

        {/* Eyes */}
        <circle cx="54.5" cy="43.5" r="4.5" fill="#FFFFFF" stroke="#064E3B" strokeWidth="1.2" />
        <circle cx="69.5" cy="43.5" r="4.5" fill="#FFFFFF" stroke="#064E3B" strokeWidth="1.2" />
        <circle cx="55.4" cy="43.6" r="2.3" fill="#0F172A" />
        <circle cx="70.4" cy="43.6" r="2.3" fill="#0F172A" />
        <circle cx="56.2" cy="42.5" r="0.9" fill="#FFFFFF" />
        <circle cx="71.2" cy="42.5" r="0.9" fill="#FFFFFF" />

        {/* Equipped Accessory Overlay */}
        {renderAccessoryOverlay(accessoryId)}
      </g>

      {roundedFull ? (
        <circle
          cx="60"
          cy="60"
          r="59"
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />
      ) : (
        <rect
          x="1"
          y="1"
          width="118"
          height="118"
          rx="21"
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />
      )}
    </svg>
  );
}

export function ShopItemPreview({
  item,
  className = 'h-12 w-12',
}: {
  item: PetShopItem;
  className?: string;
}) {
  if (item.category === 'backdrop') {
    return (
      <ZardPetAvatar
        backdropId={item.id}
        accessoryId={null}
        className={className}
      />
    );
  }

  return (
    <ZardPetAvatar
      backdropId={null}
      accessoryId={item.id}
      className={className}
    />
  );
}
