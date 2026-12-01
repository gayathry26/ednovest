'use client';

import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

export interface TabsProps {
  tabs?: TabItem[];
  items?: TabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
  variant?: 'underline' | 'pills';
}

export const Tabs: React.FC<TabsProps> = ({
  tabs,
  items,
  activeTab,
  onChange,
  className,
  variant = 'pills',
}) => {
  const tabList = tabs || items || [];

  if (variant === 'pills') {
    return (
      <div
        className={twMerge(
          clsx(
            'inline-flex items-center gap-1 p-1 bg-white rounded-full shadow-[0_2px_10px_rgba(20,20,43,0.05)] border border-[#ECEEF4] overflow-x-auto max-w-full',
            className
          )
        )}
      >
        {tabList.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onChange(tab.id)}
              className={clsx(
                'flex items-center gap-2 px-4 py-1.5 text-sm font-medium rounded-full transition-all duration-150 whitespace-nowrap select-none cursor-pointer',
                isActive
                  ? 'bg-[#F2545B] text-white shadow-[0_4px_12px_rgba(242,84,91,0.28)] font-semibold'
                  : 'text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA]'
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={clsx(
                    'px-2 py-0.5 text-[11px] rounded-full font-semibold',
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-[#F5F6FA] text-[#6B7280]'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={twMerge(
        clsx('flex items-center gap-1 border-b border-[#ECEEF4] overflow-x-auto', className)
      )}
    >
      {tabList.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={clsx(
              'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-all select-none cursor-pointer -mb-[1px]',
              isActive
                ? 'border-[#F2545B] text-[#F2545B] font-semibold'
                : 'border-transparent text-[#6B7280] hover:text-[#14142B] hover:border-[#D5D9E5]'
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={clsx(
                  'px-2 py-0.5 text-[11px] rounded-full font-semibold',
                  isActive
                    ? 'bg-[#FFF0F1] text-[#F2545B]'
                    : 'bg-[#F5F6FA] text-[#6B7280]'
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
