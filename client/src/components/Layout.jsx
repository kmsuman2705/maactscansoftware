import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, FileText, Stethoscope, Settings, Wallet, Moon, Sun } from 'lucide-react';
import { useTheme } from '../theme';
import { BRAND_NAME, BRAND_SHORT, CENTER } from '../utils/format';

const navItems = [
  { to: '/', label: 'New Bill', icon: FileText, end: true },
  { to: '/bills', label: 'All Bills', icon: LayoutDashboard },
  { to: '/expenses', label: 'Expenses', icon: Wallet },
  { to: '/reports', label: 'Doctor Reports', icon: Stethoscope },
  { to: '/manage', label: 'Manage', icon: Settings },
];

export default function Layout() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-800 dark:bg-[#0b1220] dark:text-slate-200">
      <div className="no-print border-b border-slate-200/80 bg-white/90 backdrop-blur sticky top-0 z-30 dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black overflow-hidden shadow-sm">
                <img src={CENTER.logo} alt={BRAND_SHORT} className="h-9 w-9 object-contain" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-semibold tracking-tight text-slate-900 leading-tight dark:text-slate-50">{BRAND_SHORT}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 -mt-0.5 truncate" title={BRAND_NAME}>Diagnostic Centre</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <nav className="flex items-center gap-1 overflow-x-auto">
                {navItems.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50'
                      }`
                    }
                  >
                    <Icon size={16} />
                    <span className="hidden sm:inline">{label}</span>
                  </NavLink>
                ))}
              </nav>
              <button
                type="button"
                onClick={toggleTheme}
                title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50 transition-colors"
              >
                {isDark ? <Sun size={17} /> : <Moon size={17} />}
              </button>
            </div>
          </div>
        </div>
      </div>
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 print-container">
        <Outlet />
      </main>
    </div>
  );
}
