import { buildAuthRouter, AuthError } from './modules/auth/index.js';
import express from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { env } from './config/environment.js';
import { sequelize, models, checkDatabase, checkReadiness } from './config/database-sequelize.js';
export function createApp({ databaseCheck = checkDatabase, readinessCheck = checkReadiness, authRouter } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy',env.trustProxy);
  app.use((_req,res,next)=>{res.set('X-Content-Type-Options','nosniff');next();});
  app.use((req, res, next) => { req.requestId = randomUUID(); res.set('X-Request-ID', req.requestId); next(); });
  app.use(cors({ origin: env.clientOrigins, credentials:true, allowedHeaders:['Content-Type','X-ERP-Request'] }));
  app.use(express.json({ limit: '1mb' }));
  const live = (_req, res) => { res.set('Cache-Control', 'no-store'); res.json({ status: 'ok', service: 'erp-mes-backend' }); };
  app.get('/api/health', live);
  app.get('/api/v1/health/live', live);
  app.get('/api/health/db', async (_req, res, next) => {
    try { const db = await databaseCheck(); res.set('Cache-Control', 'no-store'); res.status(db.connected ? 200 : 503).json({ database: db }); }
    catch (error) { next(error); }
  });
  app.get('/api/v1/health/ready', async (_req, res, next) => {
    try {
      const db = await readinessCheck(); const ready = db.connected && db.migrationsReady;
      res.set('Cache-Control', 'no-store');
      res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'not_ready', service: 'erp-mes-backend', database: db });
    } catch (error) { next(error); }
  });
  const auth = authRouter || (sequelize && env.authSecret ? buildAuthRouter({
    db:sequelize,models,secret:env.authSecret,origins:env.clientOrigins,
    production:env.nodeEnv==='production',crossSite:env.sessionSameSite==='none',
  }) : null);
  if(auth) app.use('/api/v1/auth',auth);
  else app.use('/api/v1/auth',(_req,res)=>res.status(503).json({error:'AUTH_NOT_CONFIGURED'}));
  // ERP route'ları henüz uygulanmadı. Kullanıcı/rol tablolarını public CRUD olarak açmıyoruz.
  app.use('/api', (_req, res) => res.status(501).json({ error: 'NOT_IMPLEMENTED', message: 'ERP modül endpointleri henüz uygulanmadı.' }));
  app.use((_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));
  app.use((err, req, res, _next) => {
    if (res.headersSent) return _next(err);
    if(err instanceof AuthError) {
      if(err.status===429) res.set('Retry-After','900');
      return res.status(err.status).json({error:err.code,requestId:req.requestId});
    }
    const badJson = err.type === 'entity.parse.failed'; const tooLarge = err.type === 'entity.too.large';
    const status = badJson ? 400 : tooLarge ? 413 : 500;
    const code = badJson ? 'INVALID_JSON' : tooLarge ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL_SERVER_ERROR';
    // Error nesnesi SQL, URL veya parola taşıyabilir. Ham hata/istek gövdesi loglanmaz.
    console.error(JSON.stringify({ level: 'error', code, requestId: req.requestId }));
    res.status(status).json({ error: code, requestId: req.requestId });
  });
  return app;
}
export const app = createApp();
