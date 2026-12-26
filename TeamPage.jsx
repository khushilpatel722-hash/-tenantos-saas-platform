/**
 * TeamPage (Week 3) - team members and invitations.
 * Admins (or any role with the right permissions) can invite people, give them a role,
 * suspend or reactivate them, and remove them. Buttons only appear when the user holds
 * the permission; the API checks it again on every call.
 */
import { useMemo, useState } from 'react';
import styled from 'styled-components';
import { Alert, Avatar, Badge, Button, Card, CardSubtitle, CardTitle, FormField, Input, PageHeader, Select, statusTone } from '../../components/ui';
import FullPageLoader from '../../components/common/FullPageLoader';
import { usersService, rolesService } from '../../services/accessService';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatDate, timeAgo } from '../../utils/format';
import { media } from '../../styles/theme';

const Layout = styled.div`
  display: grid;
  grid-template-columns: 1.8fr 1fr;
  gap: 20px;
  align-items: start;
  ${media.md} { grid-template-columns: 1fr; }
`;
const Wrap = styled.div`overflow-x: auto; margin-top: 14px;`;
const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  min-width: 560px;
  th { text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; color: ${({ theme }) => theme.colors.textSubtle}; padding: 8px 10px; }
  td { padding: 12px 10px; border-top: 1px solid ${({ theme }) => theme.colors.border}; vertical-align: middle; }
  .who { display: flex; gap: 10px; align-items: center; min-width: 0; }
  .who small { display: block; color: ${({ theme }) => theme.colors.textMuted}; }
  .actions { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
  select { min-width: 160px; }
`;
const Form = styled.form`display: grid; gap: 14px; margin-top: 16px;`;
const LinkBox = styled.div`
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radius.md};
  background: var(--brand-soft);
  border: 1px solid rgba(var(--brand-primary-rgb), 0.25);
  font-size: 13px;
  display: grid;
  gap: 8px;
  code { word-break: break-all; font-size: 12.5px; }
