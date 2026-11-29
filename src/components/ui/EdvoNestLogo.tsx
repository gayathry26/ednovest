import React from 'react';

export interface EdvoNestLogoProps {
  variant?: 'full' | 'compact' | 'icon-only' | 'badge';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showTagline?: boolean;
  theme?: 'light' | 'dark' | 'auto';
}

export const EdvoNestLogo: React.FC<EdvoNestLogoProps> = ({
  variant = 'full',
  size = 'md',
  className = '',
  showTagline = true,
}) => {
  const iconSizes = {
    sm: { w: 28, h: 28 },
    md: { w: 36, h: 36 },
    lg: { w: 48, h: 48 },
    xl: { w: 64, h: 64 },
  };

  const textSizes = {
    sm: 'text-base font-bold',
    md: 'text-xl font-bold',
    lg: 'text-2xl sm:text-3xl font-extrabold',
    xl: 'text-3xl sm:text-4xl font-extrabold',
  };

  const tagSizes = {
    sm: 'text-[9px] tracking-wider',
    md: 'text-[10px] tracking-wider',
    lg: 'text-xs tracking-wider',
    xl: 'text-xs tracking-widest',
  };

  const { w, h } = iconSizes[size];

  // SVG Icon element matching official EdvoNest geometry in Deep Indigo & Teal
  const LogoIcon = (
    <svg
      width={w}
      height={h}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 transition-all duration-300 drop-shadow-xs"
    >
      <defs>
        {/* Cap Indigo Gradient */}
        <linearGradient id="edvoIndigoCap" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3730A3" />
          <stop offset="60%" stopColor="#4338CA" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>

        {/* Head Gradient */}
        <linearGradient id="edvoHeadGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4338CA" />
          <stop offset="50%" stopColor="#3730A3" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>

        {/* Left Book Wing Gradient (Teal) */}
        <linearGradient id="edvoLeftWingTeal" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="60%" stopColor="#14B8A6" />
          <stop offset="100%" stopColor="#2DD4BF" />
        </linearGradient>

        {/* Right Book Wing Gradient (Indigo) */}
        <linearGradient id="edvoRightWingIndigo" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3730A3" />
          <stop offset="60%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
      </defs>

      {/* 1. Graduation Cap (Top Diamond) */}
      <path
        d="M100 26 L174 54 L100 82 L26 54 Z"
        fill="url(#edvoIndigoCap)"
        filter="drop-shadow(0 2px 4px rgba(55,48,163,0.25))"
      />
      {/* Cap Under-Band Neck */}
      <path
        d="M62 68 L100 83 L138 68 L143 78 C143 91 124 101 100 101 C76 101 57 91 57 78 Z"
        fill="#312E81"
        opacity="0.95"
      />
      {/* Cap Central Button */}
      <circle cx="100" cy="54" r="4" fill="#FFFFFF" />
      {/* Tassel String & Pendant in Teal */}
      <path
        d="M100 54 Q154 62 154 84 L154 98"
        stroke="#0D9488"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="151" y="96" width="6" height="12" rx="3" fill="#0D9488" />

      {/* 2. Graduate Head Circle (Center) */}
      <circle cx="100" cy="98" r="18" fill="url(#edvoHeadGrad)" />

      {/* 3. Open Book & Knowledge Wings */}
      <path
        d="M100 172 C96 150 78 120 40 105 C60 118 78 138 85 160 Z"
        fill="#0D9488"
      />
      <path
        d="M100 172 C104 150 122 120 160 105 C140 118 122 138 115 160 Z"
        fill="#4F46E5"
      />

      {/* Upper Central Radiating Wings */}
      <path
        d="M100 162 C90 135 65 112 24 116 C48 102 78 108 96 142 Z"
        fill="url(#edvoLeftWingTeal)"
      />
      <path
        d="M100 162 C110 135 135 112 176 116 C152 102 122 108 104 142 Z"
        fill="url(#edvoRightWingIndigo)"
      />

      {/* Lower Main Book Pages */}
      <path
        d="M100 176 C72 152 42 144 8 152 C28 132 64 128 98 160 Z"
        fill="#115E59"
      />
      <path
        d="M100 176 C128 152 158 144 192 152 C172 132 136 128 102 160 Z"
        fill="url(#edvoRightWingIndigo)"
      />

      {/* Center V-Point Stem */}
      <path
        d="M96 160 L100 180 L104 160 Z"
        fill="#3730A3"
      />
    </svg>
  );

  if (variant === 'icon-only') {
    return <div className={`inline-flex items-center ${className}`}>{LogoIcon}</div>;
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {LogoIcon}
      <div className="flex flex-col justify-center">
        {/* Brand Name */}
        <div className={`${textSizes[size]} tracking-tight leading-none flex items-baseline font-heading`}>
          <span className="text-indigo-600 dark:text-indigo-400 font-extrabold">Edvo</span>
          <span className="text-slate-900 dark:text-white font-bold">Nest</span>
        </div>

        {/* Tagline */}
        {showTagline && (
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
            <span className={`font-semibold ${tagSizes[size]} text-slate-500 dark:text-slate-400 uppercase tracking-widest`}>
              School ERP
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
