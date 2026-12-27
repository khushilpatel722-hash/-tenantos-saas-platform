/**
 * RolesPage (Week 3) - roles, permissions and feature flags.
 *  - Built-in roles (Admin, Manager, Viewer) are shown read-only.
 *  - Admins create CUSTOM roles by ticking granular permissions.
 *  - Feature flags switch whole modules on or off for the organization.
 */
import { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { Alert, Badge, Button, Card, CardSubtitle, CardTitle, FormField, Input, PageHeader } from '../../components/ui';
import FullPageLoader from '../../components/common/FullPageLoader';
import { rolesService, featuresService } from '../../services/accessService';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { media } from '../../styles/theme';

const Layout = styled.div`
  display: grid;
  grid-template-columns: 1fr 1.2fr;
  gap: 20px;
  align-items: start;
  ${media.md} { grid-template-columns: 1fr; }
`;
const RoleList = styled.ul`list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 8px;`;
const RoleItem = styled.li`
  button {
    width: 100%;
    text-align: left;
    background: ${({ $active, theme }) => ($active ? 'var(--brand-soft)' : theme.colors.white)};
    border: 1px solid ${({ $active, theme }) => ($active ? 'var(--brand-primary)' : theme.colors.border)};
    border-radius: ${({ theme }) => theme.radius.md};
    padding: 12px 14px;
    cursor: pointer;
    display: grid;
    gap: 4px;
    font: inherit;
    color: inherit;
  }
  strong { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  small { color: ${({ theme }) => theme.colors.textMuted}; }
`;
const Group = styled.fieldset`
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
  padding: 10px 14px 12px;
  margin: 0;
  legend { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; padding: 0 6px; color: ${({ theme }) => theme.colors.textSubtle}; }
  label { display: flex; gap: 10px; align-items: center; padding: 5px 0; font-size: 14px; cursor: pointer; }
  input { width: 16px; height: 16px; accent-color: var(--brand-primary); }
  label.off { cursor: not-allowed; opacity: 0.6; }
`;
const Form = styled.form`display: grid; gap: 14px; margin-top: 16px;`;
const FlagRow = styled.div`
  display: flex; justify-content: space-between; gap: 16px; align-items: center;
  padding: 14px 0; border-top: 1px solid ${({ theme }) => theme.colors.border};
  p { color: ${({ theme }) => theme.colors.textMuted}; font-size: 13.5px; margin-top: 2px; }
  input { width: 20px; height: 20px; accent-color: var(--brand-primary); cursor: pointer; }
  input:disabled { cursor: not-allowed; }
`;

const EMPTY = { name: '', description: '', permissions: [] };

export default function RolesPage() {
  useDocumentTitle('Roles & access');
  const { can, refreshAccess } = useAuth();
  const roles = useAsync(() => rolesService.list(), []);
  const features = useAsync(() => featuresService.get(), []);

  const [selected, setSelected] = useState('new'); // role name or 'new'
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ saving: false, error: null, message: null });
  const [flagError, setFlagError] = useState(null);

  const list = roles.data?.roles || [];
  const groups = roles.data?.permissionGroups || [];
  const current = useMemo(() => list.find((r) => r.name === selected) || null, [list, selected]);
  const canManage = can('roles:manage');
  const editable = canManage && (!current || !current.isSystem);

  useEffect(() => {
    setErrors({});
    if (current) setForm({ name: current.name, description: current.description || '', permissions: current.permissions });
    else setForm(EMPTY);
  }, [current]);

  const toggle = (permission) =>
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(permission) ? f.permissions.filter((p) => p !== permission) : [...f.permissions, permission],
    }));

  const save = async (e) => {
    e.preventDefault();
    setErrors({});
    setState({ saving: true, error: null, message: null });
    try {
      if (current) await rolesService.update(current.id, { description: form.description, permissions: form.permissions });
      else {
        const { role } = await rolesService.create(form);
        setSelected(role.name);
      }
      setState({ saving: false, error: null, message: 'Role saved.' });
      roles.reload();
      refreshAccess().catch(() => {});
    } catch (err) {
      if (err.details) setErrors(err.details);
      setState({ saving: false, error: err, message: null });
    }
  };

  const remove = async () => {
    setState({ saving: true, error: null, message: null });
    try {
      await rolesService.remove(current.id);
      setSelected('new');
      setState({ saving: false, error: null, message: 'Role deleted.' });
      roles.reload();
    } catch (err) {
      setState({ saving: false, error: err, message: null });
    }
  };

  const setFlag = async (key, value) => {
    setFlagError(null);
    try {
      const data = await featuresService.update({ [key]: value });
      features.setData(data);
      refreshAccess().catch(() => {}); // sidebar and pages react at once
    } catch (err) {
      setFlagError(err.message);
    }
  };

  if (roles.loading && !roles.data) return <FullPageLoader label="Loading roles…" />;
  if (roles.error && !roles.data) return <Alert type="error">{roles.error.message}</Alert>;

  return (
    <>
      <PageHeader title="Roles & access" description="Decide who can do what, and which features your organization uses." />
      <Layout>
        <Card>
          <CardTitle>Roles</CardTitle>
          <CardSubtitle>Built-in roles cannot be changed. Create custom roles for anything else.</CardSubtitle>
          <RoleList>
            {list.map((r) => (
              <RoleItem key={r.name} $active={selected === r.name}>
                <button type="button" onClick={() => { setSelected(r.name); setState({ saving: false, error: null, message: null }); }}>
                  <strong>{r.name} <Badge $tone={r.isSystem ? 'neutral' : 'cyan'}>{r.isSystem ? 'built-in' : 'custom'}</Badge></strong>
                  <small>{r.permissions.length} permissions · {r.memberCount} member{r.memberCount === 1 ? '' : 's'}</small>
                </button>
              </RoleItem>
            ))}
            {canManage && (
              <RoleItem $active={selected === 'new'}>
                <button type="button" onClick={() => { setSelected('new'); setState({ saving: false, error: null, message: null }); }}>
                  <strong>+ New custom role</strong>
                </button>
              </RoleItem>
            )}
          </RoleList>
        </Card>

        <Card>
          <CardTitle>{current ? current.name : 'New custom role'}</CardTitle>
          <CardSubtitle>{current?.description || (editable ? 'Tick the permissions this role should have.' : 'You can view roles but not change them.')}</CardSubtitle>
          {state.message && <Alert type="success" style={{ marginTop: 12 }}>{state.message}</Alert>}
          {state.error && !state.error.details && <Alert type="error" style={{ marginTop: 12 }}>{state.error.message}</Alert>}
          <Form onSubmit={save} noValidate>
            {!current && editable && (
              <FormField label="Role name" error={errors.name}>
                {(id, invalid) => <Input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} $invalid={invalid} maxLength={40} />}
              </FormField>
            )}
            {editable && (
              <FormField label="Description" error={errors.description}>
                {(id, invalid) => <Input id={id} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} $invalid={invalid} maxLength={200} />}
              </FormField>
            )}
            {errors.permissions && <Alert type="error">{errors.permissions}</Alert>}
            {groups.map((g) => (
              <Group key={g.key}>
                <legend>{g.label}</legend>
                {g.permissions.map((p) => {
                  // you can only tick what you hold yourself (the API enforces this too)
                  const allowed = editable && can(p.key);
                  return (
                    <label key={p.key} className={allowed ? '' : 'off'}>
                      <input type="checkbox" checked={form.permissions.includes(p.key)} disabled={!allowed} onChange={() => toggle(p.key)} />
                      {p.label}
                    </label>
                  );
                })}
              </Group>
            ))}
            {editable && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Button type="submit" loading={state.saving}>{current ? 'Save role' : 'Create role'}</Button>
                {current && <Button type="button" variant="danger" disabled={state.saving} onClick={remove}>Delete role</Button>}
              </div>
            )}
          </Form>
        </Card>
      </Layout>

      <Card style={{ marginTop: 20 }}>
        <CardTitle>Feature flags</CardTitle>
        <CardSubtitle>{can('features:manage') ? 'Switch modules on or off for everyone in your organization.' : 'Only administrators can change feature flags.'}</CardSubtitle>
        {flagError && <Alert type="error" style={{ marginTop: 12 }}>{flagError}</Alert>}
        <div style={{ marginTop: 10 }}>
          {(features.data?.catalog || []).map((f) => (
            <FlagRow key={f.key}>
              <div>
                <strong>{f.label}</strong>
                <p>{f.description}</p>
              </div>
              <input
                type="checkbox"
                role="switch"
                aria-label={`${f.label} on or off`}
                checked={Boolean(features.data.flags[f.key])}
                disabled={!can('features:manage')}
                onChange={(e) => setFlag(f.key, e.target.checked)}
              />
            </FlagRow>
          ))}
        </div>
      </Card>
    </>
  );
}
