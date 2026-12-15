import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, FileText, Stethoscope, Activity, Settings, Wallet } from 'lucide-react';

const navItems = [
  { to: '/', label: 'New Bill', icon: FileText, end: true },
  { to: '/bills', label: 'All Bills', icon: LayoutDashboard },
  { to: '/expenses', label: 'Expenses', icon: Wallet },
  { to: '/reports', label: 'Doctor Reports', icon: Stethoscope },
  { to: '/manage', label: 'Manage', icon: Settings },
];

export default function Layout() {
  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-800">
      <div className="no-print border-b border-slate-200/80 bg-white/90 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-600/30">
                <Activity size={20} />
              </div>
              <div>
                <div className="text-base font-semibold tracking-tight text-slate-900 leading-tight">MAACT Scan</div>
                <div className="text-[11px] text-slate-500 -mt-0.5">Diagnostic Centre</div>
              </div>
            </div>
            <nav className="flex items-center gap-1">
              {navItems.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon size={16} />
                  <span className="hidden sm:inline">{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      </div>
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 print-container">
        <Outlet />
      </main>
    </div>
  );
}
