// Royal Ocean portal — manage-users Edge Function
//
// Creates and manages logins. Runs on Supabase's servers with the service-role
// key, which must never be in the web page. Every request is checked against
// the caller's own role from the profiles table.
//
//   staff + admin : create_client_user, reset_password, set_access
//   admin only    : suspend, reactivate, delete_user, create_staff, reset_staff, remove_staff
// Everyone must have passed two-step sign-in.
//
// Deploy:  supabase functions deploy manage-users
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const ACCESS = ['full', 'tracking', 'finance'];
const tempPassword = () => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const r = crypto.getRandomValues(new Uint32Array(3));
  return `RO-${a[r[0] % a.length]}${a[r[1] % a.length]}-${1000 + (r[2] % 9000)}`;
};
const cleanEmail = (e: unknown) => String(e ?? '').trim().toLowerCase();
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // Who is calling?
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user) return json({ error: 'Please sign in again.' }, 401);
  const { data: me } = await admin.from('profiles').select('id,name,role,status').eq('id', who.user.id).single();
  if (!me || !['admin', 'staff'].includes(me.role) || me.status === 'Suspended') return json({ error: 'Staff only.' }, 403);
  // getUser() above has verified this token, so its contents can be trusted.
  const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  if (claims.aal !== 'aal2') return json({ error: 'Please sign in again with your 6-digit code.' }, 403);
  const isAdmin = me.role === 'admin';

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const action = String(body.action ?? '');

  // Target must be a client login (staff can't be changed through client actions).
  const clientTarget = async (id: unknown) => {
    const { data } = await admin.from('profiles').select('id,role,status,email,name').eq('id', String(id ?? '')).single();
    return data && data.role === 'client' ? data : null;
  };
  // Another member of staff. Never yourself, so there is always an admin left.
  const staffTarget = async (id: unknown) => {
    const { data } = await admin.from('profiles').select('id,role,name').eq('id', String(id ?? '')).single();
    return data && ['admin', 'staff'].includes(data.role) && data.id !== me.id ? data : null;
  };
  const log = (t: string, d: string, c = 'blue') => admin.from('activity').insert({ t, d, c, actor: me.id });

  try {
    switch (action) {
      case 'create_client_user': {
        const email = cleanEmail(body.email), name = String(body.name ?? '').trim().slice(0, 120);
        const clientId = String(body.clientId ?? ''), access = String(body.access ?? 'full');
        if (!validEmail(email) || !name) return json({ error: 'Enter a name and a valid email.' }, 400);
        if (!ACCESS.includes(access)) return json({ error: 'Unknown access level.' }, 400);
        const { data: co } = await admin.from('clients').select('id,company').eq('id', clientId).single();
        if (!co) return json({ error: 'Unknown client company.' }, 400);
        const password = tempPassword();
        const { data, error } = await admin.auth.admin.createUser({
          email, password, email_confirm: true,
          user_metadata: { name }, app_metadata: { role: 'client', client_id: clientId },
        });
        if (error) return json({ error: /already/i.test(error.message) ? 'A login with that email already exists.' : error.message }, 400);
        await admin.from('profiles').update({ name, access, status: 'Invited', must_change: true, role: 'client', client_id: clientId }).eq('id', data.user.id);
        await log(`Login created for ${co.company}`, `${name} · by ${me.name}`, 'orange');
        return json({ ok: true, userId: data.user.id, tempPassword: password });
      }
      case 'reset_password': {
        const u = await clientTarget(body.userId); if (!u) return json({ error: 'Login not found.' }, 404);
        const password = tempPassword();
        const { error } = await admin.auth.admin.updateUserById(u.id, { password });
        if (error) return json({ error: error.message }, 400);
        await admin.from('profiles').update({ must_change: true, status: u.status === 'Suspended' ? 'Suspended' : 'Invited' }).eq('id', u.id);
        return json({ ok: true, tempPassword: password });
      }
      case 'set_access': {
        const u = await clientTarget(body.userId); if (!u) return json({ error: 'Login not found.' }, 404);
        const access = String(body.access ?? '');
        if (!ACCESS.includes(access)) return json({ error: 'Unknown access level.' }, 400);
        await admin.from('profiles').update({ access }).eq('id', u.id);
        return json({ ok: true });
      }
      case 'suspend':
      case 'reactivate': {
        if (!isAdmin) return json({ error: 'Only an admin can do this.' }, 403);
        const u = await clientTarget(body.userId); if (!u) return json({ error: 'Login not found.' }, 404);
        const suspend = action === 'suspend';
        const { error } = await admin.auth.admin.updateUserById(u.id, { ban_duration: suspend ? '876000h' : 'none' });
        if (error) return json({ error: error.message }, 400);
        const { data: p } = await admin.from('profiles').select('last_login').eq('id', u.id).single();
        await admin.from('profiles').update({ status: suspend ? 'Suspended' : (p?.last_login ? 'Active' : 'Invited') }).eq('id', u.id);
        await log(`${u.name} ${suspend ? 'suspended' : 're-activated'}`, `by ${me.name}`, suspend ? 'red' : 'green');
        return json({ ok: true });
      }
      case 'delete_user': {
        if (!isAdmin) return json({ error: 'Only an admin can do this.' }, 403);
        const u = await clientTarget(body.userId); if (!u) return json({ error: 'Login not found.' }, 404);
        const { error } = await admin.auth.admin.deleteUser(u.id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
      case 'create_staff': {
        if (!isAdmin) return json({ error: 'Only an admin can add staff.' }, 403);
        const email = cleanEmail(body.email), name = String(body.name ?? '').trim().slice(0, 120);
        const role = body.role === 'admin' ? 'admin' : 'staff', title = String(body.title ?? '').slice(0, 80);
        if (!validEmail(email) || !name) return json({ error: 'Enter a name and a valid email.' }, 400);
        const password = tempPassword();
        const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name }, app_metadata: { role } });
        if (error) return json({ error: /already/i.test(error.message) ? 'That email already has a login.' : error.message }, 400);
        await admin.from('profiles').update({ name, role, title, status: 'Invited', must_change: true }).eq('id', data.user.id);
        return json({ ok: true, userId: data.user.id, tempPassword: password });
      }
      // New temporary password, and two-step sign-in is set up again (e.g. they lost their phone).
      case 'reset_staff': {
        if (!isAdmin) return json({ error: 'Only an admin can do this.' }, 403);
        const u = await staffTarget(body.userId); if (!u) return json({ error: 'Team member not found.' }, 404);
        const password = tempPassword();
        const { error } = await admin.auth.admin.updateUserById(u.id, { password });
        if (error) return json({ error: error.message }, 400);
        const { data: f, error: fErr } = await admin.auth.admin.mfa.listFactors({ userId: u.id });
        if (fErr) return json({ error: fErr.message }, 400);
        for (const x of f.factors) {
          const { error: dErr } = await admin.auth.admin.mfa.deleteFactor({ id: x.id, userId: u.id });
          if (dErr) return json({ error: dErr.message }, 400);
        }
        await admin.from('profiles').update({ must_change: true, status: 'Invited' }).eq('id', u.id);
        await log(`Login reset for ${u.name}`, `by ${me.name}`, 'orange');
        return json({ ok: true, tempPassword: password });
      }
      // Hands their jobs and clients to someone else, then deletes the login. Access stops at once.
      case 'remove_staff': {
        if (!isAdmin) return json({ error: 'Only an admin can do this.' }, 403);
        const u = await staffTarget(body.userId); if (!u) return json({ error: 'Team member not found.' }, 404);
        const { data: to } = await admin.from('profiles').select('id,role').eq('id', String(body.to ?? '')).single();
        if (!to || to.id === u.id || !['admin', 'staff'].includes(to.role)) return json({ error: 'Choose who takes over their jobs.' }, 400);
        for (const [table, col] of [['shipments', 'owner'], ['clients', 'manager']]) {
          const { error } = await admin.from(table).update({ [col]: to.id }).eq(col, u.id);
          if (error) return json({ error: error.message }, 400);
        }
        const { error } = await admin.auth.admin.deleteUser(u.id);
        if (error) return json({ error: error.message }, 400);
        await log(`${u.name} removed from the team`, `by ${me.name}`, 'red');
        return json({ ok: true });
      }
      default:
        return json({ error: 'Unknown action.' }, 400);
    }
  } catch (e) {
    return json({ error: (e as Error).message || 'Server error' }, 500);
  }
});
