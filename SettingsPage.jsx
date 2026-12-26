/**
 * SettingsPage
 *  GET /api/settings  -> everyone in the organization can view
 *  PUT /api/settings  -> Admin only (other roles see a read-only form)
 */
import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { Alert, Badge, Button, Card, CardSubtitle, CardTitle, FormField, Input, PageHeader, Select, statusTone } from '../../components/ui';
import BrandingCard from '../../components/common/BrandingCard';
import FullPageLoader from '../../components/common/FullPageLoader';
import { settingsService } from '../../services/tenantService';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { useTenant } from '../../hooks/useTenant';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatDate } from '../../utils/format';
import { media } from '../../styles/theme';

const Grid = styled.div`
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: 20px;
  align-items: start;
  ${media.md} { grid-template-columns: 1fr; }
`;

const FormGrid = styled.form`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 18px;
  .full { grid-column: 1 / -1; }
  ${media.sm} { grid-template-columns: 1fr; }
`;

const Details = styled.dl`
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 10px 16px;
  margin: 18px 0 0;
  font-size: 13.5px;
  dt { color: ${({ theme }) => theme.colors.textMuted}; }
  dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
`;

const TIMEZONES = ['Asia/Kolkata', 'UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Singapore', 'Asia/Dubai', 'Australia/Sydney'];
const LOCALES = ['en-IN', 'en-US', 'en-GB', 'hi-IN', 'de-DE', 'fr-FR'];
const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'];

export default function SettingsPage() {
  useDocumentTitle('Settings');
  const { user } = useAuth();
  const { tenant } = useTenant();
  const { can, features } = useAuth();
  const isAdmin = can('settings:update'); // Week 3: permission, not role name
  const { data, error, loading } = useAsync(() => settingsService.get(), []);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ saving: false, error: null, success: false });

  useEffect(() => {
    if (data?.settings) {
      const s = data.settings;
      setForm({ displayName: s.displayName || '', supportEmail: s.supportEmail || '', timezone: s.timezone, locale: s.locale, dateFormat: s.dateFormat });
    }
  }, [data]);

  if (loading && !form) return <FullPageLoader label="Loading settings…" />;
  if (error && !form) return <Alert type="error">{error.message}</Alert>;
  if (!form) return null;

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const withCurrent = (list, value) => (list.includes(value) ? list : [value, ...list]);

  const save = async (e) => {
    e.preventDefault();
    setErrors({});
    setState({ saving: true, error: null, success: false });
    try {
      await settingsService.update(form);
      setState({ saving: false, error: null, success: true });
    } catch (err) {
      if (err.details) setErrors(err.details);
      setState({ saving: false, error: err, success: false });
    }
  };

  return (
    <>
      <PageHeader title="Organization settings" description="Stored in your organization's own database." />
      <Grid>
        <Card>
          <CardTitle>General</CardTitle>
          <CardSubtitle>{isAdmin ? 'Only administrators can change these settings.' : 'Read-only: only administrators can change settings.'}</CardSubtitle>
          <FormGrid onSubmit={save} noValidate>
            {state.success && <div className="full"><Alert type="success">Settings saved.</Alert></div>}
            {state.error && !state.error.details && <div className="full"><Alert type="error">{state.error.message}</Alert></div>}
            <div className="full">
              <FormField label="Display name" error={errors.displayName}>
                {(id, invalid) => <Input id={id} value={form.displayName} onChange={update('displayName')} $invalid={invalid} disabled={!isAdmin} />}
              </FormField>
            </div>
            <div className="full">
              <FormField label="Support email" error={errors.supportEmail} hint="Shown to your team members for help requests.">
                {(id, invalid) => <Input id={id} type="email" value={form.supportEmail} onChange={update('supportEmail')} $invalid={invalid} disabled={!isAdmin} />}
              </FormField>
            </div>
            <FormField label="Time zone" error={errors.timezone}>
              {(id, invalid) => (
                <Select id={id} value={form.timezone} onChange={update('timezone')} $invalid={invalid} disabled={!isAdmin}>
                  {withCurrent(TIMEZONES, form.timezone).map((tz) => <option key={tz}>{tz}</option>)}
                </Select>
              )}
            </FormField>
            <FormField label="Locale" error={errors.locale}>
              {(id, invalid) => (
                <Select id={id} value={form.locale} onChange={update('locale')} $invalid={invalid} disabled={!isAdmin}>
                  {withCurrent(LOCALES, form.locale).map((l) => <option key={l}>{l}</option>)}
                </Select>
              )}
            </FormField>
            <FormField label="Date format" error={errors.dateFormat}>
              {(id, invalid) => (
                <Select id={id} value={form.dateFormat} onChange={update('dateFormat')} $invalid={invalid} disabled={!isAdmin}>
                  {DATE_FORMATS.map((f) => <option key={f}>{f}</option>)}
                </Select>
              )}
            </FormField>
            {isAdmin && <div className="full"><Button type="submit" loading={state.saving}>Save settings</Button></div>}
          </FormGrid>
        </Card>

        <BrandingCard canEdit={can('branding:update') && features.customBranding !== false} />

        <Card>
          <CardTitle>Workspace</CardTitle>
          <CardSubtitle>Managed by the TenantOS platform.</CardSubtitle>
          <Details>
            <dt>Organization</dt><dd>{tenant?.name}</dd>
            <dt>Workspace slug</dt><dd><code>{tenant?.slug}</code></dd>
            <dt>Domain</dt><dd>{tenant?.domain}</dd>
            <dt>Status</dt><dd><Badge $tone={statusTone(tenant?.status)} $caps $dot>{tenant?.status}</Badge></dd>
            <dt>Plan</dt><dd style={{ textTransform: 'capitalize' }}>{tenant?.plan}</dd>
            <dt>Created</dt><dd>{formatDate(tenant?.createdAt)}</dd>
          </Details>
          <Alert type="info" style={{ marginTop: 18 }}>Plan changes and billing arrive in a later phase.</Alert>
        </Card>
      </Grid>
    </>
  );
}
