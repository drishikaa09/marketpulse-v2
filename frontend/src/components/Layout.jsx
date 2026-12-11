import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/authContext';
import {
  canAccessCompanies,
  canAccessContacts,
  canAccessLeads,
  formatRoleLabel,
} from '../utils/roles';
import { Link } from 'react-router-dom';
import { Badge, Button } from './ui';

const Layout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Dashboard', end: true },
    canAccessCompanies(user?.role) && { to: '/companies', label: 'Companies' },
    canAccessContacts(user?.role) && { to: '/contacts', label: 'Contacts' },
    canAccessLeads(user?.role) && { to: '/leads', label: 'Leads' },
    user?.role === 'admin' && { to: '/users', label: 'Users' },
  ].filter(Boolean);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-indigo-600 text-sm font-bold text-white">
              M
            </span>
            <div>
              <p className="text-sm font-bold tracking-tight text-slate-900">
                MarketPulse
              </p>
              <p className="text-[11px] text-slate-500">Account Intelligence</p>
            </div>
          </div>
          <button
            type="button"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            Close
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          Signed in as{' '}
          <span className="font-medium text-slate-700">{user?.email}</span>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 lg:hidden"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label="Open navigation menu"
              aria-expanded={sidebarOpen}
            >
              Menu
            </button>
            <span className="text-sm font-semibold text-slate-900 lg:hidden">
              MarketPulse
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-right">
              <Link
                to="/profile"
                className="text-sm font-medium text-slate-800 hover:text-indigo-700 hover:underline"
              >
                {user?.name}
              </Link>
              <Badge variant="indigo">{formatRoleLabel(user?.role)}</Badge>
            </div>
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              Logout
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
