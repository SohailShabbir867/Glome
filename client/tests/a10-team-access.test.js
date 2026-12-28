import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getTeamMemberAccess } from '../src/features/admin/teamAccess.js';

const superAdmin = { _id: 'u-super', role: 'super_admin' };
const otherSuperAdmin = { _id: 'u-super-2', role: 'super_admin' };
const regularAdmin = { _id: 'u-admin', role: 'admin' };
const peerAdmin = { _id: 'u-admin-2', role: 'admin' };

test('non-super-admin cannot edit, reset password, demote, or block a super-admin row', () => {
  assert.deepEqual(getTeamMemberAccess(regularAdmin, superAdmin), {
    canEdit: false,
    canResetPassword: false,
    canChangeRole: false,
    canChangeStatus: false,
    canAssignSuperAdmin: false,
  });
});

test('non-super-admin retains normal edit and reset actions on non-super-admin rows', () => {
  assert.deepEqual(getTeamMemberAccess(regularAdmin, peerAdmin), {
    canEdit: true,
    canResetPassword: true,
    canChangeRole: true,
    canChangeStatus: true,
    canAssignSuperAdmin: false,
  });
  assert.deepEqual(getTeamMemberAccess(regularAdmin, regularAdmin), {
    canEdit: true,
    canResetPassword: true,
    canChangeRole: false,
    canChangeStatus: false,
    canAssignSuperAdmin: false,
  });
});

test('super-admin keeps full management controls on super-admin and admin rows', () => {
  assert.deepEqual(getTeamMemberAccess(superAdmin, otherSuperAdmin), {
    canEdit: true,
    canResetPassword: true,
    canChangeRole: true,
    canChangeStatus: true,
    canAssignSuperAdmin: true,
  });
  assert.deepEqual(getTeamMemberAccess(superAdmin, superAdmin), {
    canEdit: true,
    canResetPassword: true,
    canChangeRole: false,
    canChangeStatus: false,
    canAssignSuperAdmin: true,
  });
});
