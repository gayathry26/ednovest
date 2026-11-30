import { type Variants, type Transition } from 'framer-motion';

/**
 * High-performance, lightweight Framer Motion animation variants
 * for EdvoNest School ERP.
 * 
 * Tuned with subtle spring physics and natural easing curves
 * to ensure 60fps performance without layout thrashing.
 */

export const transitions = {
  springFast: { type: 'spring', damping: 24, stiffness: 350 } as Transition,
  springSmooth: { type: 'spring', damping: 28, stiffness: 280 } as Transition,
  springGentle: { type: 'spring', damping: 32, stiffness: 220 } as Transition,
  easeFast: { duration: 0.16, ease: [0.16, 1, 0.3, 1] } as Transition,
  easeSmooth: { duration: 0.24, ease: [0.16, 1, 0.3, 1] } as Transition,
};

// 1. Page Transitions
export const pageVariants: Variants = {
  initial: {
    opacity: 0,
    y: 8,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.22,
      ease: [0.16, 1, 0.3, 1],
    },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: {
      duration: 0.15,
      ease: [0.7, 0, 0.84, 0],
    },
  },
};

// 2. Staggered Container & Card Entrance Animations
export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.02,
    },
  },
};

export const cardEntrance: Variants = {
  hidden: {
    opacity: 0,
    y: 12,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.25,
      ease: [0.16, 1, 0.3, 1],
    },
  },
};

// 3. Hover Interactions (Micro-interactions)
export const cardHover: Variants = {
  rest: {
    y: 0,
    scale: 1,
    boxShadow: '0 1px 3px 0 rgba(15, 23, 42, 0.05)',
    transition: transitions.easeFast,
  },
  hover: {
    y: -2,
    scale: 1.005,
    boxShadow: '0 8px 20px -4px rgba(15, 23, 42, 0.08), 0 4px 8px -2px rgba(15, 23, 42, 0.04)',
    transition: transitions.easeFast,
  },
  tap: {
    scale: 0.995,
    transition: { duration: 0.08 },
  },
};

export const buttonHover: Variants = {
  rest: { scale: 1 },
  hover: { scale: 1.015, transition: transitions.easeFast },
  tap: { scale: 0.985, transition: { duration: 0.08 } },
};

// 4. Dropdowns & Popovers
export const dropdownVariants: Variants = {
  hidden: {
    opacity: 0,
    scale: 0.95,
    y: -4,
    pointerEvents: 'none',
  },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    pointerEvents: 'auto',
    transition: {
      duration: 0.18,
      ease: [0.16, 1, 0.3, 1],
    },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: -3,
    pointerEvents: 'none',
    transition: {
      duration: 0.12,
    },
  },
};

// 5. Modals & Dialogs
export const modalBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.2 },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.15 },
  },
};

export const modalDialogVariants: Variants = {
  hidden: {
    opacity: 0,
    scale: 0.95,
    y: 12,
  },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: 'spring',
      damping: 26,
      stiffness: 300,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 8,
    transition: {
      duration: 0.14,
      ease: [0.7, 0, 0.84, 0],
    },
  },
};

// 6. Sidebar Transitions (Expand / Collapse)
export const sidebarVariants: Variants = {
  collapsed: {
    width: 72,
    transition: {
      type: 'spring',
      damping: 28,
      stiffness: 300,
    },
  },
  expanded: {
    width: 260,
    transition: {
      type: 'spring',
      damping: 28,
      stiffness: 300,
    },
  },
};

// 7. Expand & Collapse Interactions (Accordions / Drawer / Module Hubs)
export const collapseVariants: Variants = {
  collapsed: {
    opacity: 0,
    height: 0,
    overflow: 'hidden',
    transition: {
      duration: 0.2,
      ease: [0.7, 0, 0.84, 0],
    },
  },
  expanded: {
    opacity: 1,
    height: 'auto',
    overflow: 'visible',
    transition: {
      duration: 0.28,
      ease: [0.16, 1, 0.3, 1],
    },
  },
};

// 8. Tab indicator sliding layout animation token
export const tabIndicatorTransition = {
  type: 'spring',
  damping: 25,
  stiffness: 350,
};
