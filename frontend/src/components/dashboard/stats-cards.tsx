import { formatDurationMs } from '@/lib/formatters';
import { OverviewStats } from '@/types/document';
import { AlertTriangle, CheckCircle2, Clock, Files } from 'lucide-react';

interface StatsCardsProps {
  stats: OverviewStats | null;
}

export function StatsCards({ stats }: StatsCardsProps) {
  const completedCount = stats?.byStatus.COMPLETED ?? 0;
  const reviewCount = stats?.byStatus.NEEDS_REVIEW ?? 0;

  const cards = [
    {
      label: 'Total Documents',
      value: stats?.totalDocuments ?? 0,
      hint: `${stats?.totalExtractedInvoices ?? 0} extracted invoices`,
      icon: Files,
      tone: 'text-teal-700 bg-teal-50',
    },
    {
      label: 'Verified Clean',
      value: completedCount,
      hint: 'Passed all validation checks',
      icon: CheckCircle2,
      tone: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Needs Review',
      value: reviewCount,
      hint: `${stats?.openValidationIssues ?? 0} open validation issues`,
      icon: AlertTriangle,
      tone: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Avg Processing Time',
      value: formatDurationMs(stats?.avgProcessingTimeMs ?? null),
      hint: `${stats?.crossVerificationsCount ?? 0} cross-verifications`,
      icon: Clock,
      tone: 'text-sky-700 bg-sky-50',
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {card.label}
                </p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {card.value}
                </p>
              </div>
              <span className={`rounded-lg p-2.5 ${card.tone}`}>
                <Icon className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-3 text-xs text-slate-500">{card.hint}</p>
          </div>
        );
      })}
    </section>
  );
}
