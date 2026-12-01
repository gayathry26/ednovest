/**
 * EdvoNest Centralized Design System Tokens
 * Clean light school ERP aesthetic with Coral Red accent (#F2545B),
 * rounded white cards (#FFFFFF) on cool light grey (#F5F6FA),
 * and soft pastel category blocks.
 */

export const COLORS = {
  bgApp: '#F5F6FA',
  bgSurface: '#FFFFFF',
  border: '#ECEEF4',
  borderStrong: '#E2E5EE',

  primary: '#F2545B',
  primaryHover: '#E0434A',
  primaryTint: '#FFF0F1',

  textPrimary: '#14142B',
  textSecondary: '#6B7280',
  textMuted: '#A0A4B0',

  pastels: {
    cyan: { solid: '#8EDDE6', bg: '#E6F8FA', text: '#0E7490', border: '#CBEFF3' },
    yellow: { solid: '#F3F28A', bg: '#FEF9C3', text: '#A16207', border: '#F5EE9E' },
    lavender: { solid: '#C9B8F5', bg: '#F3EEFE', text: '#6D28D9', border: '#DFD4FA' },
    mint: { solid: '#BFEBD0', bg: '#E7F8EE', text: '#15803D', border: '#C9F0D8' },
    peach: { solid: '#FFD9C7', bg: '#FFF1EB', text: '#C2410C', border: '#FFE2D4' },
    pink: { solid: '#FFD6DC', bg: '#FFF0F2', text: '#BE123C', border: '#FFE0E5' },
  },

  semantic: {
    success: '#22C55E',
    warning: '#EAB308',
    danger: '#F2545B',
    info: '#38BDF8',
  },
} as const;

export const PASTEL_TILE_CLASSES = [
  { bg: 'bg-[#FFF0F1]', text: 'text-[#F2545B]', hoverBg: 'group-hover:bg-[#F2545B] group-hover:text-white' },
  { bg: 'bg-[#E6F8FA]', text: 'text-[#0E7490]', hoverBg: 'group-hover:bg-[#8EDDE6] group-hover:text-[#14142B]' },
  { bg: 'bg-[#F3EEFE]', text: 'text-[#6D28D9]', hoverBg: 'group-hover:bg-[#C9B8F5] group-hover:text-[#14142B]' },
  { bg: 'bg-[#E7F8EE]', text: 'text-[#15803D]', hoverBg: 'group-hover:bg-[#BFEBD0] group-hover:text-[#14142B]' },
  { bg: 'bg-[#FFF1EB]', text: 'text-[#C2410C]', hoverBg: 'group-hover:bg-[#FFD9C7] group-hover:text-[#14142B]' },
  { bg: 'bg-[#FEF9C3]', text: 'text-[#A16207]', hoverBg: 'group-hover:bg-[#F3F28A] group-hover:text-[#14142B]' },
] as const;

export const FORM_STYLES = {
  input:
    'w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E5EE] rounded-xl text-[#14142B] placeholder:text-[#A0A4B0] focus:outline-none focus:border-[#F2545B] focus:ring-2 focus:ring-[#F2545B]/20 transition-all',
  select:
    'w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E5EE] rounded-xl text-[#14142B] focus:outline-none focus:border-[#F2545B] focus:ring-2 focus:ring-[#F2545B]/20 transition-all',
  label: 'block text-[13px] font-semibold text-[#14142B] mb-1.5',
  card: 'bg-white rounded-[18px] shadow-[0_4px_20px_rgba(20,20,43,0.06)] p-5 sm:p-6',
} as const;

