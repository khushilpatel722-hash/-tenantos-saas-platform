/**
 * AcceptInvitePage (Week 3) - /accept-invite?token=...
 * The invited person sees who invited them, chooses a password and is signed in.
 * The link only works on the organization's own domain and only once.
 */
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, FormField, PasswordInput, Spinner } from '../../components/ui';
import { AuthSubtitle, AuthTitle, Form, FormFooter } from '../../components/common/AuthForm';
import { authService } from '../../services/authService';
import { useAuth } from '../../hooks/useAuth';
import { useTenant } from '../../hooks/useTenant';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function AcceptInvitePage() {
  useDocumentTitle('Accept invitation');
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const { slug, status: tenantStatus } = useTenant();
  const { startSession } = useAuth();
  const [invite, setInvite] = useState({ status: 'loading', data: null, error: null });
  const [form, setForm] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ saving: false, error: null });

  useEffect(() => {
    if (tenantStatus !== 'ready') return undefined;
    let active = true;
    authService
      .inviteInfo(token)
      .then(({ invite: data }) => active && setInvite({ status: 'ready', data, error: null }))
      .catch((error) => active && setInvite({ status: 'error', data: null, error }));
    return () => { active = false; };
  }, [token, tenantStatus]);

  if (!slug) return <Navigate to="/login" replace />;
  if (invite.status === 'loading' || tenantStatus === 'loading') return <Spinner />;

  if (invite.status === 'error') {
    return (
      <>
        <AuthTitle>Invitation problem</AuthTitle>
        <Alert type="error">{invite.error.message}</Alert>
        <FormFooter><Link to="/login">Go to sign in</Link></FormFooter>
      </>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setState({ saving: true, error: null });
    try {
      const data = await authService.acceptInvite({ token, ...form });
      startSession(data);
      navigate('/app', { replace: true });
    } catch (err) {
      if (err.details) setErrors(err.details);
      setState({ saving: false, error: err });
    }
  };

  return (
    <>
      <AuthTitle>Join {invite.data.organization}</AuthTitle>
      <AuthSubtitle>
        Hi {invite.data.name}, you were invited as <strong>{invite.data.role}</strong> ({invite.data.email}). Choose a password to finish.
      </AuthSubtitle>
      <Form onSubmit={submit} noValidate>
        {state.error && !state.error.details && <Alert type="error">{state.error.message}</Alert>}
        <FormField label="Password" error={errors.password} hint="8+ characters with upper, lower, number and symbol.">
          {(id, invalid) => <PasswordInput id={id} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} $invalid={invalid} />}
        </FormField>
        <FormField label="Confirm password" error={errors.confirmPassword}>
          {(id, invalid) => <PasswordInput id={id} autoComplete="new-password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} $invalid={invalid} />}
        </FormField>
        <Button type="submit" block loading={state.saving}>Create my account</Button>
      </Form>
    </>
  );
}
