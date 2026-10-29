import { defineModel as defineSession } from './system-sessions.model.js';
import { defineModel as defineLoginAttempt } from './system-login-attempts.model.js';
import { defineModel as defineUser } from './system-users.model.js';
import { defineModel as defineRole } from './system-roles.model.js';
import { defineModel as definePermission } from './system-permissions.model.js';
import { defineModel as defineUserRole } from './system-user-roles.model.js';
import { defineModel as defineRolePermission } from './system-role-permissions.model.js';
import { registerAssociations } from './associations.js';
export function initModels(sequelize) {
  if (!sequelize) throw new TypeError('Sequelize instance gerekli.');
  const models = {
    Session: defineSession(sequelize),
    LoginAttempt: defineLoginAttempt(sequelize),
    User: defineUser(sequelize),
    Role: defineRole(sequelize),
    Permission: definePermission(sequelize),
    UserRole: defineUserRole(sequelize),
    RolePermission: defineRolePermission(sequelize),
  };
  registerAssociations(models);
  return Object.freeze(models);
}
