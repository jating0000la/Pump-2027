import { useState, type FormEvent } from 'react';
import { useAuth } from '../features/auth/AuthProvider';
export function AccountPage() {
  const auth = useAuth();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage('');
    if (data.get('newPassword') !== data.get('confirm')) {
      setMessage('New passwords do not match.');
      setBusy(false);
      return;
    }
    try {
      await auth.changePassword(
        String(data.get('currentPassword')),
        String(data.get('newPassword')),
      );
      form.reset();
      setMessage('Password changed. Other sessions have been signed out.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel auth-panel">
      <h1>{auth.user?.mustChangePassword ? 'Change your temporary password' : 'Your account'}</h1>
      <p>Signed in as {auth.user?.username}. Use a password of 15–128 characters.</p>
      <form onSubmit={submit}>
        <label className="field">
          Current password
          <input
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </label>
        <label className="field">
          New password
          <input
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={15}
            maxLength={128}
          />
        </label>
        <label className="field">
          Confirm new password
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            minLength={15}
            maxLength={128}
          />
        </label>
        {message && <p role="status">{message}</p>}
        <button className="button button-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </form>
    </section>
  );
}
