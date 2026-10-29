export function presentUser(user) {
 return {id:String(user.id),email:user.email,full_name:user.full_name,roles:user.roles,permissions:user.permissions};
}
