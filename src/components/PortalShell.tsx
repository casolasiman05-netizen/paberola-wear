'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AppUser } from '@/lib/types';
import { formatBranchName } from '@/lib/branches';
import { readImageFile } from '@/lib/image-upload';

export type NavIconType =
  | 'dashboard'
  | 'orders'
  | 'products'
  | 'inventory'
  | 'po'
  | 'suppliers'
  | 'users'
  | 'logs'
  | 'pos';

export interface NavItem {
  id: string;
  label: string;
  section?: string;
  badge?: number;
  icon?: NavIconType;
}

export interface PortalNotification {
  id: string;
  title: string;
  detail: string;
  tone?: 'ok' | 'warn' | 'bad' | 'info';
}

interface PortalShellProps {
  user: AppUser;
  portalTitle: string;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  notifications?: PortalNotification[];
  children: React.ReactNode;
}

function NavIcon({ type }: { type?: NavIconType }) {
  switch (type) {
    case 'orders':
      return (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
          <path d="M9 8h6M9 12h6" />
        </svg>
      );
    case 'products':
      return (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 01-8 0z" />
        </svg>
      );
    case 'inventory':
      return (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 7l9-4 9 4v10l-9 4-9-4z" />
          <path d="M3 7l9 4 9-4M12 11v10" />
        </svg>
      );
    case 'po':
      return (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 3h8l4 4v14H7z" />
          <path d="M14 3v5h5M10 13h6M10 17h6" />
        </svg>
      );
    case 'suppliers':
      return (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 6h11v10H2zM13 9h5l4 4v3h-9z" />
          <circle cx="7" cy="18" r="2" />
          <circle cx="17" cy="18" r="2" />
        </svg>
      );
    case 'users':
      return (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2 20c0-4 3-6 7-6s7 2 7 6" />
          <path d="M16 4.5a3.5 3.5 0 010 7M18 14c2.5.6 4 2.4 4 6" />
        </svg>
      );
    case 'logs':
    case 'pos':
      return (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M2 10h20M6 15h4" />
        </svg>
      );
    case 'dashboard':
    default:
      return (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
  }
}

export function PortalShell({
  user,
  portalTitle,
  navItems,
  activeTab,
  onTabChange,
  notifications = [],
  children,
}: PortalShellProps) {
  const router = useRouter();
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [readIds, setReadIds] = useState<string[]>([]);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const readStorageKey = `celeste-read-notifs-${user.user_id}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem('pb-mode');
      if (saved === 'light' || saved === 'dark') {
        requestAnimationFrame(() => setTheme(saved));
      }
      const savedAuto = localStorage.getItem('celeste-auto-refresh');
      if (savedAuto === 'off') {
        requestAnimationFrame(() => setAutoRefresh(false));
      }
      const savedRead = localStorage.getItem(readStorageKey);
      if (savedRead) {
        const parsed = JSON.parse(savedRead);
        if (Array.isArray(parsed)) {
          requestAnimationFrame(() => setReadIds(parsed.map(String)));
        }
      }
    } catch {
      // ignore
    }
  }, [readStorageKey]);

  function markAllNotificationsRead() {
    const merged = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)]));
    setReadIds(merged);
    try {
      localStorage.setItem(readStorageKey, JSON.stringify(merged));
    } catch {
      // ignore
    }
  }

  function dismissNotification(id: string) {
    const merged = Array.from(new Set([...readIds, id]));
    setReadIds(merged);
    try {
      localStorage.setItem(readStorageKey, JSON.stringify(merged));
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (!autoRefresh) return;
    const shouldSkip = () => {
      if (document.hidden) return true;
      if (document.querySelector('.overlay.open')) return true;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      return false;
    };
    const trigger = () => {
      if (shouldSkip()) return;
      router.refresh();
    };
    const interval = setInterval(trigger, 15000);
    const onVisible = () => {
      if (!document.hidden && !document.querySelector('.overlay.open')) {
        router.refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [autoRefresh, router]);

  function toggleAutoRefresh() {
    const next = !autoRefresh;
    setAutoRefresh(next);
    try {
      localStorage.setItem('celeste-auto-refresh', next ? 'on' : 'off');
    } catch {
      // ignore
    }
    if (next) router.refresh();
  }

  function triggerManualRefresh() {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => setRefreshing(false), 600);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickOpen((o) => !o);
        setQuickQuery('');
      } else if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
        setQuickOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem('pb-mode', next);
    } catch {
      // ignore
    }
  }

  async function signOut() {
    await fetch('/api/auth/session', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  const unreadNotifications = notifications.filter((n) => !readIds.includes(n.id));
  const unreadCount = unreadNotifications.length;
  const activeLabel =
    activeTab === 'account'
      ? 'Account Settings'
      : navItems.find((n) => n.id === activeTab)?.label || 'Overview';

  const isCollapsed = collapsed && !sidebarHovered;

  return (
    <div className="portal-root" data-theme={theme}>
      <div className={`app ${isCollapsed ? 'collapsed' : ''}`}>
        <aside
          className="sidebar"
          onMouseEnter={() => setSidebarHovered(true)}
          onMouseLeave={() => setSidebarHovered(false)}
        >
          <div className="brand">
            <i>C</i>
            <div>
              <span>Celeste</span>
              <span className="brand-sub">PABEROLA Wear · ORG-001</span>
            </div>
          </div>

          <nav className="nav">
            {navItems.map((item, idx) => {
              const prevSection = idx > 0 ? navItems[idx - 1].section : undefined;
              const showSection = Boolean(item.section && item.section !== prevSection);
              return (
                <React.Fragment key={item.id}>
                  {showSection && <div className="nav-label">{item.section}</div>}
                  <button
                    type="button"
                    className={activeTab === item.id ? 'active' : ''}
                    onClick={() => onTabChange(item.id)}
                  >
                    <b className="ic">
                      <NavIcon type={item.icon} />
                    </b>
                    <span>{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="count">{item.badge}</span>
                    )}
                  </button>
                </React.Fragment>
              );
            })}

            <div className="nav-bottom">
              <button
                type="button"
                className={activeTab === 'account' ? 'active' : ''}
                onClick={() => onTabChange('account')}
              >
                <b className="ic">
                  <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" />
                  </svg>
                </b>
                <span>Account Settings</span>
              </button>
              <button type="button" onClick={signOut}>
                <b className="ic">
                  <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
                  </svg>
                </b>
                <span>Sign out</span>
              </button>
            </div>
          </nav>
        </aside>

        <div className="main">
          <header className="topbar">
            <button
              className="btn btn-ghost btn-icon"
              onClick={() => setCollapsed((c) => !c)}
              aria-label="Collapse menu"
            >
              <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="crumb">
              Celeste / {portalTitle} / <b>{activeLabel}</b>
            </div>
            <div className="spacer" />

            {/* 0. Live Auto-Refresh Toggle & Manual Sync */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={toggleAutoRefresh}
                title={autoRefresh ? 'Auto-refreshing every 15s (click to pause)' : 'Auto-refresh paused (click to enable)'}
                style={{
                  height: 34,
                  padding: '0 10px',
                  fontSize: 12,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: autoRefresh ? 'var(--ok)' : 'var(--muted)',
                    boxShadow: autoRefresh ? '0 0 0 3px rgba(34,197,94,0.2)' : 'none',
                  }}
                />
                <span>{autoRefresh ? 'Live' : 'Paused'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-icon"
                onClick={triggerManualRefresh}
                aria-label="Refresh data now"
                title="Refresh data now"
              >
                <svg
                  className="svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    transition: 'transform 0.5s ease',
                    transform: refreshing ? 'rotate(360deg)' : 'none',
                  }}
                >
                  <path d="M21 12a9 9 0 11-2.64-6.36" />
                  <path d="M21 3v6h-6" />
                </svg>
              </button>
            </div>

            {/* 1. Notification Bell */}
            <div className="notif-wrap">
              <button
                type="button"
                className="btn btn-secondary btn-icon"
                aria-label="Notifications"
                title="Notifications"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
              >
                <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 01-3.46 0" />
                </svg>
                {unreadCount > 0 && <span className="notif-badge">{unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className="notif-pop">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid var(--line)' }}>
                    <b style={{ fontSize: 13 }}>Notifications</b>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ height: 24, padding: '0 8px' }}
                        onClick={markAllNotificationsRead}
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  {unreadNotifications.length === 0 ? (
                    <div className="notif-item" style={{ color: 'var(--muted)' }}>
                      You&apos;re all caught up.
                    </div>
                  ) : (
                    unreadNotifications.slice(0, 8).map((n) => (
                      <div key={n.id} className="notif-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                        <div>
                          <div style={{ fontWeight: 700, marginBottom: 2 }}>{n.title}</div>
                          <div style={{ color: 'var(--muted)' }}>{n.detail}</div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ height: 22, padding: '0 6px', fontSize: 11, flexShrink: 0 }}
                          onClick={() => dismissNotification(n.id)}
                          aria-label="Dismiss notification"
                          title="Dismiss"
                        >
                          ✕
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* 2. Theme Toggle */}
            <button
              className="btn btn-secondary btn-icon"
              onClick={toggleTheme}
              aria-label="Switch theme"
              title="Switch theme"
            >
              {theme === 'dark' ? (
                <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </svg>
              ) : (
                <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" />
                </svg>
              )}
            </button>

            {/* 3. Circular Profile Picture + Name with Dropdown (Account Settings & Sign out) */}
            <div className="profile-menu-wrap">
              <button
                type="button"
                className="profile-chip"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                title="Profile menu"
              >
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.full_name}
                    style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover' }}
                  />
                ) : (
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: 'var(--grad)',
                      color: 'var(--on-accent)',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 11,
                      fontWeight: 800,
                    }}
                  >
                    {user.full_name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span>{user.full_name}</span>
              </button>

              {profileOpen && (
                <div className="profile-pop">
                  <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--line)', marginBottom: 4 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{user.full_name}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {user.user_id} · {user.role_id}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onTabChange('account');
                    }}
                  >
                    Account Settings
                  </button>
                  <button
                    type="button"
                    style={{ color: 'var(--bad)' }}
                    onClick={signOut}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </header>

          <main className="content">{children}</main>
        </div>
      </div>

      {quickOpen && (
        <div
          className="overlay open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickOpen(false);
          }}
        >
          <div className="modal sm">
            <div className="modal-head">
              <h3>Quick jump (Ctrl+K)</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setQuickOpen(false)}>✕</button>
            </div>
            <div className="modal-body" style={{ display: 'grid', gap: 10 }}>
              <input
                className="input"
                autoFocus
                placeholder="Type a section name..."
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
              />
              <div style={{ display: 'grid', gap: 6 }}>
                {[...navItems, { id: 'account', label: 'Account Settings' }]
                  .filter((n) => n.label.toLowerCase().includes(quickQuery.toLowerCase()))
                  .map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className="btn btn-secondary"
                      style={{ justifyContent: 'space-between' }}
                      onClick={() => {
                        onTabChange(n.id);
                        setQuickOpen(false);
                      }}
                    >
                      <span>{n.label}</span>
                      <span className="sub">Go →</span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AccountSettingsCard({
  user,
  onSaved,
}: {
  user: AppUser;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState(user.full_name);
  const [contactNo, setContactNo] = useState(user.contact_no || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user.avatar_url ?? null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Change password modal state
  const [pwOpen, setPwOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwErr, setPwErr] = useState('');

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    try {
      const dataUrl = await readImageFile(file);
      setAvatarUrl(dataUrl);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Invalid image.');
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErr('');
    const res = await fetch('/api/account', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: fullName, contact_no: contactNo, avatar_url: avatarUrl }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || 'Failed to update');
    else {
      setMsg('Profile updated.');
      onSaved();
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwErr('');
    if (newPassword.length < 8) {
      setPwErr('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr('Passwords do not match.');
      return;
    }
    const res = await fetch('/api/account', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPassword }),
    });
    const d = await res.json();
    if (!res.ok) {
      setPwErr(d.error || 'Failed to update password.');
      return;
    }
    setPwOpen(false);
    setNewPassword('');
    setConfirmPassword('');
    setMsg('Password updated.');
    onSaved();
  }

  return (
    <>
      <div className="page-head">
        <h1>Account settings</h1>
        <p>Manage your personal profile, avatar, and password security.</p>
      </div>

      <div className="acct-grid">
        {/* Left Profile & Security Summary Card */}
        <div className="card" style={{ display: 'grid', gap: 16, textAlign: 'center', justifyItems: 'center' }}>
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={fullName}
              style={{ width: 88, height: 88, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--accent)' }}
            />
          ) : (
            <div
              style={{
                width: 88,
                height: 88,
                borderRadius: '50%',
                background: 'var(--grad)',
                color: 'var(--on-accent)',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 800,
                fontSize: 28,
              }}
            >
              {fullName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <div style={{ fontWeight: 800, fontSize: 18 }}>{fullName}</div>
            <div className="sub">{user.email}</div>
            <div className="btn-row" style={{ justifyContent: 'center', marginTop: 8 }}>
              <span className="badge b-info">{user.role_id}</span>
              {user.branch_id && <span className="badge b-ok">{formatBranchName(user.branch_id)}</span>}
            </div>
          </div>

          <div className="btn-row" style={{ justifyContent: 'center', width: '100%' }}>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
              Upload photo
              <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleAvatarChange} />
            </label>
            {avatarUrl && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAvatarUrl(null)}>
                Remove
              </button>
            )}
          </div>
          <span className="hint">JPG, PNG, or WebP · max 2 MB</span>

          <div style={{ width: '100%', borderTop: '1px solid var(--line)', paddingTop: 14, display: 'grid', gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textAlign: 'left' }}>Security</div>
            <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={() => setPwOpen(true)}>
              Change password
            </button>
          </div>
        </div>

        {/* Right Personal Details Form Card */}
        <form className="card" onSubmit={save}>
          <h3>Personal details</h3>
          <p className="sub mb">Users edit only their own profile information.</p>
          {msg && <p style={{ color: 'var(--ok)', marginBottom: 12 }}>{msg}</p>}
          {err && <p style={{ color: 'var(--bad)', marginBottom: 12 }}>{err}</p>}
          <div className="form-grid">
            <div className="field full">
              <label>Full name <span className="req">*</span></label>
              <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div className="field">
              <label>Email</label>
              <input className="input" value={user.email} readOnly />
              <span className="hint">Email cannot be changed here.</span>
            </div>
            <div className="field">
              <label>Contact no.</label>
              <input className="input" value={contactNo} onChange={(e) => setContactNo(e.target.value)} placeholder="09XX XXX XXXX" />
            </div>
          </div>
          <div className="btn-row" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
            <button className="btn btn-primary" type="submit">Save changes</button>
          </div>
        </form>
      </div>

      {pwOpen && (
        <div className="overlay open" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setPwOpen(false); }}>
          <form className="modal sm" onSubmit={savePassword}>
            <div className="modal-head">
              <h3>Change password</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setPwOpen(false)}>✕</button>
            </div>
            <div className="modal-body">
              {pwErr && <p style={{ color: 'var(--bad)', marginBottom: 10, fontSize: 13 }}>{pwErr}</p>}
              <div className="form-grid">
                <div className="field full">
                  <label>New password <span className="req">*</span></label>
                  <input
                    className="input"
                    type="password"
                    required
                    minLength={8}
                    placeholder="At least 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <div className="field full">
                  <label>Confirm password <span className="req">*</span></label>
                  <input
                    className="input"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setPwOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Update password</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
