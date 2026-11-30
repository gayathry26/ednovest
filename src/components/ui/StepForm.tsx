import React from 'react';
import { Check } from 'lucide-react';
import { clsx } from 'clsx';

export interface Step {
  id: number;
  title: string;
  description?: string;
}

interface StepFormProps {
  steps: Step[];
  currentStep: number;
  onStepClick?: (step: number) => void;
  className?: string;
}

export const StepForm: React.FC<StepFormProps> = ({
  steps,
  currentStep,
  onStepClick,
  className = '',
}) => {
  return (
    <div className={`w-full py-3 ${className}`}>
      <div className="flex items-center justify-between">
        {steps.map((step, idx) => {
          const isCompleted = step.id < currentStep;
          const isCurrent = step.id === currentStep;

          return (
            <React.Fragment key={step.id}>
              <div
                className={clsx(
                  'flex items-center gap-2 select-none',
                  onStepClick && isCompleted ? 'cursor-pointer' : ''
                )}
                onClick={() => isCompleted && onStepClick?.(step.id)}
              >
                <div
                  className={clsx(
                    'w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold transition-all duration-200 shrink-0',
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? 'bg-[#065F46] text-white ring-4 ring-emerald-500/20 shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                  )}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : step.id}
                </div>
                <div className="hidden sm:block">
                  <p
                    className={clsx(
                      'text-sm font-medium leading-tight font-heading',
                      isCurrent ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : isCompleted ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                    )}
                  >
                    {step.title}
                  </p>
                  {step.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{step.description}</p>
                  )}
                </div>
              </div>

              {idx < steps.length - 1 && (
                <div
                  className={clsx(
                    'flex-1 h-[2px] mx-2 transition-colors duration-200',
                    step.id < currentStep ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
                  )}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
