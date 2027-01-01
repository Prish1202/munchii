import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const json = (body: object, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

const BodySchema = z.object({
  action: z.literal("set_grocery_funding"),
  merchantPercent: z.number().finite().gt(0).lt(100),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Please sign in again" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Please sign in again" }, 401);
    const { data: role } = await admin.from("user_roles").select("role").eq("user_id", authData.user.id).eq("role", "admin").maybeSingle();
    if (!role) return json({ error: "Only Munchii admins can change Coin settings" }, 403);

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Enter a merchant funding share greater than 0 and less than 100" }, 400);
    const { error } = await admin.rpc("set_grocery_coin_funding", { _merchant_percent: parsed.data.merchantPercent });
    if (error) return json({ error: error.message }, 400);
    return json({ success: true, merchantPercent: parsed.data.merchantPercent });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not save Coin settings" }, 500);
  }
});
