import { useState } from 'react';
import { APP_NAME } from '../lib/shared';
import { loginAccount, registerAccount } from '../lib/api';

export default function AuthGate({ dbConfigured, onAuthSuccess, onContinueOffline }) {
  const [tab, setTab] = useState('signup'); // 'signup' | 'login'
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      let res;
      if (tab === 'signup') {
        res = await registerAccount(email, password, username);
      } else {
        res = await loginAccount(email, password);
      }
      if (res?.user?.username) {
        try {
          localStorage.setItem('tra_name', res.user.username);
        } catch {}
      }
      onAuthSuccess(res);
    } catch (e2) {
      setErr(e2.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel">
      <h1>{APP_NAME}</h1>
      <p className="sub">Create your driver account or sign in to race</p>

      <form className="card" onSubmit={handleSubmit}>
        <div className="gr">
          <button
            type="button"
            className={tab === 'signup' ? '' : 'g'}
            style={{ flex: 1 }}
            onClick={() => {
              setTab('signup');
              setErr('');
            }}
          >
            Create Account
          </button>
          <button
            type="button"
            className={tab === 'login' ? '' : 'g'}
            style={{ flex: 1 }}
            onClick={() => {
              setTab('login');
              setErr('');
            }}
          >
            Sign In
          </button>
        </div>

        {tab === 'signup' && (
          <label>
            Driver Name (permanent, unique — cannot be changed later)
            <input
              type="text"
              required
              minLength={3}
              maxLength={16}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. SpeedKing99"
            />
          </label>
        )}

        <label>
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>

        <label>
          Password (6+ characters)
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••"
          />
        </label>

        {err && <span style={{ color: 'var(--bad)', fontSize: 13, fontWeight: 700 }}>{err}</span>}

        <button type="submit" disabled={busy}>
          {busy ? 'Please wait…' : tab === 'signup' ? 'Create Account & Enter' : 'Sign In & Enter'}
        </button>

        {!dbConfigured && (
          <button type="button" className="g" onClick={onContinueOffline}>
            Continue Offline (Database Offline)
          </button>
        )}
      </form>
    </div>
  );
}
