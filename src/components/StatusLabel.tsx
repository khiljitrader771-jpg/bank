import { CheckCircle2, Clock3, RotateCcw } from 'lucide-react';
import { TransactionStatus } from '../types/banking';

export function StatusLabel({ status }: { status: TransactionStatus }) {
  if (status === 'Settled') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Settled</span>
      </span>
    );
  }
  if (status === 'Clearing') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
        <Clock3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Clearing</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap shrink-0">
      <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Reversed</span>
    </span>
  );
}
