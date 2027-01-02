import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const json = (body: object, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
});

// A Google OAuth client ID is a public application identifier, not a client secret.
// The native shell needs it before a user has a Supabase session.
Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST' && req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  const webClientId = Deno.env.get('GOOGLE_OAUTH_CLIENT_ID')?.trim();
  if (!webClientId) return json({ error: 'Google sign-in is not configured' }, 503);
  return json({ webClientId });
});
