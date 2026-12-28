import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: 'client/vite.config.js',
  root: 'client',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});
after(() => vite.close());

const { canAccessRoleRoute } = await vite.ssrLoadModule('/src/routes/roleAccess.js');
const { canManageTeamMember } = await vite.ssrLoadModule('/src/features/admin/staffPermissions.js');
const { ROLES, ADMIN_ROLES } = await vite.ssrLoadModule('/src/constants/roles.js');

test('team route requires the staff permission, including on direct navigation', () => {
  assert.equal(
    canAccessRoleRoute({ role: ROLES.ADMIN }, { allowedRoles: ADMIN_ROLES, requiredPermission: 'staff' }),
    false
  );
  assert.equal(
    canAccessRoleRoute({ role: ROLES.ADMIN, permissions: ['staff'] }, { allowedRoles: ADMIN_ROLES, requiredPermission: 'staff' }),
    false
  );
  assert.equal(
    canAccessRoleRoute({ role: ROLES.SUPER_ADMIN }, { allowedRoles: ADMIN_ROLES, requiredPermission: 'staff' }),
    true
  );
  assert.equal(
    canAccessRoleRoute({ role: ROLES.CUSTOMER }, { allowedRoles: ADMIN_ROLES, requiredPermission: 'staff' }),
    false
  );
});

test('regular admins do not get actions for super-admin rows', () => {
  assert.equal(canManageTeamMember(ROLES.ADMIN, ROLES.SUPER_ADMIN), false);
  assert.equal(canManageTeamMember(ROLES.ADMIN, ROLES.ADMIN), true);
  assert.equal(canManageTeamMember(ROLES.SUPER_ADMIN, ROLES.SUPER_ADMIN), true);
});
