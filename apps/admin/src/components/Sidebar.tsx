import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useAuth } from '../auth';
import { BrandLogo } from './BrandLogo';
import { Icon, type IconName } from './Icon';

interface Item {
  to: string;
  label: string;
  badge?: number;
  hidden?: boolean;
}
interface Entry {
  label: string;
  icon: IconName;
  to?: string;
  badge?: number;
  hidden?: boolean;
  children?: Item[];
}

const COLLAPSED_KEY = 'na.admin.sidebar.collapsed';
const read = () => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
};

function initials(name?: string | null) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Administrator',
  REVIEWER: 'Reviewer',
  EDITOR: 'Editor',
  TRANSLATOR: 'Translator',
};

export function Sidebar({ reviewCount, healthCount }: { reviewCount?: number; healthCount?: number }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(read);
  const isAdmin = user?.role === 'ADMIN';

  const entries: Entry[] = [
    { label: 'Overview', icon: 'overview', to: '/' },
    { label: 'Review queue', icon: 'review', to: '/review', badge: reviewCount },
    {
      label: 'Learning',
      icon: 'learning',
      children: [
        { to: '/articles', label: 'Guides' },
        { to: '/categories', label: 'Topics' },
        { to: '/questions', label: 'Question bank' },
        { to: '/facts', label: 'Myths & facts' },
      ],
    },
    {
      label: 'Scanning',
      icon: 'scanning',
      children: [
        { to: '/foods', label: 'Food table' },
        { to: '/ingredients', label: 'Ingredients' },
      ],
    },
    {
      label: 'Alerts',
      icon: 'alerts',
      children: [
        { to: '/alerts', label: 'Alerts' },
        { to: '/alerts/feeds', label: 'Official feeds' },
      ],
    },
    { label: 'Health workers', icon: 'health', to: '/health-workers', badge: healthCount, hidden: !isAdmin },
    {
      label: 'Reference',
      icon: 'reference',
      children: [
        { to: '/sources', label: 'Sources & laws' },
        { to: '/ui-strings', label: 'App text' },
        { to: '/languages', label: 'Languages' },
      ],
    },
    {
      label: 'Settings',
      icon: 'settings',
      children: [
        { to: '/settings/profile', label: 'My profile' },
        { to: '/users', label: 'People & roles', hidden: !isAdmin },
        { to: '/audit', label: 'Activity log', hidden: !isAdmin },
      ],
    },
  ];

  const matches = (to: string) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`));
  // Within a group, the longest matching page wins, so /alerts/feeds highlights "Official feeds" only.
  const currentChild = (children: Item[]) =>
    children.filter((c) => matches(c.to)).sort((a, b) => b.to.length - a.to.length)[0]?.to;
  // The group holding the current page starts open.
  const activeGroup = entries.find((e) => e.children?.some((c) => matches(c.to)))?.label;
  const [open, setOpen] = useState<string[]>(activeGroup ? [activeGroup] : []);
  useEffect(() => {
    if (activeGroup) setOpen((o) => (o.includes(activeGroup) ? o : [...o, activeGroup]));
  }, [activeGroup]);

  const setCollapsedSaved = (v: boolean) => {
    setCollapsed(v);
    try {
      localStorage.setItem(COLLAPSED_KEY, v ? '1' : '0');
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  };
  const toggleGroup = (label: string) => {
    if (collapsed) {
      // On the narrow rail a group can't show its pages, so open the full menu at that group.
      setCollapsedSaved(false);
      setOpen((o) => (o.includes(label) ? o : [...o, label]));
      return;
    }
    setOpen((o) => (o.includes(label) ? o.filter((x) => x !== label) : [...o, label]));
  };

  return (
    <nav className={`sidebar${collapsed ? ' collapsed' : ''}`} aria-label="Main">
      <div className="sidebar-brand">
        <BrandLogo width={150} className="brand-full" />
        <BrandLogo variant="symbol" width={40} className="brand-symbol" decorative={!collapsed} />
        <span className="brand-label">Content admin</span>
      </div>

      <div className="sidebar-nav">
        {entries
          .filter((e) => !e.hidden)
          .map((e) => {
            if (e.to) {
              return (
                <NavLink
                  key={e.label}
                  to={e.to}
                  end={e.to === '/'}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                  title={collapsed ? e.label : undefined}
                  aria-label={collapsed ? e.label : undefined}
                >
                  <Icon name={e.icon} />
                  <span className="nav-label">{e.label}</span>
                  {e.badge ? (
                    <span className="count" aria-label={`${e.badge} waiting`}>
                      {e.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            }
            const isOpen = !collapsed && open.includes(e.label);
            const holdsActive = e.label === activeGroup;
            const id = `group-${e.label.toLowerCase()}`;
            return (
              <div key={e.label} className="nav-group-block">
                <button
                  type="button"
                  className={`nav-item nav-parent${holdsActive ? ' within' : ''}`}
                  aria-expanded={isOpen}
                  aria-controls={id}
                  onClick={() => toggleGroup(e.label)}
                  title={collapsed ? e.label : undefined}
                  aria-label={collapsed ? e.label : undefined}
                >
                  <Icon name={e.icon} />
                  <span className="nav-label">{e.label}</span>
                  <span className={`chevron${isOpen ? ' up' : ''}`}>
                    <Icon name="chevron" size={16} />
                  </span>
                </button>
                <div id={id} className={`nav-children${isOpen ? ' open' : ''}`} hidden={!isOpen}>
                  {e.children!.filter((c) => !c.hidden).map((c) => {
                    const current = currentChild(e.children!) === c.to;
                    return (
                      <Link key={c.to} to={c.to} className={`nav-child${current ? ' active' : ''}`} aria-current={current ? 'page' : undefined}>
                        {c.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
      </div>

      <div className="sidebar-foot">
        <button
          type="button"
          className="nav-item collapse-toggle"
          onClick={() => setCollapsedSaved(!collapsed)}
          aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
          title={collapsed ? 'Expand menu' : undefined}
        >
          <Icon name={collapsed ? 'expand' : 'collapse'} />
          <span className="nav-label">Collapse menu</span>
        </button>
        <div className="me-row">
          <Link to="/settings/profile" className="me-link" title={`${user?.name || user?.email} · My profile`}>
            <span className="avatar" aria-hidden="true">
              {initials(user?.name ?? user?.email)}
            </span>
            <span className="me-text">
              <span className="me-name">{user?.name || user?.email}</span>
              <span className="me-role">{ROLE_LABEL[user?.role ?? ''] ?? user?.role}</span>
            </span>
          </Link>
          <button type="button" className="logout" onClick={logout} aria-label="Log out" title={collapsed ? 'Log out' : undefined}>
            <Icon name="logout" size={18} />
            <span className="nav-label">Logout</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
