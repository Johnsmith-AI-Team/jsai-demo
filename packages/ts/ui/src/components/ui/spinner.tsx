/// <reference path="../../css-modules.d.ts" />
import { LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/cn';
import styles from './spinner.module.css';

export function Spinner({ className, label }: { className?: string; label: string }) {
  return <LoaderCircle aria-label={label} role="img" className={cn('size-4', styles.root, className)} />;
}
