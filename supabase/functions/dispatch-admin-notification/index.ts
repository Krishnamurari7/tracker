import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type Body = {
  broadcast_id?: string;
  process_due?: boolean;
  force?: boolean;
};

async function verifyStaff(
  supabaseUrl: string,
  anonKey: string,
  serviceKey: string,
  authHeader: string | null,
): Promise<{ ok: true; userId: string } | { ok: false; status: number; message: string }> {
  if (!authHeader?.startsWith('Bearer ')) {
    return { ok: false, status: 401, message: 'Missing bearer token' };
  }
  const jwt = authHeader.slice(7);
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser(jwt);
  if (userErr || !userData?.user?.id) {
    return { ok: false, status: 401, message: 'Invalid session' };
  }
  const admin = createClient(supabaseUrl, serviceKey);
  const { data: prof, error: profErr } = await admin
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (profErr || !prof) {
    return { ok: false, status: 403, message: 'Profile not found' };
  }
  const role = prof.role as string | null;
  if (role !== 'admin' && role !== 'super_admin') {
    return { ok: false, status: 403, message: 'Admin only' };
  }
  return { ok: true, userId: userData.user.id };
}

function profilesForSegment(admin: ReturnType<typeof createClient>, segment: string) {
  let q = admin.from('profiles').select('fcm_token').not('fcm_token', 'is', null).eq('is_banned', false);
  if (segment === 'premium') {
    return q.in('plan', ['premium', 'pro']);
  }
  if (segment === 'pro_only') {
    return q.eq('plan', 'pro');
  }
  if (segment === 'free') {
    return q.or('plan.eq.free,plan.is.null');
  }
  return q;
}

async function sendFcmBatch(
  tokens: string[],
  title: string,
  body: string,
  serverKey: string,
): Promise<{ success: number; failure: number }> {
  let success = 0;
  let failure = 0;
  const chunkSize = 400;
  for (let i = 0; i < tokens.length; i += chunkSize) {
    const chunk = tokens.slice(i, i + chunkSize);
    const res = await fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        Authorization: `key=${serverKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        registration_ids: chunk,
        notification: { title, body },
        priority: 'high',
      }),
    });
    const json = (await res.json()) as { success?: number; failure?: number };
    success += json.success ?? 0;
    failure += json.failure ?? chunk.length;
  }
  return { success, failure };
}

async function processBroadcast(
  admin: ReturnType<typeof createClient>,
  row: {
    id: string;
    title: string;
    body: string;
    target_segment: string;
    scheduled_for: string | null;
    status: string;
  },
  force: boolean,
  fcmKey: string | undefined,
): Promise<{ recipientCount: number; errorMessage: string | null }> {
  const now = new Date();
  if (row.scheduled_for && !force) {
    const due = new Date(row.scheduled_for);
    if (due.getTime() > now.getTime()) {
      throw new Error('Scheduled for later — use force to send now');
    }
  }

  await admin.from('admin_notification_broadcasts').update({ status: 'sending' }).eq('id', row.id);

  const { data: rows, error: tokErr } = await profilesForSegment(admin, row.target_segment);
  if (tokErr) {
    await admin
      .from('admin_notification_broadcasts')
      .update({ status: 'failed', error_message: tokErr.message })
      .eq('id', row.id);
    throw tokErr;
  }

  const tokens = (rows ?? [])
    .map((r: { fcm_token: string | null }) => r.fcm_token)
    .filter((t: string | null): t is string => Boolean(t));

  const unique = [...new Set(tokens)];

  if (!fcmKey) {
    await admin
      .from('admin_notification_broadcasts')
      .update({
        status: 'sent',
        sent_at: new Date().toISOString(),
        recipient_count: 0,
        error_message: 'FCM_SERVER_KEY not set on Edge Function — no pushes sent',
      })
      .eq('id', row.id);
    return { recipientCount: 0, errorMessage: 'FCM_SERVER_KEY not set on Edge Function — no pushes sent' };
  }

  if (unique.length === 0) {
    await admin
      .from('admin_notification_broadcasts')
      .update({
        status: 'sent',
        sent_at: new Date().toISOString(),
        recipient_count: 0,
        error_message: null,
      })
      .eq('id', row.id);
    return { recipientCount: 0, errorMessage: null };
  }

  const { success } = await sendFcmBatch(unique, row.title, row.body, fcmKey);

  await admin
    .from('admin_notification_broadcasts')
    .update({
      status: 'sent',
      sent_at: new Date().toISOString(),
      recipient_count: success,
      error_message: success < unique.length ? 'Some FCM tokens may be invalid' : null,
    })
    .eq('id', row.id);

  return { recipientCount: success, errorMessage: success < unique.length ? 'Partial delivery' : null };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !anonKey || !serviceKey) {
      return new Response(JSON.stringify({ error: 'Missing Supabase env' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const staff = await verifyStaff(supabaseUrl, anonKey, serviceKey, req.headers.get('Authorization'));
    if (!staff.ok) {
      return new Response(JSON.stringify({ error: staff.message }), {
        status: staff.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json().catch(() => ({}))) as Body;
    const admin = createClient(supabaseUrl, serviceKey);
    const fcmKey = Deno.env.get('FCM_SERVER_KEY') ?? undefined;

    if (body.process_due) {
      const nowIso = new Date().toISOString();
      const { data: dueRows, error: listErr } = await admin
        .from('admin_notification_broadcasts')
        .select('id,title,body,target_segment,scheduled_for,status')
        .eq('status', 'scheduled')
        .lte('scheduled_for', nowIso);

      if (listErr) {
        return new Response(JSON.stringify({ error: listErr.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const results: { id: string; ok: boolean; error?: string }[] = [];
      for (const row of dueRows ?? []) {
        try {
          await processBroadcast(admin, row, true, fcmKey);
          results.push({ id: row.id, ok: true });
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'error';
          results.push({ id: row.id, ok: false, error: msg });
        }
      }
      return new Response(JSON.stringify({ ok: true, processed: results }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!body.broadcast_id) {
      return new Response(JSON.stringify({ error: 'broadcast_id or process_due required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: row, error: oneErr } = await admin
      .from('admin_notification_broadcasts')
      .select('id,title,body,target_segment,scheduled_for,status')
      .eq('id', body.broadcast_id)
      .maybeSingle();

    if (oneErr || !row) {
      return new Response(JSON.stringify({ error: oneErr?.message ?? 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['pending', 'scheduled', 'failed', 'draft'].includes(row.status)) {
      return new Response(JSON.stringify({ error: 'Broadcast already processed' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    try {
      const r = await processBroadcast(admin, row, Boolean(body.force), fcmKey);
      return new Response(JSON.stringify({ ok: true, ...r }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'send failed';
      await admin
        .from('admin_notification_broadcasts')
        .update({ status: 'failed', error_message: msg })
        .eq('id', row.id);
      return new Response(JSON.stringify({ error: msg }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : 'unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
