import { CircleCheck } from 'lucide-react';

export type StatusCardProps = {
  title: string;
  description: string;
  status: string;
};

export function StatusCard({ title, description, status }: StatusCardProps) {
  return (
    <section className="flex min-h-36 flex-col gap-3 rounded-lg border border-border bg-card p-5 text-card-foreground">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-medium">{title}</h2>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-badge-success-background px-2 py-1 text-xs text-badge-success-foreground"><CircleCheck aria-hidden="true" className="size-3.5" />{status}</span>
      </div>
      <p className="text-sm leading-6 text-muted-foreground">{description}</p>
    </section>
  );
}
