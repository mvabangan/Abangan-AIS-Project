import { useId } from 'react';

interface ZardLogoProps {
  className?: string;
  variant?: 'badge' | 'mark';
}

export function ZardLogo({
  className = 'h-7 w-7',
  variant = 'badge',
}: ZardLogoProps) {
  const gradientId = useId();
  const silhouette = (
    <g>
      {/* Gecko head with distinct tapered snout */}
      <path
        d="M25.4 14.4C23.8 12.1 24.7 8.8 27.8 7.6C30.1 6.7 32.8 6.8 33.4 7.7C34.1 8.6 33.4 11.4 31.8 13.4C30.1 15.6 27.2 16.0 25.4 14.4Z"
        fill="currentColor"
      />

      {/* Distinct eyes */}
      <circle
        cx="27.5"
        cy="9.8"
        r="1.05"
        fill={variant === 'badge' ? '#064E3B' : '#065F46'}
      />
      <circle
        cx="30.6"
        cy="12.1"
        r="1.05"
        fill={variant === 'badge' ? '#064E3B' : '#065F46'}
      />

      {/* Torso + tapering S-curved tail */}
      <path
        d="M27.2 13.2C25.2 15.2 22.8 17.6 20.4 20.0C18.2 22.2 16.4 24.0 15.2 25.4C13.0 27.8 9.2 28.8 8.0 31.3C7.1 33.2 9.4 34.8 12.6 34.0C14.8 33.4 16.2 31.9 15.8 30.6"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Tail tip taper */}
      <path
        d="M12.6 34.0C14.8 33.4 16.2 31.9 15.8 30.6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />

      {/* Front-left splayed leg & toes */}
      <path
        d="M24.0 15.8L20.8 11.4L18.4 12.2M18.4 12.2L16.6 10.7M18.4 12.2L16.4 12.8M18.4 12.2L18.1 14.0"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Front-right splayed leg & toes */}
      <path
        d="M25.4 17.2L29.8 18.8L29.4 21.8M29.4 21.8L31.2 22.9M29.4 21.8L29.3 23.9M29.4 21.8L27.7 22.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Hind-left splayed leg & toes */}
      <path
        d="M17.2 23.2L12.6 21.2L12.1 18.4M12.1 18.4L10.3 17.3M12.1 18.4L12.1 16.3M12.1 18.4L13.7 17.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Hind-right splayed leg & toes */}
      <path
        d="M18.4 24.4L21.9 28.6L24.5 27.8M24.5 27.8L26.3 29.1M24.5 27.8L26.1 27.1M24.5 27.8L24.3 25.9"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );

  if (variant === 'mark') {
    return (
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`text-white ${className}`}
        aria-hidden="true"
      >
        {silhouette}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`text-white ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill={`url(#${gradientId})`} />
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="9"
        stroke="#A7F3D0"
        strokeOpacity="0.28"
        strokeWidth="1"
      />
      {silhouette}
    </svg>
  );
}
