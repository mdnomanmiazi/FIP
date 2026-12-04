// One-time first-admin setup. Works only while NO auth user exists.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
  if (error) return json({ error: error.message }, 500);
  const needed = data.users.length === 0;

  const body = await req.json().catch(() => ({}));
  if (body.action !== 'create') return json({ needed });

  if (!needed) return json({ error: 'Setup is already complete.' }, 403);
  const { email, password, full_name } = body;
  if (!email || !password || String(password).length < 8)
    return json({ error: 'Email and a password of at least 8 characters are required.' }, 400);

  const { error: cErr } = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: full_name || 'Admin' },
    app_metadata: { role: 'admin' },
  });
  if (cErr) return json({ error: cErr.message }, 400);
  return json({ ok: true });
});
