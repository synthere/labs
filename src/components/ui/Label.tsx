'use client';

import { forwardRef, type LabelHTMLAttributes } from 'react';

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
}

const Label = forwardRef<HTMLLabelElement, LabelProps>(function Label(
  { required = false, className = '', children, ...props },
  ref
) {
  return (
    <label
      ref={ref}
      className={['block text-sm font-medium text-nb-text', className].join(' ')}
      {...props}
    >
      {children}
      {required && <span className="ml-0.5 text-red-500" aria-hidden="true">*</span>}
    </label>
  );
});

export default Label;
