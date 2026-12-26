import { useAuth } from '../../hooks/useAuth';

/** <Can permission="users:invite" feature="userInvitations">...</Can> renders children only when allowed. */
export default function Can({ permission, anyPermission, feature, children, fallback = null }) {
  const { can, canAny, features } = useAuth();
  const allowed = anyPermission ? canAny(...anyPermission) : permission ? can(permission) : true;
  const featureOn = !feature || features[feature] !== false;
  return allowed && featureOn ? children : fallback;
}
