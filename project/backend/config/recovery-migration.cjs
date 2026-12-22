// No dotenv, no live DB fallback. The CLI connects only to an explicitly verified recovery candidate.
const {Client}=require('pg');
module.exports=async()=>{
 const raw=process.env.RECOVERY_MIGRATION_URL,cluster=process.env.RECOVERY_MIGRATION_CLUSTER,source=process.env.RECOVERY_MIGRATION_SOURCE_CLUSTER;
 if(!raw||!/^\d{10,20}$/.test(cluster||'')||!/^\d{10,20}$/.test(source||'')||source===cluster)throw Error('RECOVERY_MIGRATION_REFUSED');
 const u=new URL(raw);
 if(!['postgres:','postgresql:'].includes(u.protocol)||!['localhost','127.0.0.1'].includes(u.hostname)||!/^\/erp_check_[a-f0-9]{20}$/.test(u.pathname)||!u.username||[...u.searchParams.keys()].some(k=>k!=='sslmode')||u.searchParams.get('sslmode')!=='disable')throw Error('RECOVERY_MIGRATION_REFUSED');
 const maintenance=new URL(raw);maintenance.pathname='/postgres';
 const c=new Client({connectionString:maintenance.toString(),ssl:false,connectionTimeoutMillis:15000});
 try{await c.connect();const r=await c.query("SELECT system_identifier::text AS cluster, current_database() AS db FROM pg_catalog.pg_control_system()");if(r.rows[0]?.cluster!==cluster||r.rows[0]?.db!=='postgres')throw Error('RECOVERY_MIGRATION_REFUSED');const role=await c.query("SELECT rolcreatedb AND NOT (rolsuper OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) AS safe FROM pg_roles WHERE rolname=current_user");if(role.rows[0]?.safe!==true)throw Error('RECOVERY_MIGRATION_REFUSED');const target=await c.query('SELECT datdba=(SELECT oid FROM pg_roles WHERE rolname=current_user) AND datallowconn AND NOT datistemplate AS safe FROM pg_database WHERE datname=$1',[u.pathname.slice(1)]);if(target.rows[0]?.safe!==true)throw Error('RECOVERY_MIGRATION_REFUSED');}finally{await c.end();}
 return {recovery:{host:u.hostname,port:Number(u.port||5432),database:u.pathname.slice(1),username:decodeURIComponent(u.username),password:decodeURIComponent(u.password),dialect:'postgres',logging:false,migrationStorage:'sequelize',migrationStorageTableSchema:'public',migrationStorageTableName:'SequelizeMeta'}};
};
