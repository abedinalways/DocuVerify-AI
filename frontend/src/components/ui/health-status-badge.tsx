'use client';

import { fetchHealth } from '@/lib/documents-api';
import { HealthReport } from '@/types/document';
import { useEffect, useState } from 'react';

export function HealthStatusBadge() {
  const [health, setHealth] = useState<HealthReport | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchHealth()
      .then((report) => {
        if (mounted) {
          setHealth(report);
        }
      })
      .catch(() => {
        if (mounted) {
          setHealth(null);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const isHealthy = health?.status === 'ok';

  return (
    <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
      <span
        className={`h-2 w-2 rounded-full ${
          health === null
            ? 'bg-slate-400'
            : isHealthy
              ? 'bg-emerald-500'
              : 'bg-amber-500'
        }`}
      />
      <span>
        {health === null
          ? 'API Offline'
          : isHealthy
            ? 'All Services Online'
            : 'Degraded'}
      </span>
    </div>
  );
}
