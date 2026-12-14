'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CustomerThemeButton, useCustomerTheme } from '@/components/CustomerThemeToggle';
import { EditorialSlideshow } from '@/components/EditorialSlideshow';

export default function LoginPage() {
  const router = useRouter();
  const [theme, toggleTheme] = useCustomerTheme();
  const [tab, setTab] = useState<'in' | 'up' | 'forgot'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);

  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotName, setForgotName] = useState('');
  const [forgotPassword, setForgotPassword] = useState('');
  const [forgotConfirm, setForgotConfirm] = useState('');
  const [showForgotPw, setShowForgotPw] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sign in failed.');
        return;
      }
      router.push(data.redirectTo || '/');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (regPassword !== regConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: regName,
          email: regEmail,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed.');
        return;
      }
      setTab('in');
      setEmail(regEmail);
      setPassword('');
      setNotice('Account created! Please sign in with your new credentials.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (forgotPassword !== forgotConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail,
          full_name: forgotName,
          new_password: forgotPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not reset password.');
        return;
      }
      setTab('in');
      setEmail(forgotEmail);
      setPassword('');
      setForgotPassword('');
      setForgotConfirm('');
      setNotice(data.message || 'Password updated! You can now sign in with your new password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={theme === 'dark' ? 'cust-root dark' : 'cust-root'}>
      <header className="site">
        <div className="wrap">
          <Link className="logo" href="/">
            CELESTE
            <small>BY PABEROLA</small>
          </Link>
          <div className="icons">
            <CustomerThemeButton theme={theme} onToggle={toggleTheme} />
            <Link href="/" className="btn btn-outline btn-sm">
              Back to Storefront
            </Link>
          </div>
        </div>
      </header>

      <section className="block">
        <div className="wrap">
          <div className="auth">
            <EditorialSlideshow
              className="ph"
              intervalMs={4000}
              slides={[
                { src: '/visuals/login-group-sitting.jpg', alt: 'Celeste studio group sitting and standing in cream, oat, and espresso outfits' },
                { src: '/visuals/login-duo-dresses.jpg', alt: 'Celeste duo in warm oat and champagne midi dresses' },
                { src: '/visuals/hero-group-sitting.jpg', alt: 'Celeste minimalist luxury lookbook group' },
              ]}
            />
            <div className="form">
              <div className="tabs">
                <button
                  type="button"
                  className={tab === 'in' ? 'on' : ''}
                  onClick={() => {
                    setTab('in');
                    setError('');
                  }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className={tab === 'up' ? 'on' : ''}
                  onClick={() => {
                    setTab('up');
                    setError('');
                  }}
                >
                  Create account
                </button>
              </div>

              <h2>
                {tab === 'in'
                  ? 'Welcome back'
                  : tab === 'up'
                    ? 'Create your account'
                    : 'Reset customer password'}
              </h2>

              {notice && (
                <div style={{ padding: '10px 14px', border: '1px solid var(--ok)', color: 'var(--ok)', fontSize: 13 }}>
                  {notice}
                </div>
              )}
              {error && (
                <div style={{ padding: '10px 14px', border: '1px solid var(--bad)', color: 'var(--bad)', fontSize: 13 }}>
                  {error}
                </div>
              )}

              {tab === 'in' ? (
                <form onSubmit={handleSignIn} style={{ display: 'grid', gap: 16 }}>
                  <div className="field">
                    <label>
                      Email <span className="req">*</span>
                    </label>
                    <input
                      className="input"
                      type="email"
                      required
                      placeholder="you@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>
                      Password <span className="req">*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        className="input"
                        type={showPw ? 'text' : 'password'}
                        required
                        placeholder="Enter password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((s) => !s)}
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                        title={showPw ? 'Hide password' : 'Show password'}
                        style={{
                          position: 'absolute',
                          right: 8,
                          top: 6,
                          height: 36,
                          width: 36,
                          border: 0,
                          background: 'none',
                          cursor: 'pointer',
                          color: 'var(--muted)',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        {showPw ? (
                          <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
                            <path d="M14.12 14.12a3 3 0 11-4.24-4.24M1 1l22 22" />
                          </svg>
                        ) : (
                          <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </button>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotEmail(email);
                          setError('');
                          setNotice('');
                          setTab('forgot');
                        }}
                        style={{
                          border: 0,
                          background: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          fontSize: 12.5,
                          color: 'var(--muted)',
                          textDecoration: 'underline',
                          textUnderlineOffset: 3,
                        }}
                      >
                        Forgot password?
                      </button>
                    </div>
                  </div>
                  <button className="btn btn-block" type="submit" disabled={loading}>
                    {loading ? 'Signing in...' : 'Sign in'}
                  </button>
                </form>
              ) : tab === 'up' ? (
                <form onSubmit={handleRegister} style={{ display: 'grid', gap: 14 }}>
                  <div className="field">
                    <label>
                      Full name <span className="req">*</span>
                    </label>
                    <input
                      className="input"
                      required
                      placeholder="Maria Santos"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>
                      Email <span className="req">*</span>
                    </label>
                    <input
                      className="input"
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>
                      Password <span className="req">*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        className="input"
                        type={showRegPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPw((s) => !s)}
                        aria-label={showRegPw ? 'Hide password' : 'Show password'}
                        style={{
                          position: 'absolute',
                          right: 8,
                          top: 6,
                          height: 36,
                          width: 36,
                          border: 0,
                          background: 'none',
                          cursor: 'pointer',
                          color: 'var(--muted)',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        {showRegPw ? (
                          <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
                            <path d="M14.12 14.12a3 3 0 11-4.24-4.24M1 1l22 22" />
                          </svg>
                        ) : (
                          <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </button>
                    </div>
                    <span className="hint">At least 8 characters</span>
                  </div>
                  <div className="field">
                    <label>
                      Confirm password <span className="req">*</span>
                    </label>
                    <input
                      className="input"
                      type={showRegPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                    />
                  </div>
                  <button className="btn btn-block" type="submit" disabled={loading}>
                    {loading ? 'Creating account...' : 'Create account'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleForgotPassword} style={{ display: 'grid', gap: 14 }}>
                  <div className="field">
                    <label>
                      Email <span className="req">*</span>
                    </label>
                    <input
                      className="input"
                      type="email"
                      required
                      placeholder="you@email.com"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>
                      Registered full name <span className="req">*</span>
                    </label>
                    <input
                      className="input"
                      required
                      placeholder="Maria Santos"
                      value={forgotName}
                      onChange={(e) => setForgotName(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>
                      New password <span className="req">*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        className="input"
                        type={showForgotPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        placeholder="At least 8 characters"
                        value={forgotPassword}
                        onChange={(e) => setForgotPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotPw((s) => !s)}
                        aria-label={showForgotPw ? 'Hide password' : 'Show password'}
                        style={{
                          position: 'absolute',
                          right: 8,
                          top: 6,
                          height: 36,
                          width: 36,
                          border: 0,
                          background: 'none',
                          cursor: 'pointer',
                          color: 'var(--muted)',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        {showForgotPw ? (
                          <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
                            <path d="M14.12 14.12a3 3 0 11-4.24-4.24M1 1l22 22" />
                          </svg>
                        ) : (
                          <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </button>
                    </div>
                    <span className="hint">At least 8 characters</span>
                  </div>
                  <div className="field">
                    <label>
                      Confirm new password <span className="req">*</span>
                    </label>
                    <input
                      className="input"
                      type={showForgotPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={forgotConfirm}
                      onChange={(e) => setForgotConfirm(e.target.value)}
                    />
                  </div>
                  <button className="btn btn-block" type="submit" disabled={loading}>
                    {loading ? 'Updating password...' : 'Update password'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-block"
                    onClick={() => {
                      setTab('in');
                      setError('');
                    }}
                  >
                    Back to Sign in
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
