interface StatusBadgeProps {
  value: string;
}

const STYLE_MAP: Record<string, string> = {
  COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  MATCHED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  RESOLVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  SUCCEEDED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PROCESSING: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  STARTED: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  PENDING: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  NEEDS_REVIEW: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  PARTIAL_MATCH: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  WARNING: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  FAILED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  MISMATCH: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  ERROR: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  MISSING_IN_TARGET: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  MISSING_IN_SOURCE: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  OPEN: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  IGNORED: 'bg-slate-100 text-slate-600 ring-slate-400/20',
};

export function StatusBadge({ value }: StatusBadgeProps) {
  const classes =
    STYLE_MAP[value] ?? 'bg-slate-100 text-slate-700 ring-slate-500/20';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${classes}`}
    >
      {value.replace(/_/g, ' ')}
    </span>
  );
}
