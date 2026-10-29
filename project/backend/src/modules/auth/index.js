import { createAuthRouter } from './routes.js';
import { createAuthRepository } from './repository.js';
import { createAuthService } from './service.js';
export { AuthError } from './errors.js';
export { requirePermission } from './policies.js';
export function buildAuthRouter({db,models,secret,origins,production=false,crossSite=false}) {
 return createAuthRouter(createAuthService(createAuthRepository(db,models),secret),{origins,production,crossSite});
}
export { bootstrapAdmin } from './bootstrap.js';
