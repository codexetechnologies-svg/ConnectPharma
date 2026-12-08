import { createServer } from 'node:http';
import { httpServerHandler } from 'cloudflare:node';
import process from 'node:process';

let apiHandlerPromise;

function getApiHandler(runtimeEnv) {
  if (!apiHandlerPromise) {
    apiHandlerPromise = (async () => {
      const connectionString = runtimeEnv.HYPERDRIVE?.connectionString;
      if (!connectionString) {
        throw new Error('The HYPERDRIVE binding is required.');
      }

      process.env.CLOUDFLARE_WORKERS = '1';
      process.env.DATABASE_URL = connectionString;
      const { default: app } = await import('../server/index.mjs');
      return httpServerHandler(createServer(app));
    })().catch((error) => {
      apiHandlerPromise = undefined;
      throw error;
    });
  }
  return apiHandlerPromise;
}

function requestWithTrustedClientIp(request) {
  const headers = new Headers(request.headers);
  const clientIp = request.headers.get('cf-connecting-ip');
  if (clientIp) headers.set('x-forwarded-for', clientIp);
  else headers.delete('x-forwarded-for');
  return new Request(request, { headers });
}

async function serveStatic(request, runtimeEnv) {
  const url = new URL(request.url);
  const portalRedirects = {
    '/admin': '/admin/dashboard.html',
    '/admin/': '/admin/dashboard.html',
    '/supplier': '/supplier/dashboard.html',
    '/supplier/': '/supplier/dashboard.html',
    '/medical-shop': '/medical-shop/dashboard.html',
    '/medical-shop/': '/medical-shop/dashboard.html'
  };
  if (request.method === 'GET' && portalRedirects[url.pathname]) {
    return Response.redirect(new URL(portalRedirects[url.pathname], request.url), 302);
  }

  const response = await runtimeEnv.ASSETS.fetch(request);
  if (
    response.status !== 404 ||
    !['GET', 'HEAD'].includes(request.method) ||
    url.pathname === '/' ||
    url.pathname.includes('.')
  ) {
    return response;
  }

  url.pathname = `${url.pathname.replace(/\/+$/, '')}.html`;
  return runtimeEnv.ASSETS.fetch(new Request(url, request));
}

export default {
  async fetch(request, runtimeEnv, context) {
    const url = new URL(request.url);
    if (url.pathname === '/api/local-preview-config' && request.method === 'GET') {
      return Response.json({ enabled: true }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (url.pathname === '/api/local-preview-page' && request.method === 'GET') {
      url.pathname = '/preview.html';
      return runtimeEnv.ASSETS.fetch(url);
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const apiHandler = await getApiHandler(runtimeEnv);
      return apiHandler.fetch(requestWithTrustedClientIp(request), runtimeEnv, context);
    }
    return serveStatic(request, runtimeEnv);
  }
};
