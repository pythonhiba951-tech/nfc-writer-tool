import type { ReactNode } from 'react';

interface StepCardProps {
  stepNumber: number;
  title: string;
  description: string;
  isComplete?: boolean;
  rightSlot?: ReactNode;
  children: ReactNode;
}

export function StepCard({
  stepNumber,
  title,
  description,
  isComplete = false,
  rightSlot,
  children,
}: StepCardProps) {
  return (
    <section
      aria-labelledby={`step-title-${stepNumber}`}
      className="bg-white border border-[#E2E6EC] rounded-2xl p-6 md:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EEF1F5]">
        <div className="flex items-start gap-3.5 min-w-0">
          <span
            aria-hidden="true"
            className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-semibold tabular-nums shrink-0 transition-colors ${
              isComplete
                ? 'bg-[#DCFCE7] text-[#166534]'
                : 'bg-[#EFF3FF] text-[#1D4ED8]'
            }`}
          >
            {stepNumber}
          </span>
          <div className="min-w-0">
            <h2
              id={`step-title-${stepNumber}`}
              className="text-lg font-semibold tracking-tight text-[#111827] leading-snug"
            >
              {title}
            </h2>
            <p className="mt-0.5 text-sm text-[#5B6472] leading-relaxed">
              {description}
            </p>
          </div>
        </div>
        {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
      </div>

      <div className="pt-5">{children}</div>
    </section>
  );
}
