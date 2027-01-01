import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const BodySchema = z.object({
  username: z.string().trim().min(1).max(50),
  coins: z.number().int().positive(),
  transferId: z.string().uuid().optional(),
});

const json = (body: object, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Not authenticated" }, 401);
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const anonClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const { data: claimsData, error: claimsErr } = await anonClient.auth.getClaims(token);
    const senderId = claimsData?.claims?.sub;
    if (claimsErr || !senderId) return json({ error: "Invalid token" }, 401);

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Enter a recipient and a whole number of Coins" }, 400);
    const { username, coins } = parsed.data;
    const cleanUsername = username.replace(/^@+/, "").toLowerCase();
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: recipient, error: recipErr } = await adminClient.from("profiles").select("id").ilike("username", cleanUsername).maybeSingle();
    if (recipErr || !recipient) return json({ error: "User not found" }, 404);
    if (recipient.id === senderId) return json({ error: "Cannot transfer to yourself" }, 400);

    const transferId = parsed.data.transferId || crypto.randomUUID();
    const { error: transferErr } = await adminClient.rpc("transfer_coins", {
      _sender_id: senderId,
      _recipient_id: recipient.id,
      _coins: coins,
      _transfer_id: transferId,
    });
    if (transferErr) {
      console.error("Transfer RPC error:", transferErr);
      const message = transferErr.message || "Transfer failed";
      if (/Insufficient/i.test(message)) return json({ error: "Insufficient balance" }, 400);
      if (/not configured|3 days|phone|completed|Daily|Monthly|Hourly|limits|origin records|Choose another/i.test(message)) return json({ error: message }, 400);
      return json({ error: "Transfer failed. Please try again." }, 500);
    }
    return json({ success: true, message: `Sent ${coins} Coins to @${cleanUsername}` });
  } catch (err) {
    console.error("Transfer error:", err);
    return json({ error: "Transfer failed. Please try again." }, 500);
  }
});
