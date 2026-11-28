import { FileCheck2 } from 'lucide-react';
import Link from 'next/link';
import { ReactNode } from 'react';
import { HeaderNav } from './header-nav';
import { HealthStatusBadge } from './health-status-badge';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white shadow-sm">
                <FileCheck2 className="h-5 w-5" />
              </span>
              <div className="leading-tight">
                <span className="block text-base font-semibold tracking-tight text-slate-900">
                  DocuVerify AI
                </span>
                <span className="block text-[11px] font-medium text-slate-500">
                  Document Intelligence
                </span>
              </div>
            </Link>

            <HeaderNav />
          </div>

          <HealthStatusBadge />
        </div>

        <HeaderNav mobile />
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