`;

export default function TeamPage() {
  useDocumentTitle('Team');
  const { user: me, can, features } = useAuth();
  const users = useAsync(() => usersService.list(), []);
  // Roles are needed for the dropdowns (needs roles:view or users:invite/update, which the API accepts).
  const roles = useAsync(() => (can('roles:view') || can('users:invite') || can('users:update') ? rolesService.list() : Promise.resolve({ roles: [] })), []);

  const [form, setForm] = useState({ name: '', email: '', role: 'Viewer' });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ saving: false, error: null, invite: null });
  const [busyId, setBusyId] = useState(null);

  const canInvite = can('users:invite') && features.userInvitations !== false;
  const roleOptions = useMemo(() => roles.data?.roles || [], [roles.data]);
  // Only offer roles the current user may hand out (the API enforces this too).
  const assignable = useMemo(() => roleOptions.filter((r) => r.permissions.every((p) => can(p))), [roleOptions, can]);

  const inviteLink = (invite) => `${window.location.origin}${invite.path}`;

  const submitInvite = async (e) => {
    e.preventDefault();
    setErrors({});
    setState({ saving: true, error: null, invite: null });
    try {
      const { invite } = await usersService.invite(form);
      setForm({ name: '', email: '', role: form.role });
      setState({ saving: false, error: null, invite });
      users.reload();
    } catch (err) {
      if (err.details) setErrors(err.details);
      setState({ saving: false, error: err, invite: null });
    }
  };

  const act = async (id, fn) => {
    setBusyId(id);
    setState((s) => ({ ...s, error: null }));
    try {
      const result = await fn();
      if (result?.invite) setState((s) => ({ ...s, invite: result.invite }));
      users.reload();
    } catch (err) {
      setState((s) => ({ ...s, error: err }));
    } finally {
      setBusyId(null);
    }
  };

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); } catch { /* the link is also selectable text */ }
  };

  if (users.loading && !users.data) return <FullPageLoader label="Loading team…" />;
  if (users.error && !users.data) return <Alert type="error">{users.error.message}</Alert>;
  const list = users.data?.users || [];

  return (
    <>
      <PageHeader title="Team" description="Invite people and choose what each of them can do." />
      <Layout>
        <Card>
          <CardTitle>{list.length} member{list.length === 1 ? '' : 's'}</CardTitle>
          <CardSubtitle>Changing a role takes effect immediately.</CardSubtitle>
          {state.error && !state.error.details && <Alert type="error" style={{ marginTop: 12 }}>{state.error.message}</Alert>}
          <Wrap>
            <Table>
              <thead><tr><th>Member</th><th>Role</th><th>Status</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {list.map((u) => {
                  const isMe = u.id === me.id;
                  const busy = busyId === u.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="who">
                          <Avatar name={u.name} />
                          <div><strong>{u.name}{isMe ? ' (you)' : ''}</strong><small>{u.email}</small></div>
                        </div>
                      </td>
                      <td>
                        {can('users:update') && !isMe && u.status !== 'invited' ? (
                          <Select aria-label={`Role of ${u.name}`} value={u.role} disabled={busy} onChange={(e) => act(u.id, () => usersService.update(u.id, { role: e.target.value }))}>
                            {!roleOptions.some((r) => r.name === u.role) && <option value={u.role}>{u.role}</option>}
                            {assignable.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
                          </Select>
                        ) : (
                          <Badge $tone="info">{u.role}</Badge>
                        )}
                      </td>
                      <td>
                        <Badge $tone={statusTone(u.status)} $dot $caps>{u.status}</Badge>
                        <small style={{ display: 'block', marginTop: 4, opacity: 0.7 }}>
                          {u.status === 'invited' ? `Invited ${formatDate(u.createdAt)}` : u.lastLogin ? `Seen ${timeAgo(u.lastLogin)}` : 'Never signed in'}
                        </small>
                      </td>
                      <td>
                        <div className="actions">
                          {u.status === 'invited' && canInvite && <Button size="sm" variant="secondary" loading={busy} onClick={() => act(u.id, () => usersService.reissueInvite(u.id))}>New link</Button>}
                          {can('users:update') && !isMe && u.status === 'active' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(u.id, () => usersService.update(u.id, { status: 'suspended' }))}>Suspend</Button>}
                          {can('users:update') && !isMe && u.status === 'suspended' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(u.id, () => usersService.update(u.id, { status: 'active' }))}>Reactivate</Button>}
                          {can('users:remove') && !isMe && <Button size="sm" variant="danger" disabled={busy} onClick={() => act(u.id, () => usersService.remove(u.id))}>Remove</Button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </Wrap>
        </Card>

        <div style={{ display: 'grid', gap: 20 }}>
          {state.invite && (
            <Card>
              <CardTitle>Invitation ready</CardTitle>
              <CardSubtitle>No email is sent. Copy this link and share it. It works once and expires on {formatDate(state.invite.expiresAt)}.</CardSubtitle>
              <LinkBox>
                <code>{inviteLink(state.invite)}</code>
                <div><Button size="sm" onClick={() => copy(inviteLink(state.invite))}>Copy link</Button></div>
              </LinkBox>
            </Card>
          )}

          {can('users:invite') && (
            <Card>
              <CardTitle>Invite a member</CardTitle>
              <CardSubtitle>{canInvite ? 'They choose their own password when they accept.' : 'Invitations are turned off for your organization.'}</CardSubtitle>
              {canInvite && (
                <Form onSubmit={submitInvite} noValidate>
                  <FormField label="Full name" error={errors.name}>
                    {(id, invalid) => <Input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} $invalid={invalid} />}
                  </FormField>
                  <FormField label="Work email" error={errors.email}>
                    {(id, invalid) => <Input id={id} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} $invalid={invalid} />}
                  </FormField>
                  <FormField label="Role" error={errors.role}>
                    {(id, invalid) => (
                      <Select id={id} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} $invalid={invalid}>
                        {assignable.map((r) => <option key={r.name} value={r.name}>{r.name}{r.isSystem ? '' : ' (custom)'}</option>)}
                      </Select>
                    )}
                  </FormField>
                  <Button type="submit" loading={state.saving}>Create invitation</Button>
                </Form>
              )}
            </Card>
          )}
        </div>
      </Layout>
    </>
  );
}
