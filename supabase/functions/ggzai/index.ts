// G-Bot in the cloud (D-038): the Supabase Edge Function the panel calls in cloud mode (src/platform/store.js
// aiEndpoint). The AI key is a Supabase secret (AI_API_KEY) and never reaches the browser. Each request:
//   1. must carry the token of a signed-in student or teacher;
//   2. counts against that person's daily limit (public.ai_take in supabase/schema.sql; AI_DAILY_LIMIT, default 300);
//   3. 「幫我改」 is refused while the teacher has switched it off (app_settings 'ai_build');
//   4. goes to the model with the same prompts and tools as `npm run dev` (../_shared/ggzai.js).
// The research log is not written here: the browser uploads each turn to the table ai_log.
// Deploy and secrets: docs/PLATFORM_SETUP.md.

import { handleGgzai } from '../_shared/ggzai.js';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json; charset=utf-8' } });

/** Count one request for this person (and check they are signed in). Returns the teacher's 「幫我改」 switch. */
async function take(authorization: string, apikey: string): Promise<{ build: boolean } | { status: number; error: string }> {
  const limit = Number(Deno.env.get('AI_DAILY_LIMIT')) || 300;
  let res: Response;
  try {
    res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/ai_take`, {
      method: 'POST',
      headers: { apikey, authorization, 'content-type': 'application/json' },
      body: JSON.stringify({ p_limit: limit }),
    });
  } catch {
    return { status: 500, error: 'setup' };
  }
  const data = await res.json().catch(() => null);
  if (res.ok) return { build: !(data && data.build === false) };
  const message = String((data && data.message) || '');
  if (message.includes('ai_quota')) return { status: 429, error: 'quota' };
  if (message.includes('not_signed_in') || res.status === 401) return { status: 401, error: 'not_signed_in' };
  return { status: 500, error: 'setup' }; // e.g. supabase/schema.sql not run yet
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'bad_request' });

  const authorization = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+/.test(authorization)) return reply(401, { error: 'not_signed_in' });
  const apikey = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '';

  const raw = await req.text();
  if (raw.length > 200000) return reply(413, { error: 'bad_request' });
  let body: { mode?: string } | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: 'bad_request' });
  }

  const allowed = await take(authorization, apikey);
  if ('error' in allowed) return reply(allowed.status, { error: allowed.error });
  if (body && body.mode === 'build' && !allowed.build) return reply(403, { error: 'build_off' });

  const out = await handleGgzai(body, {
    apiKey: Deno.env.get('AI_API_KEY'),
    baseUrl: Deno.env.get('AI_BASE_URL'),
    model: Deno.env.get('AI_MODEL'),
    params: Deno.env.get('AI_PARAMS'),
    fake: Deno.env.get('AI_FAKE') === '1',
  });
  return reply(out.status, out.body);
});
