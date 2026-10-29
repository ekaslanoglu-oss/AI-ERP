import { QueryTypes } from 'sequelize';
export function createAuthRepository(db, models) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 return {
  transaction:work=>db.transaction(work),
  async reserveAttempt(subject,ip) {
   return db.transaction(async transaction=>{
    // Aynı hesap/IP için farklı API instance'ları da aynı DB kilidini alır.
    for(const key of [subject,ip].sort())
     await query('SELECT pg_advisory_xact_lock(hashtextextended(:key,0))',{key},transaction);
    const [row]=await query(`SELECT
     count(*) FILTER(WHERE subject_hash=:subject)::int AS account_count,
     count(*) FILTER(WHERE ip_hash=:ip)::int AS ip_count
     FROM system.login_attempts
     WHERE outcome='attempt' AND occurred_at>now()-interval '15 minutes'
      AND (subject_hash=:subject OR ip_hash=:ip)`,{subject,ip},transaction);
    if(row.account_count>=10 || row.ip_count>=50) return false;
    await query(`INSERT INTO system.login_attempts(subject_hash,ip_hash,outcome) VALUES(:subject,:ip,'attempt') RETURNING id`,{subject,ip},transaction);
    return true;
   });
  },
  async recordOutcome(subject,ip,outcome,transaction) {
   await query('INSERT INTO system.login_attempts(subject_hash,ip_hash,outcome) VALUES(:subject,:ip,:outcome) RETURNING id',{subject,ip,outcome},transaction);
  },
  findUser:(email,transaction)=>models.User.scope('withCredentials').findOne({where:{email},transaction,lock:transaction.LOCK.UPDATE}),
  async createSession(user,hash,transaction) {
   return models.Session.create({user_id:user.id,token_hash:hash,permission_version:user.permission_version,
    expires_at:new Date(Date.now()+8*60*60*1000),last_seen_at:new Date()}, {transaction});
  },
  async current(hash,transaction) {
   // UPDATE koşulu iptal/süre/izin sürümü ve pasif kullanıcıyı tek SQL'de denetler.
   const rows=await query(`UPDATE system.sessions s SET last_seen_at=now(),updated_at=now()
    FROM system.users u WHERE s.token_hash=:hash AND u.id=s.user_id
    AND s.revoked_at IS NULL AND s.expires_at>now()
    AND s.last_seen_at>now()-interval '30 minutes'
    AND s.permission_version=u.permission_version AND u.active=true
    AND (u.locked_until IS NULL OR u.locked_until<=now())
    RETURNING s.id::text AS session_id,u.id::text AS id,u.email,u.full_name,u.permission_version`,{hash},transaction);
   return rows[0]??null;
  },
  async access(userId,transaction) {
   const roles=await query(`SELECT r.code FROM system.roles r JOIN system.user_roles ur ON ur.role_id=r.id
    WHERE ur.user_id=:userId AND r.active=true ORDER BY r.code`,{userId},transaction);
   const permissions=await query(`SELECT DISTINCT p.code FROM system.permissions p
    JOIN system.role_permissions rp ON rp.permission_id=p.id JOIN system.roles r ON r.id=rp.role_id
    JOIN system.user_roles ur ON ur.role_id=r.id WHERE ur.user_id=:userId AND r.active=true ORDER BY p.code`,{userId},transaction);
   return {roles:roles.map(x=>x.code),permissions:permissions.map(x=>x.code)};
  },
  async revoke(hash,transaction) {
   await query('UPDATE system.sessions SET revoked_at=coalesce(revoked_at,now()),updated_at=now() WHERE token_hash=:hash RETURNING id',{hash},transaction);
  },
  async permissionCatalog(transaction) {
   return query('SELECT code,description FROM system.permissions ORDER BY code',{},transaction);
  },
 };
}
