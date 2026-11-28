// Cloudflare Workers yayını (K-092): *.pages.dev bazı hatlarda (TT Güvenli İnternet) engelli, *.workers.dev açılıyor.
// Aynı derleme (dist) Workers statik varlıkları olarak sunulur; /api/* istekleri Pages Function'daki imzalı proxy'nin
// aynısıyla Render'a iletilir (wrangler.jsonc run_worker_first). Değişkenler Worker'da: API_PROXY_TARGET, API_PROXY_SIGNING_SECRET.
import {onRequest} from '../functions/api/[[path]].js';

export default {
 async fetch(request,env) {
  const {pathname}=new URL(request.url);
  if(pathname==='/api'||pathname.startsWith('/api/')) return onRequest({request,env});
  return env.ASSETS.fetch(request);
 },
};
