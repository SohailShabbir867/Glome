import { ROLES } from '../../constants/roles.js';

/** Returns which row-level and modal team controls the signed-in actor may use for a target member. */
export const getTeamMemberAccess = (actor, target) => {
  const actorIsSuperAdmin = actor?.role === ROLES.SUPER_ADMIN;
  const targetIsSuperAdmin = target?.role === ROLES.SUPER_ADMIN;
  const isSelf = Boolean(actor?._id && target?._id && actor._id === target._id);
  const canModifyTarget = !targetIsSuperAdmin || actorIsSuperAdmin;

  return {
    canEdit: canModifyTarget,
    canResetPassword: canModifyTarget,
    canChangeRole: canModifyTarget && !isSelf,
    canChangeStatus: canModifyTarget && !isSelf,
    canAssignSuperAdmin: actorIsSuperAdmin,
  };
};
