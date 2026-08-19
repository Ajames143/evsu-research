import { useAuth } from '../contexts/AuthContext';
import { PERMISSIONS } from '../utils/constants';

export function usePermissions() {
  const { user } = useAuth();

  const can = (action, resource = null) => {
    if (!user || !user.role) return false;

    const rolePerms = PERMISSIONS[user.role] || [];
    
    // 1. Global wildcard (e.g., admin)
    if (rolePerms.includes('*')) return true;

    const [domain] = action.split('.');

    // 2. Domain wildcard (e.g., coordinator has 'proposals.*')
    if (rolePerms.includes(`${domain}.*`)) return true;

    // 3. Exact match (e.g., faculty user has 'proposals.create')
    if (rolePerms.includes(action)) return true;

    // 4. Ownership match (e.g., action='proposals.edit', perm='proposals.edit_own')
    if (resource && rolePerms.includes(`${action}_own`)) {
      // The resource must have an instructor_id matching the current user
      return resource.instructor_id === user.instructor_id;
    }

    return false;
  };

  return { can, role: user?.role };
}
