// Yalnız uygulanmış modeller ilişkilendirilir. Taslakların glob ile yüklenmesi yok.
export function registerAssociations({ User, Role, Permission, UserRole, RolePermission, Session, LoginAttempt }) {
  if (User.associations.roles) return;
  Session.belongsTo(User,{as:'user',foreignKey:'user_id',onDelete:'RESTRICT'});
  User.hasMany(Session,{as:'sessions',foreignKey:'user_id',onDelete:'RESTRICT'});
  LoginAttempt.belongsTo(User,{as:'creator',foreignKey:{name:'created_by',allowNull:true},onDelete:'RESTRICT'});
  User.belongsToMany(Role, { as: 'roles', through: UserRole, foreignKey: 'user_id', otherKey: 'role_id', onDelete: 'RESTRICT' });
  Role.belongsToMany(User, { as: 'users', through: UserRole, foreignKey: 'role_id', otherKey: 'user_id', onDelete: 'RESTRICT' });
  Role.belongsToMany(Permission, { as: 'permissions', through: RolePermission, foreignKey: 'role_id', otherKey: 'permission_id', onDelete: 'RESTRICT' });
  Permission.belongsToMany(Role, { as: 'roles', through: RolePermission, foreignKey: 'permission_id', otherKey: 'role_id', onDelete: 'RESTRICT' });
  UserRole.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'RESTRICT' });
  UserRole.belongsTo(Role, { as: 'role', foreignKey: 'role_id', onDelete: 'RESTRICT' });
  RolePermission.belongsTo(Role, { as: 'role', foreignKey: 'role_id', onDelete: 'RESTRICT' });
  RolePermission.belongsTo(Permission, { as: 'permission', foreignKey: 'permission_id', onDelete: 'RESTRICT' });
  for (const model of [User, Role, Permission, UserRole, RolePermission, Session]) {
    model.belongsTo(User, { as: 'creator', foreignKey: { name: 'created_by', allowNull: true }, onDelete: 'RESTRICT' });
    model.belongsTo(User, { as: 'updater', foreignKey: { name: 'updated_by', allowNull: true }, onDelete: 'RESTRICT' });
  }
}
