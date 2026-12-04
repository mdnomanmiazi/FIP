// Admin-only user management: list / create / delete field agents.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = Deno.env.get('SUPABASE_URL')!;
  const authHeader = req.headers.get('Authorization') ?? '';

  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
  const { data: u } = await caller.auth.getUser();
  if (!u?.user) return json({ error: 'Not signed in.' }, 401);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: me } = await admin.from('profiles').select('role').eq('id', u.user.id).maybeSingle();
  if (me?.role !== 'admin') return json({ error: 'Admins only.' }, 403);

  const body = await req.json().catch(() => ({}));

  if (body.action === 'list') {
    const { data, error } = await admin.from('profiles').select('*').order('created_at');
    if (error) return json({ error: error.message }, 500);
    return json({ users: data });
  }

  if (body.action === 'create') {
    const { email, password, full_name, role } = body;
    if (!email || !password || String(password).length < 8)
      return json({ error: 'Email and a password of at least 8 characters are required.' }, 400);
    const { error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { full_name: full_name || '' },
      app_metadata: { role: role === 'admin' ? 'admin' : 'agent' },
    });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  if (body.action === 'delete') {
    if (body.id === u.user.id) return json({ error: 'You cannot remove your own account.' }, 400);
    const { error } = await admin.auth.admin.deleteUser(body.id);
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  return json({ error: 'Unknown action.' }, 400);
});
