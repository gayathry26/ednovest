'use client';

import React, { useState } from 'react';

export interface AvatarProps {
  src?: string | null;
  alt?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  shape?: 'circle' | 'rounded';
  status?: 'online' | 'offline' | 'away' | 'busy';
  house?: string;
  className?: string;
  badge?: React.ReactNode;
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[11px] font-semibold',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl',
  '2xl': 'w-24 h-24 text-3xl font-extrabold',
};

const STATUS_COLOR_MAP = {
  online: 'bg-[#22C55E] border-white',
  offline: 'bg-[#A0A4B0] border-white',
  away: 'bg-[#F59E0B] border-white',
  busy: 'bg-[#F2545B] border-white',
};

const HOUSE_RING_MAP: Record<string, string> = {
  emerald: 'ring-2 ring-[#BFEBD0] ring-offset-2',
  ruby: 'ring-2 ring-[#FFD6DC] ring-offset-2',
  sapphire: 'ring-2 ring-[#8EDDE6] ring-offset-2',
  topaz: 'ring-2 ring-[#F3F28A] ring-offset-2',
};

const AVATAR_TONES = [
  'bg-[#FFF0F1] text-[#F2545B]',
  'bg-[#E6F8FA] text-[#0E7490]',
  'bg-[#F3EEFE] text-[#6D28D9]',
  'bg-[#E7F8EE] text-[#15803D]',
  'bg-[#FFF1EB] text-[#C2410C]',
  'bg-[#FEF9C3] text-[#A16207]',
];

function getInitials(name: string): string {
  if (!name || !name.trim()) return 'EN';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getToneIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < (name || '').length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % AVATAR_TONES.length;
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  alt,
  name,
  size = 'md',
  shape = 'circle',
  status,
  house,
  className = '',
  badge,
}) => {
  const [imgError, setImgError] = useState(false);

  const initials = getInitials(name);
  const toneClass = AVATAR_TONES[getToneIndex(name)];
  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-2xl';
  const houseKey = house?.toLowerCase();
  const houseRing = houseKey && HOUSE_RING_MAP[houseKey] ? HOUSE_RING_MAP[houseKey] : '';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`${SIZE_MAP[size]} ${shapeClass} ${houseRing} overflow-hidden flex items-center justify-center font-bold select-none ${
          !src || imgError ? toneClass : 'bg-[#F5F6FA]'
        }`}
      >
        {src && !imgError ? (
          <img
            src={src}
            alt={alt || name}
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      {status && (
        <span
          className={`absolute bottom-0 right-0 block rounded-full border-2 ${STATUS_COLOR_MAP[status]} ${
            size === 'xs' || size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3'
          }`}
        />
      )}

      {badge && <div className="absolute -top-1 -right-1">{badge}</div>}
    </div>
  );
};
