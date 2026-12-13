import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/authContext';
import {
  canAccessCampaigns,
  canAccessCompanies,
  canAccessContacts,
  canAccessLeads,
  canAccessTasks,
  formatRoleLabel,
} from '../utils/roles';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Megaphone,
  Bell,
  Menu,
  Settings,
  Target,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { Button } from './ui';
import NotificationBell from './NotificationBell';

const Layout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key !== 'Escape') return;
      setSidebarOpen(false);
      setUserMenuOpen(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, []);

  const navItems = [
    { to: '/', label: 'Overview', end: true, icon: LayoutDashboard },
    canAccessCompanies(user?.role) && { to: '/companies', label: 'Companies', icon: Building2 },
    canAccessContacts(user?.role) && { to: '/contacts', label: 'Contacts', icon: Users },
    canAccessLeads(user?.role) && { to: '/leads', label: 'Leads', icon: Target },
    canAccessTasks(user?.role) && { to: '/tasks', label: 'Tasks', icon: CheckSquare },
    canAccessCampaigns(user?.role) && { to: '/campaigns', label: 'Campaigns', icon: Megaphone },
    { to: '/activities', label: 'Activities', icon: Activity },
    { to: '/notifications', label: 'Notifications', icon: Bell },
    user?.role === 'admin' && { to: '/users', label: 'Users', icon: UserCog },
    { to: '/profile', label: 'Settings', icon: Settings },
  ].filter(Boolean);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const currentLabel =
    navItems.find((item) => item.to === location.pathname)?.label ||
    (location.pathname.startsWith('/companies/')
      ? 'Company details'
      : location.pathname.startsWith('/campaigns/')
        ? 'Campaign details'
        : 'MarketPulse');

  return (
    <div className="relative min-h-screen bg-[var(--mp-bg)] text-slate-100 lg:flex">
      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-30 bg-[#02040a]/70 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[rgba(120,170,255,.12)] bg-[#09101d]/85 backdrop-blur-xl transition-[width,transform] duration-200 lg:static lg:translate-x-0 ${
          collapsed ? 'lg:w-[76px]' : 'lg:w-64'
        } ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } w-64`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[rgba(120,170,255,.10)] px-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-300/20 bg-cyan-400/10 shadow-[0_0_24px_rgba(32,207,255,.12)]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M3 13.5h3l2-5 4 9 3-7 2 3h4" stroke="#20CFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </span>
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold tracking-[.14em] text-slate-100">MARKETPULSE</p>
                <p className="truncate text-[10px] tracking-wide text-slate-500">B2B Revenue Intelligence</p>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={16} />
          </button>
          <button
            type="button"
            className="hidden h-8 w-8 items-center justify-center rounded-md border border-[rgba(120,170,255,.12)] text-slate-400 hover:text-cyan-200 lg:flex"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border border-cyan-300/10 bg-cyan-400/[0.08] text-cyan-200 shadow-[inset_2px_0_0_#20CFFF]'
                    : 'text-slate-400 hover:bg-white/[0.035] hover:text-slate-100'
                }`
              }
            >
              <Icon size={17} className="shrink-0" />
              {!collapsed ? <span>{item.label}</span> : null}
            </NavLink>
            );
          })}
        </nav>

        {!collapsed ? (
          <div className="border-t border-[rgba(120,170,255,.10)] p-4 text-xs text-slate-500">
            Signed in as <span className="font-medium text-slate-300">{user?.email}</span>
          </div>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[rgba(120,170,255,.10)] bg-[#050912]/75 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 lg:hidden"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label="Open navigation menu"
              aria-expanded={sidebarOpen}
            >
              <Menu size={16} />
            </button>
            <div className="hidden items-center gap-2 text-sm lg:flex">
              <span className="text-slate-500">MarketPulse</span>
              <span className="text-slate-700">/</span>
              <span className="font-medium text-slate-200">{currentLabel}</span>
            </div>
          </div>

          <div className="relative flex items-center gap-3">
            <NotificationBell />
            <button
              type="button"
              onClick={() => setUserMenuOpen((value) => !value)}
              className="flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 hover:border-[rgba(120,170,255,.12)] hover:bg-white/[0.03]"
              aria-expanded={userMenuOpen}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-cyan-300/20 bg-cyan-400/10 text-xs font-bold text-cyan-200">
                {String(user?.name || 'U').split(' ').map((part) => part[0]).join('').slice(0,2).toUpperCase()}
              </span>
              <span className="hidden text-right sm:block">
                <span className="block text-xs font-medium text-slate-200">{user?.name}</span>
                <span className="block text-[10px] text-slate-500">{formatRoleLabel(user?.role)}</span>
              </span>
            </button>
            {userMenuOpen ? (
              <div className="absolute right-0 top-12 w-44 rounded-lg border border-[rgba(120,170,255,.14)] bg-[#101b2b]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                <Link
                  to="/profile"
                  onClick={() => setUserMenuOpen(false)}
                  className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-300 hover:bg-cyan-400/[0.08] hover:text-cyan-200"
                >
                  <Settings size={15} /> Profile
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-300 hover:bg-red-400/[0.08] hover:text-red-200"
                >
                  <X size={15} /> Logout
                </button>
              </div>
            ) : null}
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              Logout
            </Button>
          </div>
        </header>

        <main className="relative flex-1 p-4 sm:p-5">
          <div className="pointer-events-none absolute right-[-12rem] top-[-14rem] h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(38,139,255,.09),transparent_68%)]" />
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
