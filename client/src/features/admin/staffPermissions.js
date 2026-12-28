import { ROLES } from '@/constants/roles';

export const canManageTeamMember = (currentRole, targetRole) =>
  currentRole === ROLES.SUPER_ADMIN || targetRole !== ROLES.SUPER_ADMIN;
