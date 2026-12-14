import { useState, type FormEvent } from 'react';
import { useAuth } from '../features/auth/AuthProvider';
export function LoginPage() {
  const auth = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    try {
      await auth.login(String(data.get('username')), String(data.get('password')));
      form.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-shell">
      <section className="panel auth-panel">
        <p className="eyebrow">Pump 2027</p>
        <h1>Sign in</h1>
        <p>Use the account provided by your administrator.</p>
        <form onSubmit={submit}>
          <label className="field">
            Username
            <input name="username" autoComplete="username" required maxLength={40} />
          </label>
          <label className="field">
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </label>
          {(error || auth.error) && <p role="alert">{error || auth.error}</p>}
          <button className="button button-primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}
