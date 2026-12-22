import { Children, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A line of small print under a headline: the author, the newspaper, the time, the reading time, with a printer's
 * dot between them. The dot is drawn before each part (styles: .byline-row), so where the line wraps none is left
 * hanging at its end or starting the next. Empty parts are left out.
 */
export function BylineRow({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <p className={cn('byline byline-row', className)}>
      {Children.toArray(children).map((part, index) => (
        <span key={index}>{part}</span>
      ))}
    </p>
  );
}
