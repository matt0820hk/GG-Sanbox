import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import { handleGgzai } from './supabase/functions/_shared/ggzai.js';

/**
 * G-Bot during `npm run dev` (D-038): POST /api/ggzai on the development server, so the AI key stays on this computer.
 * Put AI_API_KEY, AI_BASE_URL and AI_MODEL in .env.local (never committed; see .env.example). Without AI_API_KEY (or
 * with AI_FAKE=1) a fake model answers, for testing the panel and the tools. The cloud version uses the Supabase Edge
 * Function supabase/functions/ggzai instead (docs/PLATFORM_SETUP.md).
 */
function ggzaiDevServer(env) {
  return {
    name: 'ggzai-dev',
    configureServer(server) {
      server.middlewares.use('/api/ggzai', async (req, res) => {
        const send = (status, body) => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return send(405, { error: 'bad_request' });
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 200000) return send(413, { error: 'bad_request' });
        }
        let body;
        try {
          body = JSON.parse(raw);
        } catch {
          return send(400, { error: 'bad_request' });
        }
        const out = await handleGgzai(body, {
          apiKey: env.AI_API_KEY,
          baseUrl: env.AI_BASE_URL,
          model: env.AI_MODEL,
          params: env.AI_PARAMS,
          fake: env.AI_FAKE === '1' || !env.AI_API_KEY,
        });
        send(out.status, out.body);
      });
    },
  };
}

// base './' = relative asset paths, so the same build works on GitHub Pages under /<repository-name>/ (D-032)
// and from any other folder or static host.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [ggzaiDevServer(loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'AI_'))], // .env.local next to this file
}));
