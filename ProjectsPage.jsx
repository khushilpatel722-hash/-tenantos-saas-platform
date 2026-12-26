/**
 * ProjectsPage (Week 2) - sample tenant-scoped data.
 * The list comes from GET /api/projects, which reads ONLY this organization's
 * own database. The "database" chip shows which database answered, as proof.
 */
import { useState } from 'react';
import styled from 'styled-components';
import { Alert, Badge, Button, Card, CardSubtitle, CardTitle, FormField, Input, PageHeader, Select } from '../../components/ui';
import FullPageLoader from '../../components/common/FullPageLoader';
import { projectService } from '../../services/brandingService';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatDate } from '../../utils/format';
import { media } from '../../styles/theme';

const Layout = styled.div`
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 20px;
  align-items: start;
  ${media.md} { grid-template-columns: 1fr; }
`;

const List = styled.ul`
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
  display: grid;
  gap: 10px;
`;

const Item = styled.li`
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-left: 4px solid var(--brand-primary);
  border-radius: ${({ theme }) => theme.radius.md};
  padding: 14px 16px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  h3 { font-size: 15px; margin-bottom: 4px; }
  p { color: ${({ theme }) => theme.colors.textMuted}; font-size: 13.5px; }
  small { color: ${({ theme }) => theme.colors.textSubtle}; display: block; margin-top: 6px; }
`;

const Form = styled.form`display: grid; gap: 14px; margin-top: 16px;`;

const TONE = { planning: 'neutral', active: 'info', completed: 'success' };

export default function ProjectsPage() {
  useDocumentTitle('Projects');
  const { can } = useAuth();
  const canCreate = can('projects:create');
  const canDelete = can('projects:delete');
  const { data, error, loading, reload } = useAsync(() => projectService.list(), []);
  const [form, setForm] = useState({ name: '', description: '', status: 'planning' });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ saving: false, error: null });

  const create = async (e) => {
    e.preventDefault();
    setErrors({});
    setState({ saving: true, error: null });
    try {
      await projectService.create(form);
      setForm({ name: '', description: '', status: 'planning' });
      setState({ saving: false, error: null });
      reload();
    } catch (err) {
      if (err.details) setErrors(err.details);
      setState({ saving: false, error: err });
    }
  };

  const remove = async (id) => {
    try {
      await projectService.remove(id);
      reload();
    } catch (err) {
      setState({ saving: false, error: err });
    }
  };

  if (loading && !data) return <FullPageLoader label="Loading projects…" />;
  if (error && !data) return <Alert type="error">{error.message}</Alert>;

  const projects = data?.projects || [];
  const meta = data?.meta;

  return (
    <>
      <PageHeader title="Projects" description="Sample data stored in your organization's own database." />
      <Layout>
        <Card>
          <CardTitle>
            {projects.length} project{projects.length === 1 ? '' : 's'}{' '}
            {meta && <Badge $tone="cyan" $dot>{meta.database}</Badge>}
          </CardTitle>
          <CardSubtitle>Other organizations can never see these records.</CardSubtitle>
          {state.error && !state.error.details && <Alert type="error" style={{ marginTop: 12 }}>{state.error.message}</Alert>}
          {projects.length === 0 ? (
            <Alert type="info" style={{ marginTop: 16 }}>No projects yet.</Alert>
          ) : (
            <List>
              {projects.map((p) => (
                <Item key={p.id}>
                  <div>
                    <h3>{p.name}</h3>
                    {p.description && <p>{p.description}</p>}
                    <small>Created {formatDate(p.createdAt)} by {p.createdByName || 'unknown'}</small>
                  </div>
                  <div style={{ display: 'grid', gap: 8, justifyItems: 'end' }}>
                    <Badge $tone={TONE[p.status] || 'neutral'} $caps>{p.status}</Badge>
                    {canDelete && <Button type="button" variant="ghost" size="sm" onClick={() => remove(p.id)}>Delete</Button>}
                  </div>
                </Item>
              ))}
            </List>
          )}
        </Card>

        {canCreate && (
          <Card>
            <CardTitle>New project</CardTitle>
            <CardSubtitle>Admins and Managers can create projects.</CardSubtitle>
            <Form onSubmit={create} noValidate>
              <FormField label="Name" error={errors.name}>
                {(id, invalid) => <Input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} $invalid={invalid} />}
              </FormField>
              <FormField label="Description" error={errors.description}>
                {(id, invalid) => <Input id={id} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} $invalid={invalid} />}
              </FormField>
              <FormField label="Status" error={errors.status}>
                {(id, invalid) => (
                  <Select id={id} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} $invalid={invalid}>
                    <option value="planning">planning</option>
                    <option value="active">active</option>
                    <option value="completed">completed</option>
                  </Select>
                )}
              </FormField>
              <Button type="submit" loading={state.saving}>Create project</Button>
            </Form>
          </Card>
        )}
      </Layout>
    </>
  );
}
