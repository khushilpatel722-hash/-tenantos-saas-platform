import { useAuth } from './useAuth';

/** Week 3: const { can, features } = usePermissions();  can('projects:create'), features.projects */
export function usePermissions() {
  const { can, canAny, permissions, features } = useAuth();
  return { can, canAny, permissions, features };
}
