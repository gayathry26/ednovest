'use client';

import React from 'react';
import { motion, AnimatePresence, HTMLMotionProps } from 'framer-motion';
import {
  pageVariants,
  staggerContainer,
  cardEntrance,
  cardHover,
  dropdownVariants,
  modalBackdropVariants,
  modalDialogVariants,
  collapseVariants,
} from '@/lib/animations';

/**
 * Reusable Motion Components built with Framer Motion.
 */

// 1. Page Entrance Transition Wrapper
export interface MotionPageProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
}

export const MotionPage: React.FC<MotionPageProps> = ({ children, className = '', ...props }) => {
  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
};

// 2. Staggered Container for Grids
export const MotionGrid: React.FC<HTMLMotionProps<'div'>> = ({ children, className = '', ...props }) => {
  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
};

// 3. Animated Card Item with Hover Lift
export interface MotionCardProps extends HTMLMotionProps<'div'> {
  interactive?: boolean;
}

export const MotionCard: React.FC<MotionCardProps> = ({
  children,
  interactive = true,
  className = '',
  ...props
}) => {
  return (
    <motion.div
      variants={cardEntrance}
      initial="hidden"
      animate="visible"
      whileHover={interactive ? { y: -2, transition: { duration: 0.16 } } : undefined}
      whileTap={interactive ? { scale: 0.995 } : undefined}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
};

// 4. Smooth Accordion / Expand & Collapse
export interface MotionCollapseProps {
  isOpen: boolean;
  children: React.ReactNode;
  className?: string;
}

export const MotionCollapse: React.FC<MotionCollapseProps> = ({
  isOpen,
  children,
  className = '',
}) => {
  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          variants={collapseVariants}
          initial="collapsed"
          animate="expanded"
          exit="collapsed"
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// 5. Dropdown Menu Animated Wrapper
export interface MotionDropdownProps extends HTMLMotionProps<'div'> {
  isOpen: boolean;
}

export const MotionDropdown: React.FC<MotionDropdownProps> = ({
  isOpen,
  children,
  className = '',
  ...props
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          variants={dropdownVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className={className}
          {...props}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// 6. Modal Backdrop & Dialog Animated Wrappers
export interface MotionModalProps {
  isOpen: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  className?: string;
  dialogClassName?: string;
}

export const MotionModal: React.FC<MotionModalProps> = ({
  isOpen,
  onClose,
  children,
  className = '',
  dialogClassName = '',
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className={`fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 ${className}`}
        >
          <motion.div
            variants={modalDialogVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 p-6 relative overflow-hidden ${dialogClassName}`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
