import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { NAV } from '../navigation.js';

export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const items = NAV.filter((n) => n.roles.includes(user.role_code));
  const sections = [...new Set(items.map((i) => i.section))];

  const onLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex h-full">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-line bg-white transition lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center gap-2 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-coral font-extrabold text-white">E</div>
          <span className="text-lg font-extrabold">EdvoNest</span>
        </div>
        <nav className="h-[calc(100%-8.5rem)] overflow-y-auto px-3 pb-4">
          {sections.map((sec) => (
            <div key={sec} className="mt-4">
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-muted">{sec}</p>
              {items
                .filter((i) => i.section === sec)
                .map((i) => (
                  <NavLink
                    key={i.path}
                    to={i.path}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                        isActive ? 'bg-coral text-white shadow-sm' : 'text-ink/80 hover:bg-canvas'
                      }`
                    }
                  >
                    <i.icon size={17} /> {i.label}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="absolute bottom-0 w-full border-t border-line p-3">
          <div className="flex items-center gap-3 rounded-xl bg-canvas px-3 py-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-coral-soft text-xs font-bold text-coral">
              {user.first_name?.[0]}{user.last_name?.[0]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{user.full_name}</p>
              <p className="text-[10px] font-bold uppercase text-muted">{user.role_code.replace('_', ' ')}</p>
            </div>
            <button title="Sign out" onClick={onLogout} className="text-muted hover:text-coral">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-line bg-white/70 px-6 backdrop-blur">
          <div className="flex items-center gap-3">
            <button className="lg:hidden" onClick={() => setOpen(!open)}><Menu size={20} /></button>
            <div>
              <p className="text-sm font-bold">Welcome back, {user.first_name}!</p>
              <p className="text-xs text-muted">{user.school_name}</p>
            </div>
          </div>
        </header>
        {(user.role_code === 'PRINCIPAL' || user.role_code === 'MD') && (
          <div className="mx-6 mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800">
            <Eye size={14} />{' '}
            {user.role_code === 'MD'
              ? 'MANAGING DIRECTOR READ-ONLY OVERSIGHT MODE — complete visibility into Finance, Fee Structures, and immutable Admin/Accountant audit logs.'
              : 'VIEW-ONLY EXECUTIVE MODE — modifications are restricted to Administrators.'}
          </div>
        )}
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
