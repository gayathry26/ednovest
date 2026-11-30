/**
 * EdvoNest Centralized Design System & Design Tokens
 * 
 * Theme: Modern Light SaaS Education Management Platform
 * Palette:
 *  - Main Background: #F8FAFC
 *  - Card Surface: #FFFFFF
 *  - Primary: Indigo #4F46E5 (Hover: #4338CA, Tint: #EEF2FF)
 *  - Primary Text: #0F172A
 *  - Secondary Text: #64748B
 *  - Borders: #E2E8F0
 *  - Soft Pastel Accents: Blue, Lavender, Mint, Peach, Light Yellow
 */

export const designTokens = {
  colors: {
    // Primary Brand
    primary: {
      DEFAULT: '#4F46E5', // Indigo 600
      hover: '#4338CA',   // Indigo 700
      light: '#6366F1',   // Indigo 500
      tint: '#EEF2FF',    // Indigo 50
      border: '#C7D2FE',  // Indigo 200
    },

    // Surfaces & Canvas
    background: {
      app: '#F8FAFC',     // Slate 50
      card: '#FFFFFF',    // Pure White
      subtle: '#F1F5F9',  // Slate 100
      hover: '#F8FAFC',
    },

    // Typography & Neutrals
    text: {
      primary: '#0F172A',   // Slate 900
      secondary: '#64748B', // Slate 500
      muted: '#94A3B8',     // Slate 400
      inverse: '#FFFFFF',
    },

    // Structural Borders
    border: {
      DEFAULT: '#E2E8F0', // Slate 200
      subtle: '#F1F5F9',  // Slate 100
      strong: '#CBD5E1',  // Slate 300
    },

    // 5 Signature Soft Pastel Accents
    pastels: {
      blue: {
        bg: '#F0F9FF',      // sky-50
        border: '#BAE6FD',  // sky-200
        text: '#0284C7',    // sky-600
        solid: '#0284C7',
      },
      lavender: {
        bg: '#FAF5FF',      // purple-50
        border: '#E9D5FF',  // purple-200
        text: '#7E22CE',    // purple-700
        solid: '#9333EA',
      },
      mint: {
        bg: '#F0FDF4',      // emerald-50
        border: '#BBF7D0',  // emerald-200
        text: '#15803D',    // emerald-700
        solid: '#16A34A',
      },
      peach: {
        bg: '#FFF7ED',      // orange-50
        border: '#FED7AA',  // orange-200
        text: '#C2410C',    // orange-700
        solid: '#EA580C',
      },
      yellow: {
        bg: '#FEFCE8',      // yellow-50
        border: '#FEF08A',  // yellow-200
        text: '#A16207',    // yellow-700
        solid: '#CA8A04',
      },
    },

    // Semantic Signals
    semantic: {
      success: {
        bg: '#F0FDF4',
        border: '#BBF7D0',
        text: '#16A34A',
      },
      warning: {
        bg: '#FEFCE8',
        border: '#FEF08A',
        text: '#D97706',
      },
      danger: {
        bg: '#FEF2F2',
        border: '#FECACA',
        text: '#DC2626',
      },
      info: {
        bg: '#F0F9FF',
        border: '#BAE6FD',
        text: '#0284C7',
      },
    },

    // Sidebar - Crisp Modern Light Theme
    sidebar: {
      bg: '#FFFFFF',
      border: '#E2E8F0',
      text: '#64748B',
      hoverBg: '#F8FAFC',
      hoverText: '#0F172A',
      activeBg: '#EEF2FF',
      activeText: '#4F46E5',
      indicator: '#4F46E5',
    },
  },

  // Typography Scale (Inter UI / Plus Jakarta Sans headings)
  typography: {
    fontSans: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontHeading: '"Plus Jakarta Sans", "Inter", -apple-system, sans-serif',
    scale: {
      display: 'text-3xl sm:text-4xl font-extrabold tracking-tight',
      h1: 'text-2xl sm:text-[26px] font-bold tracking-tight',
      h2: 'text-xl sm:text-[22px] font-bold tracking-tight',
      h3: 'text-base sm:text-lg font-semibold tracking-tight',
      h4: 'text-sm sm:text-base font-semibold',
      body: 'text-sm font-normal leading-relaxed',
      bodyMedium: 'text-sm font-medium leading-relaxed',
      caption: 'text-xs font-medium leading-normal',
      meta: 'text-[11px] font-medium tracking-wide uppercase',
    },
  },

  // Spacing & Border Radius
  radii: {
    xs: 'rounded-md',    // 6px
    sm: 'rounded-lg',    // 8px
    md: 'rounded-xl',    // 12px - Card standard
    lg: 'rounded-2xl',   // 16px - Card standard
    full: 'rounded-full', // Pills & badges
  },

  // Shadows: Clean, Minimal, Elevated
  shadows: {
    subtle: 'shadow-[0_1px_3px_0_rgba(15,23,42,0.04),0_1px_2px_-1px_rgba(15,23,42,0.04)]',
    card: 'shadow-[0_1px_3px_0_rgba(15,23,42,0.06),0_1px_2px_-1px_rgba(15,23,42,0.06)]',
    lift: 'hover:shadow-[0_8px_20px_-4px_rgba(15,23,42,0.08),0_4px_8px_-2px_rgba(15,23,42,0.04)] hover:-translate-y-0.5 transition-all duration-200',
    popover: 'shadow-[0_12px_32px_-4px_rgba(15,23,42,0.12),0_4px_12px_-2px_rgba(15,23,42,0.06)]',
  },

  // Standard Preset Class Strings for Reusable Components
  presets: {
    card: 'bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_1px_3px_0_rgba(15,23,42,0.05)] p-5 sm:p-6 transition-all',
    cardInteractive: 'bg-white border border-[#E2E8F0] hover:border-indigo-200 rounded-2xl shadow-[0_1px_3px_0_rgba(15,23,42,0.05)] hover:shadow-[0_8px_20px_-4px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 p-5 sm:p-6 transition-all cursor-pointer',
    input: 'w-full h-10 px-3.5 text-sm bg-white border border-[#E2E8F0] rounded-xl text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[#4F46E5] transition-all',
    select: 'w-full h-10 px-3.5 text-sm bg-white border border-[#E2E8F0] rounded-xl text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[#4F46E5] transition-all',
    tableHeader: 'px-4 py-3 text-left text-xs font-semibold text-[#64748B] uppercase tracking-wider bg-[#F8FAFC] border-b border-[#E2E8F0]',
    tableRow: 'hover:bg-[#F8FAFC]/80 transition-colors border-b border-[#E2E8F0] text-sm text-[#0F172A]',
    modalBackdrop: 'fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4',
    modalSurface: 'w-full max-w-lg bg-white rounded-2xl shadow-xl border border-[#E2E8F0] p-6 relative overflow-hidden',
  },
} as const;

export type PastelColor = keyof typeof designTokens.colors.pastels;
