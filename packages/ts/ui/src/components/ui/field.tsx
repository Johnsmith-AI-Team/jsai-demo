import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn';

type DivProps = Omit<ComponentProps<'div'>, 'ref'>;
type LabelProps = Omit<ComponentProps<'label'>, 'ref'>;
type ParagraphProps = Omit<ComponentProps<'p'>, 'ref'>;

export function FieldGroup({ className, ...props }: DivProps) {
  return <div className={cn('flex flex-col gap-5', className)} {...props} />;
}

export function Field({ className, ...props }: DivProps) {
  return <div className={cn('flex flex-col gap-2 data-[invalid]:text-destructive', className)} {...props} />;
}

export function FieldLabel({ className, ...props }: LabelProps) {
  return <label className={cn('text-sm font-medium text-foreground', className)} {...props} />;
}

export function FieldDescription({ className, ...props }: ParagraphProps) {
  return <p className={cn('text-sm leading-5 text-muted-foreground', className)} {...props} />;
}

export function FieldError({ children, className, ...props }: ParagraphProps) {
  if (!children) return null;
  return <p role="alert" className={cn('text-sm text-destructive', className)} {...props}>{children}</p>;
}

export function FieldSet({ children }: { children: ReactNode }) {
  return <fieldset className="min-w-0">{children}</fieldset>;
}

export function FieldLegend({ children }: { children: ReactNode }) {
  return <legend className="mb-3 text-sm font-medium text-foreground">{children}</legend>;
}
