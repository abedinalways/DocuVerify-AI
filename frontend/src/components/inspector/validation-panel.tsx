'use client';

import { StatusBadge } from '@/components/ui/status-badge';
import { extractErrorMessage } from '@/lib/api-client';
import { resolveValidationIssue } from '@/lib/validation-api';
import { ValidationIssue, ValidationStatus } from '@/types/document';
import { Check, EyeOff, RotateCcw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

interface ValidationPanelProps {
  issues: ValidationIssue[];
  onUpdated: () => void;
}

export function ValidationPanel({ issues, onUpdated }: ValidationPanelProps) {
  const [busyIssueId, setBusyIssueId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const openIssues = issues.filter((issue) => issue.status === 'OPEN');

  const handleStatusChange = async (issueId: string, status: ValidationStatus) => {
    setBusyIssueId(issueId);
    setErrorMessage(null);
    try {
      await resolveValidationIssue(issueId, status);
      onUpdated();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to update issue status.'));
    } finally {
      setBusyIssueId(null);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Validation Checks
          </h2>
          <p className="text-xs text-slate-500">
            {openIssues.length === 0
              ? 'All automated validation rules passed.'
              : `${openIssues.length} open issue(s) flagged for review.`}
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            openIssues.length === 0
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-amber-50 text-amber-800'
          }`}
        >
          {openIssues.length} Open
        </span>
      </div>

      {errorMessage && (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {errorMessage}
        </div>
      )}

      {issues.length === 0 ? (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-800">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          No validation errors or discrepancies detected.
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {issues.map((issue) => (
            <div
              key={issue.id}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge value={issue.severity} />
                  <StatusBadge value={issue.status} />
                  <span className="font-mono text-[11px] font-semibold text-slate-700">
                    {issue.ruleCode}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {issue.status === 'OPEN' ? (
                    <>
                      <button
                        type="button"
                        disabled={busyIssueId === issue.id}
                        onClick={() => handleStatusChange(issue.id, 'RESOLVED')}
                        className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <Check className="h-3 w-3" />
                        Resolve
                      </button>
                      <button
                        type="button"
                        disabled={busyIssueId === issue.id}
                        onClick={() => handleStatusChange(issue.id, 'IGNORED')}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <EyeOff className="h-3 w-3" />
                        Ignore
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busyIssueId === issue.id}
                      onClick={() => handleStatusChange(issue.id, 'OPEN')}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reopen
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-2 text-slate-700">{issue.message}</p>

              {(issue.expectedValue || issue.actualValue) && (
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                  {issue.expectedValue && (
                    <span>
                      Expected:{' '}
                      <strong className="text-slate-700">{issue.expectedValue}</strong>
                    </span>
                  )}
                  {issue.actualValue && (
                    <span>
                      Actual:{' '}
                      <strong className="text-slate-700">{issue.actualValue}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
