'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  History, Moon, ScanLine, Settings, Sun, SunMoon,
} from 'lucide-react';
import { useTheme } from './ThemeProvider';

const NAV = [
  { href: '/',         label: 'Scan',     Icon: ScanLine },
  { href: '/history',  label: 'History',  Icon: History  },
  { href: '/settings', label: 'Settings', Icon: Settings  },
];

// ── Theme toggle cycle: system → light → dark → system ────────────────────
function ThemeToggle() {
  const { colorMode, isDark, setColorMode } = useTheme();

  function cycle() {
    if (colorMode === 'system') setColorMode('light');
    else if (colorMode === 'light') setColorMode('dark');
    else setColorMode('system');
  }

  const Icon = colorMode === 'system' ? SunMoon : isDark ? Moon : Sun;
  const label = colorMode === 'system' ? 'System' : colorMode === 'light' ? 'Light' : 'Dark';

  return (
    <button
      onClick={cycle}
      title={`Theme: ${label} (click to cycle)`}
      className="flex items-center gap-2 w-full px-3 py-2.5 rounded-xl
                 text-txt-muted hover:text-txt hover:bg-surface-elevated
                 transition-colors duration-150 text-sm font-medium group"
    >
      <Icon size={18} className="shrink-0" />
      <span className="hidden lg:block">{label}</span>
    </button>
  );
}

// ── Desktop sidebar ───────────────────────────────────────────────────────
function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden md:flex flex-col w-16 lg:w-56 h-screen sticky top-0
                      border-r border-border bg-surface shrink-0 overflow-hidden">
      {/* Logo */}
      <div className="flex items-center gap-3 px-3 py-4 lg:px-4 border-b border-border">
        <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center shrink-0">
          <ScanLine size={18} className="text-accent-fg" />
        </div>
        <div className="hidden lg:block min-w-0">
          <p className="text-sm font-800 text-txt leading-tight truncate font-extrabold">BrailleAI</p>
          <p className="text-xs text-txt-muted truncate">Vision Reader</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex flex-col gap-1 p-2 flex-1">
        {NAV.map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl
                          transition-colors duration-150 text-sm font-medium
                          ${active
                            ? 'bg-accent text-accent-fg'
                            : 'text-txt-muted hover:text-txt hover:bg-surface-elevated'
                          }`}
            >
              <Icon size={18} className="shrink-0" />
              <span className="hidden lg:block">{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Theme toggle */}
      <div className="p-2 border-t border-border">
        <ThemeToggle />
      </div>
    </aside>
  );
}

// ── Mobile top bar + bottom nav ───────────────────────────────────────────
function MobileHeader() {
  const { isDark, setColorMode, colorMode } = useTheme();
  function cycle() {
    if (colorMode === 'system') setColorMode('light');
    else if (colorMode === 'light') setColorMode('dark');
    else setColorMode('system');
  }
  const Icon = colorMode === 'system' ? SunMoon : isDark ? Moon : Sun;

  return (
    <header className="md:hidden sticky top-0 z-30 flex items-center justify-between
                       px-4 h-14 bg-surface border-b border-border">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center">
          <ScanLine size={15} className="text-accent-fg" />
        </div>
        <span className="font-extrabold text-txt text-sm">BrailleAI</span>
      </div>
      <button onClick={cycle} className="p-2 rounded-xl text-txt-muted hover:text-txt hover:bg-surface-elevated transition-colors">
        <Icon size={20} />
      </button>
    </header>
  );
}

function MobileBottomNav() {
  const pathname = usePathname();
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 flex bg-surface
                    border-t border-border safe-bottom">
      {NAV.map(({ href, label, Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            className={`flex-1 flex flex-col items-center gap-1 py-2.5 text-xs font-medium
                        transition-colors duration-150
                        ${active ? 'text-accent' : 'text-txt-muted hover:text-txt'}`}
          >
            <Icon size={22} strokeWidth={active ? 2.5 : 2} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

// ── Shell ─────────────────────────────────────────────────────────────────
export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-bg">
      <Sidebar />
      <div className="flex flex-col flex-1 min-w-0">
        <MobileHeader />
        <main className="flex-1 overflow-auto pb-20 md:pb-0">
          {children}
        </main>
        <MobileBottomNav />
      </div>
    </div>
  );
}
