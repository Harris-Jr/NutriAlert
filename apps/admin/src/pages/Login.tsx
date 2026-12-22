import { useState } from 'react';
import { STAFF_ROLES, type AuthTokens } from '@nutrialert/shared';
import { api, errMsg, session } from '../api';
import { useAuth } from '../auth';
import { BrandLogo } from '../components/BrandLogo';

export function Login() {
  const { setUser } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const t = await api<AuthTokens>('/auth/login', { body: { email, password } });
      if (!STAFF_ROLES.includes(t.user.role)) {
        setError('This account does not have access to the admin panel. Ask an administrator to give you a role.');
        return;
      }
      session.save(t);
      setUser(t.user);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit}>
        <BrandLogo width={170} />
        <h1>Admin sign in</h1>
        <p className="muted">For editors, translators and reviewers.</p>
        <label className="field">
          <span className="field-label">Email</span>
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <div className="error-box">{error}</div>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
