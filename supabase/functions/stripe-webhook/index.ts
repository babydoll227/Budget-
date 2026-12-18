// Keel Pro — Stripe webhook (Supabase Edge Function, deployed with verify_jwt = false).
//
// Stripe → POST /functions/v1/stripe-webhook
//   1. Verifies the Stripe-Signature header (HMAC-SHA256 with STRIPE_WEBHOOK_SECRET, 5-minute tolerance)
//      using WebCrypto. Anything unsigned or mis-signed gets 400 and is never processed.
//   2. Mirrors subscription status into public.subscriptions with the service role.
//      - checkout.session.completed (only from Keel's two Payment Links): links the subscription to the
//        Supabase user from client_reference_id.
//      - customer.subscription.created/updated/deleted (only for Keel Pro prices): status, plan, period end.
// The Stripe secret key is never needed here. No payment details are stored.
//
// Secrets (Supabase → Edge Functions → Secrets): STRIPE_WEBHOOK_SECRET. SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are provided automatically.

const KEEL_PRICES: Record<string, string> = {
  "price_1UntgLFpCxp9RwQ40e8tjHxI": "monthly",
  "price_1UntgLFpCxp9RwQ49FhGuYs4": "yearly",
};
const KEEL_PAYMENT_LINKS = new Set(["plink_1UntgLFpCxp9RwQ4Cby9fHGV", "plink_1UntgLFpCxp9RwQ4XDkuFdNX"]);
const TOLERANCE_S = 300;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function verify(payload: string, header: string | null, secret: string): Promise<boolean> {
  if (!header || !secret) return false;
  let t = "";
  const v1: string[] = [];
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === "t") t = v; else if (k === "v1") v1.push(v);
  }
  const ts = Number(t);
  if (!t || !Number.isFinite(ts) || !v1.length) return false;
  if (Math.abs(Date.now() / 1000 - ts) > TOLERANCE_S) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`)));
  return v1.some((sig) => safeEqual(sig, expected));
}

const SB_URL = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
async function rest(method: string, path: string, body?: unknown, prefer?: string) {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`db ${method} ${path.split("?")[0]} → ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
async function getRow(subId: string) {
  const rows = await rest("GET", `subscriptions?stripe_subscription_id=eq.${encodeURIComponent(subId)}&select=*`);
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}
async function upsert(row: Record<string, unknown>) {
  row.updated_at = new Date().toISOString();
  await rest("POST", "subscriptions?on_conflict=stripe_subscription_id", [row], "resolution=merge-duplicates,return=minimal");
}
const idOf = (v: unknown): string | null =>
  typeof v === "string" ? v : v && typeof v === "object" && "id" in (v as Record<string, unknown>) ? String((v as Record<string, unknown>).id) : null;

// deno-lint-ignore no-explicit-any
async function onCheckout(s: any) {
  if (s.mode !== "subscription" || !KEEL_PAYMENT_LINKS.has(String(s.payment_link || ""))) return "ignored";
  const subId = idOf(s.subscription);
  const userId = String(s.client_reference_id || "");
  if (!subId) return "no-subscription";
  if (!UUID.test(userId)) return "no-user"; // bought without a Keel account id: support can link it manually
  const existing = await getRow(subId);
  const row: Record<string, unknown> = { stripe_subscription_id: subId, user_id: userId, stripe_customer_id: idOf(s.customer) };
  if (!existing || !existing.status) {
    // The subscription event may not have arrived yet; a provisional status so Pro unlocks right away.
    row.status = s.payment_status === "paid" ? "active" : s.payment_status === "no_payment_required" ? "trialing" : "incomplete";
    if (!existing) row.last_event_at = 0;
  }
  await upsert(row);
  return "linked";
}
// deno-lint-ignore no-explicit-any
async function onSubscription(sub: any, created: number, deleted: boolean) {
  const items = (sub.items && sub.items.data) || [];
  const item = items.find((i: any) => i && i.price && KEEL_PRICES[i.price.id]);
  if (!item) return "ignored"; // another product on this Stripe account
  const existing = await getRow(sub.id);
  if (existing && Number(existing.last_event_at) > created) return "stale";
  const cpe = sub.current_period_end ?? item.current_period_end ?? null;
  await upsert({
    stripe_subscription_id: sub.id,
    stripe_customer_id: idOf(sub.customer),
    status: deleted ? "canceled" : String(sub.status || ""),
    price_id: item.price.id,
    plan: KEEL_PRICES[item.price.id],
    current_period_end: cpe ? new Date(Number(cpe) * 1000).toISOString() : null,
    cancel_at_period_end: !!sub.cancel_at_period_end || !!sub.cancel_at,
    last_event_at: created,
  });
  return "updated";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "method not allowed" });
  const payload = await req.text();
  const ok = await verify(payload, req.headers.get("stripe-signature"), Deno.env.get("STRIPE_WEBHOOK_SECRET") || "");
  if (!ok) return json(400, { error: "invalid signature" });
  // deno-lint-ignore no-explicit-any
  let event: any;
  try { event = JSON.parse(payload); } catch { return json(400, { error: "invalid payload" }); }
  try {
    const obj = event?.data?.object || {};
    let result = "ignored";
    switch (event.type) {
      case "checkout.session.completed": result = await onCheckout(obj); break;
      case "customer.subscription.created":
      case "customer.subscription.updated": result = await onSubscription(obj, Number(event.created) || 0, false); break;
      case "customer.subscription.deleted": result = await onSubscription(obj, Number(event.created) || 0, true); break;
    }
    return json(200, { received: true, result });
  } catch (e) {
    console.error("stripe-webhook", event?.type, event?.id, String((e as Error)?.message || e));
    return json(500, { error: "processing failed" }); // Stripe retries
  }
});
