/**
 * routes/RequireAccess.jsx  (Week 3)
 * Wraps child routes. Shows an "access denied" page unless the user holds the
 * permission (or any of `anyPermission`) and the feature flag (if given) is on.
 *   <Route element={<RequireAccess permission="users:view" />}> ... </Route>
 */
import { Link, Outlet } from 'react-router-dom';
import styled from 'styled-components';
import { Alert } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

const Box = styled.div`max-width: 560px; margin: 40px auto; display: grid; gap: 14px; a { font-weight: 600; }`;

export default function RequireAccess({ permission, anyPermission, feature }) {
  const { can, canAny, features } = useAuth();
  const allowed = anyPermission ? canAny(...anyPermission) : permission ? can(permission) : true;
  const featureOn = !feature || features[feature] !== false;

  if (allowed && featureOn) return <Outlet />;
  return (
    <Box>
      <Alert type="warning" title={featureOn ? 'You do not have access to this page' : 'This feature is turned off'}>
        {featureOn
          ? 'Your role does not include the permission this page needs. Ask an administrator of your organization to change your role.'
          : 'An administrator of your organization has switched this feature off.'}
      </Alert>
      <Link to="/app">Back to the dashboard</Link>
    </Box>
  );
}
