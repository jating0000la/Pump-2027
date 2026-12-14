import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { LegacyImport } from '../features/data/LegacyImport';
import { PAGE_LABELS, useAuth, type User, type Page } from '../features/auth/AuthProvider';
type ManagedUser = User & { active: boolean };
type AuditEvent = {
  id: string;
  username: string | null;
  action: string;
  entity: string;
  createdAt: string;
};
function UserForm({
  user,
  onSaved,
  onCancel,
}: {
  user?: ManagedUser;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const { user: me } = useAuth();
  const [role, setRole] = useState<'admin' | 'collector'>(user?.role ?? 'collector');
  const [pages, setPages] = useState<Page[]>(
    user?.permissions ?? ['daily-entry', 'payment-collection'],
  );
  const [active, setActive] = useState(user?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    const password = String(data.get('password') ?? '');
    const body = user
      ? { role, permissions: pages, active, ...(password ? { password } : {}) }
      : { username: String(data.get('username')), password, role, permissions: pages };
    try {
      await apiFetch(`/users${user ? `/${user.id}` : ''}`, {
        method: user ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      });
      form.reset();
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account save failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>{user ? `Edit ${user.username}` : 'Create account'}</h2>
      <form onSubmit={submit}>
        <fieldset className="pending-fields" disabled={busy}>
          {!user && (
            <label className="field">
              Username
              <input
                name="username"
                required
                minLength={3}
                maxLength={40}
                pattern="[A-Za-z0-9][A-Za-z0-9_.-]{2,39}"
                autoComplete="off"
              />
            </label>
          )}
          <label className="field">
            {user ? 'Reset password (leave empty to keep current)' : 'Temporary password'}
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              required={!user}
              minLength={15}
              maxLength={128}
            />
          </label>
          <p className="muted">
            New and reset passwords must be changed at the next sign-in. Share them privately.
          </p>
          <label className="field">
            Role
            <select
              value={role}
              disabled={user?.id === me?.id}
              onChange={(e) => setRole(e.target.value as 'admin' | 'collector')}
            >
              <option value="collector">Collector</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <fieldset>
            <legend>Allowed pages</legend>
            <p className="muted">
              Collectors can use only the selected pages. Setup pages are read-only for collectors.
              Administrators have full access.
            </p>
            {Object.entries(PAGE_LABELS).map(([page, label]) => (
              <label className="permission-option" key={page}>
                <input
                  type="checkbox"
                  checked={role === 'admin' || pages.includes(page as Page)}
                  disabled={role === 'admin'}
                  onChange={(e) =>
                    setPages((current) =>
                      e.target.checked
                        ? [...current, page as Page]
                        : current.filter((value) => value !== page),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </fieldset>
          {user && (
            <label className="permission-option">
              <input
                type="checkbox"
                checked={active}
                disabled={user.id === me?.id}
                onChange={(e) => setActive(e.target.checked)}
              />
              Account active
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="form-actions">
            <button className="button button-primary">{busy ? 'Saving…' : 'Save account'}</button>
            <button className="button" type="button" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
export function UsersPage() {
  const cache = useQueryClient();
  const [editing, setEditing] = useState<ManagedUser | undefined>();
  const [creating, setCreating] = useState(false);
  const users = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await apiFetch<{ data: ManagedUser[] }>('/users')).data,
    retry: false,
  });
  const audit = useQuery({
    queryKey: ['audit'],
    queryFn: async () => (await apiFetch<{ data: AuditEvent[] }>('/users/audit')).data,
    retry: false,
  });
  const cancel = () => {
    setEditing(undefined);
    setCreating(false);
  };
  async function saved() {
    cancel();
    await cache.invalidateQueries({ queryKey: ['users'] });
    await cache.invalidateQueries({ queryKey: ['audit'] });
  }
  return (
    <div className="page">
      <header className="master-header">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>Users &amp; page access</h1>
          <p className="lede">
            Create accounts, choose allowed pages, reset passwords, and disable access. Changes sign
            the affected user out immediately.
          </p>
        </div>
        <button
          className="button button-primary"
          onClick={() => {
            setEditing(undefined);
            setCreating(true);
          }}
        >
          Create account
        </button>
      </header>
      <LegacyImport />
      {(creating || editing) && (
        <UserForm key={editing?.id ?? 'new'} user={editing} onSaved={saved} onCancel={cancel} />
      )}
      <section className="panel">
        <h2>Accounts</h2>
        {users.error && <p role="alert">{users.error.message}</p>}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Username</th>
                <th>Role</th>
                <th>Allowed pages</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.data?.map((user) => (
                <tr key={user.id}>
                  <td>{user.username}</td>
                  <td>{user.role}</td>
                  <td>
                    {user.role === 'admin'
                      ? 'All pages'
                      : user.permissions.map((page) => PAGE_LABELS[page]).join(', ') || 'No pages'}
                  </td>
                  <td>
                    {user.active ? 'Active' : 'Disabled'}
                    {user.mustChangePassword ? ' · Password change required' : ''}
                  </td>
                  <td>
                    <button
                      className="button button-small"
                      onClick={() => {
                        setCreating(false);
                        setEditing(user);
                      }}
                    >
                      Edit access
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <h2>Recent audit events</h2>
        {audit.error && <p role="alert">{audit.error.message}</p>}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>User</th>
                <th>Action</th>
                <th>Record type</th>
              </tr>
            </thead>
            <tbody>
              {audit.data?.map((event) => (
                <tr key={event.id}>
                  <td>{new Date(event.createdAt).toLocaleString()}</td>
                  <td>{event.username ?? 'System / unauthenticated'}</td>
                  <td>{event.action}</td>
                  <td>{event.entity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
