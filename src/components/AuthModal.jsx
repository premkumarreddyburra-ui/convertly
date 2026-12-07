import React, { useState } from 'react';

// Prototype auth: stores the account in this browser only. Swap for a real
// provider (Supabase / Firebase / Clerk) before launch.
export default function AuthModal({ mode, setMode, onClose, onAuthed }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    setErr('');
    const users = JSON.parse(localStorage.getItem('cv_users') || '{}');
    const email = form.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email.');
    if (form.password.length < 6) return setErr('Password must be at least 6 characters.');
    if (mode === 'signup') {
      if (users[email]) return setErr('An account with this email already exists. Sign in instead.');
      users[email] = { name: form.name.trim() || email.split('@')[0], pw: btoa(form.password) };
      localStorage.setItem('cv_users', JSON.stringify(users));
    } else if (!users[email] || users[email].pw !== btoa(form.password)) {
      return setErr('Email or password is incorrect.');
    }
    onAuthed({ email, name: users[email].name });
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal card" onMouseDown={(e) => e.stopPropagation()}>
        <button className="x" onClick={onClose} aria-label="Close">×</button>
        <div className="tabs">
          <button className={mode === 'signin' ? 'on' : ''} onClick={() => setMode('signin')}>Sign in</button>
          <button className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>Sign up</button>
        </div>
        <h2>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
        <p className="muted">{mode === 'signin' ? 'Sign in to see your history and saved presets.' : 'Free forever. Save presets and keep a history of your files.'}</p>
        <button className="btn ghost wide" type="button" onClick={() => setErr('Google sign-in will be enabled once a real auth provider is connected.')}>
          <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
          Continue with Google
        </button>
        <div className="or"><span>or</span></div>
        <form onSubmit={submit}>
          {mode === 'signup' && <input placeholder="Full name" value={form.name} onChange={set('name')} />}
          <input placeholder="Email" type="email" value={form.email} onChange={set('email')} autoFocus />
          <input placeholder="Password" type="password" value={form.password} onChange={set('password')} />
          {err && <div className="err">{err}</div>}
          <button className="btn primary wide" type="submit">{mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        </form>
      </div>
    </div>
  );
}
