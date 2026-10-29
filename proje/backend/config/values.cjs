// Ortak doğrulama: hem ESM uygulaması hem CommonJS migration CLI kullanır.
function readEnvironment(source = process.env) {
  const nodeEnv = source.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) throw new Error('NODE_ENV geçersiz.');
  const port = Number(source.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT geçersiz.');
  if (source.DB_SSL && !['true', 'false'].includes(source.DB_SSL)) throw new Error('DB_SSL true veya false olmalı.');
  const databaseUrl = source.DATABASE_URL?.trim() || '';
  validateDatabaseUrl(databaseUrl);
  if (nodeEnv === 'production' && !databaseUrl) throw new Error('Production için DATABASE_URL gerekli.');
  const clientUrl = source.CLIENT_URL || (nodeEnv === 'production' ? '' : 'http://localhost:5173');
  const clientOrigins = clientUrl.split(',').map(value => value.trim()).filter(Boolean);
  if (!clientOrigins.length) throw new Error('CLIENT_URL gerekli.');
  for (const origin of clientOrigins) {
    let url;
    try { url = new URL(origin); } catch { throw new Error('CLIENT_URL geçerli origin içermeli.'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.origin !== origin) {
      throw new Error('CLIENT_URL yalnız origin içermeli; path veya son / kullanmayın.');
    }
  }
  const authSecret=source.AUTH_SECRET || '';
  if(authSecret && authSecret.length<32) throw new Error('AUTH_SECRET en az 32 karakter olmalı.');
  if(nodeEnv==='production' && authSecret.length<32) throw new Error('Production için AUTH_SECRET gerekli.');
  const sessionSameSite=source.SESSION_SAME_SITE||'lax';
  if(!['lax','none'].includes(sessionSameSite)) throw new Error('SESSION_SAME_SITE lax veya none olmalı.');
  if(sessionSameSite==='none' && nodeEnv!=='production') throw new Error('SameSite none yalnız HTTPS production ortamında kullanılabilir.');
  if(nodeEnv==='production' && clientOrigins.some(x=>!x.startsWith('https://'))) throw new Error('Production CLIENT_URL HTTPS olmalı.');
  const trustProxy=source.TRUST_PROXY_HOPS?Number(source.TRUST_PROXY_HOPS):0;
  if(!Number.isInteger(trustProxy)||trustProxy<0||trustProxy>5) throw new Error('TRUST_PROXY_HOPS geçersiz.');
  return Object.freeze({ authSecret,sessionSameSite,trustProxy,port, nodeEnv, clientUrl, clientOrigins: Object.freeze(clientOrigins), databaseUrl,
    ssl: source.DB_SSL === 'true' });
}
function validateDatabaseUrl(value) {
  if (!value) return;
  let url;
  try { url = new URL(value); } catch { throw new Error('Veritabanı bağlantı adresi geçersiz.'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2) {
    throw new Error('Geçerli PostgreSQL bağlantı adresi ve veritabanı adı gerekli.');
  }
}
function connectionOptions(ssl) {
  return { dialect: 'postgres', logging: false,
    pool: { max: 5, min: 0, acquire: 15000, idle: 10000 },
    dialectOptions: { connectionTimeoutMillis: 5000, statement_timeout: 10000,
      ...(ssl ? { ssl: { require: true, rejectUnauthorized: true } } : {}) },
  };
}
module.exports = { readEnvironment, validateDatabaseUrl, connectionOptions };
