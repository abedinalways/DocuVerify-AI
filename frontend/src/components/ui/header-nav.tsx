'use client';

import { GitCompareArrows, LayoutDashboard, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  { href: '/', label: 'Documents & Queue', icon: LayoutDashboard },
  { href: '/search', label: 'Search', icon: Search },
  { href: '/cross-verify', label: 'Cross-Verify', icon: GitCompareArrows },
];

export function HeaderNav({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  if (mobile) {
    return (
      <nav className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === '/'
              ? pathname === '/' || pathname.startsWith('/documents')
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="hidden md:flex items-center gap-1">
      {NAV_ITEMS.map((item) => {
        const active =
          item.href === '/'
            ? pathname === '/' || pathname.startsWith('/documents')
            : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? 'bg-teal-50 text-teal-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
