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
  showTagline = false,
}) => {
  const iconSizes = {
    sm: { w: 28, h: 28 },
    md: { w: 34, h: 34 },
    lg: { w: 44, h: 44 },
    xl: { w: 56, h: 56 },
  };

  const textSizes = {
    sm: 'text-[15px] font-bold',
    md: 'text-lg font-bold',
    lg: 'text-2xl font-extrabold',
    xl: 'text-3xl font-extrabold',
  };

  const { w, h } = iconSizes[size];

  const LogoIcon = (
    <svg
      width={w}
      height={h}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="edvoCoralHex" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F2545B" />
          <stop offset="100%" stopColor="#C94A86" />
        </linearGradient>
      </defs>
      {/* Hexagon School Crest */}
      <path
        d="M24 3L42 13.5V34.5L24 45L6 34.5V13.5L24 3Z"
        fill="url(#edvoCoralHex)"
      />
      {/* Clean Graduation Cap & Open Book Mark */}
      <path
        d="M24 14L35 19.5L24 25L13 19.5L24 14Z"
        fill="#FFFFFF"
      />
      <path
        d="M17.5 23.2V28.8C17.5 30.8 20.4 32.5 24 32.5C27.6 32.5 30.5 30.8 30.5 28.8V23.2L24 26.5L17.5 23.2Z"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
      <path
        d="M34 20.5V27.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="34" cy="29" r="1.6" fill="#F3F28A" />
    </svg>
  );

  if (variant === 'icon-only') {
    return <div className={`inline-flex items-center ${className}`}>{LogoIcon}</div>;
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {LogoIcon}
      <div className="flex flex-col justify-center">
        <div className={`${textSizes[size]} tracking-tight leading-none flex items-baseline`}>
          <span className="text-[#14142B] font-extrabold">Edvo</span>
          <span className="text-[#F2545B] font-extrabold">Nest</span>
        </div>
        {showTagline && (
          <span className="text-[10px] font-semibold text-[#A0A4B0] uppercase tracking-wider mt-0.5">
            School ERP
          </span>
        )}
      </div>
    </div>
  );
};
