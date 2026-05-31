'use client';

export interface StepBarStep {
  number: number;
  title: string;
}

export interface StepBarProps {
  steps: StepBarStep[];
  currentStep: number; // 1-based
}

function StepBar({ steps, currentStep }: StepBarProps) {
  return (
    <div className="flex items-center">
      {steps.map((step, index) => {
        const isCompleted = step.number < currentStep;
        const isCurrent = step.number === currentStep;

        return (
          <div key={step.number} className="flex items-center">
            {/* Step indicator */}
            <div className="flex items-center gap-2">
              <div
                className={[
                  'flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium',
                  isCurrent
                    ? 'bg-nb-accent text-white'
                    : isCompleted
                      ? 'bg-nb-accent-muted text-nb-accent'
                      : 'text-nb-text-muted border border-nb-border',
                ].join(' ')}
              >
                {isCompleted ? '✓' : step.number}
              </div>
              <span
                className={[
                  'text-sm font-medium whitespace-nowrap',
                  isCurrent
                    ? 'text-nb-accent'
                    : isCompleted
                      ? 'text-nb-accent/70'
                      : 'text-nb-text-muted',
                ].join(' ')}
              >
                {step.title}
              </span>
            </div>

            {/* Connecting line */}
            {index < steps.length - 1 && (
              <div
                className={[
                  'mx-3 h-0.5 w-12',
                  isCompleted ? 'bg-nb-accent' : 'bg-nb-border',
                ].join(' ')}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default StepBar;
