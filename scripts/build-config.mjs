#!/usr/bin/env node
/**
 * Zero-dependency build for My Budget.
 *
 *   node scripts/build-config.mjs
 *
 * 1. Copies public/ -> dist/ (the deploy output directory).
 * 2. Writes dist/config.js from environment variables:
 *      SUPABASE_URL        https://<ref>.supabase.co
 *      SUPABASE_ANON_KEY   the anon / publishable key (NEVER the service_role / secret key)
 *      APP_NAME            optional, default "My Budget"
 *      SITE_URL            optional, adds Canonical/Policy to .well-known/security.txt
 * 3. Stamps a content hash into dist/sw.js so every deploy with changes ships a new
 *    service-worker version (which the app then applies seamlessly).
 *
 * A local .env file is read if present (values already in the environment win).
 * On Vercel (VERCEL=1) or Cloudflare Pages (CF_PAGES=1) missing variables fail the build,
 * so a misconfigured deploy can never go live. Locally they fall back to placeholders.
 */
import { readFileSync, writeFileSync, rmSync, cpSync, readdirSync, statSync, existsSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "public");
const OUT = join(root, "dist");

// --- optional .env (KEY=VALUE lines) ---
const envFile = join(root, ".env");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith("#")) continue;
    const v = m[2].replace(/^(['"])(.*)\1$/, "$2");
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

const env = process.env;
const onHost = !!(env.VERCEL || env.CF_PAGES || env.REQUIRE_SUPABASE_CONFIG);
const fail = msg => { console.error("\n✖ build-config: " + msg + "\n"); process.exit(1); };
const warn = msg => console.warn("⚠ build-config: " + msg);

let url = String(env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
let key = String(env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || "").trim();
const appName = String(env.APP_NAME || "My Budget").trim() || "My Budget";

if (!url || !key) {
  const missing = [!url && "SUPABASE_URL", !key && "SUPABASE_ANON_KEY"].filter(Boolean).join(" and ");
  if (onHost) fail(`${missing} ${missing.includes(" and ") ? "are" : "is"} not set. Add them under Project Settings → Environment Variables and redeploy.`);
  warn(`${missing} not set — writing placeholder config (the app will show a "not connected" screen).`);
  url = url || "https://YOUR-PROJECT-REF.supabase.co";
  key = key || "YOUR-SUPABASE-ANON-KEY";
} else {
  if (!/^https:\/\/[^\s/]+$/.test(url)) fail(`SUPABASE_URL must look like https://<project-ref>.supabase.co (got "${url}").`);
  if (!/\.supabase\.co$/i.test(new URL(url).hostname)) warn("SUPABASE_URL is not a *.supabase.co host. Add it to connect-src in vercel.json and public/_headers or the CSP will block it.");
  // Refuse secret keys: they bypass Row Level Security and must never reach a browser.
  if (/^sb_secret_/i.test(key)) fail("SUPABASE_ANON_KEY is a SECRET key (sb_secret_…). Use the anon / publishable key. Rotate the secret key if it was exposed.");
  if (key.split(".").length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
      if (payload.role === "service_role") fail("SUPABASE_ANON_KEY is the service_role key. Use the anon key. Rotate the service_role key if it was exposed.");
      if (payload.role && payload.role !== "anon") warn(`Key role is "${payload.role}", expected "anon".`);
    } catch (e) { warn("Could not decode SUPABASE_ANON_KEY as a JWT; continuing."); }
  } else if (!/^sb_publishable_/i.test(key)) warn("SUPABASE_ANON_KEY doesn't look like an anon JWT or an sb_publishable_ key.");
}

// --- copy public -> dist ---
rmSync(OUT, { recursive: true, force: true });
const skipOnVercel = new Set(["_headers", "_redirects"]); // Cloudflare-only files
cpSync(SRC, OUT, {
  recursive: true,
  filter: s => {
    const rel = relative(SRC, s);
    if (rel === "config.js") return false;                 // always generated
    if (/(^|[\\/])\.DS_Store$/.test(rel)) return false;
    if (env.VERCEL && skipOnVercel.has(rel)) return false;
    return true;
  }
});

// --- security.txt canonical/policy (optional) ---
const siteUrl = String(env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? "https://" + env.VERCEL_PROJECT_PRODUCTION_URL : "")).trim().replace(/\/+$/, "");
const sec = join(OUT, ".well-known", "security.txt");
if (siteUrl && /^https:\/\//.test(siteUrl) && existsSync(sec)) {
  writeFileSync(sec, readFileSync(sec, "utf8").trimEnd() + `\nCanonical: ${siteUrl}/.well-known/security.txt\nPolicy: ${siteUrl}/security.html\n`);
}

// --- version = hash of everything we ship (+ config values) ---
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p); else files.push(p);
  }
})(OUT);
const h = createHash("sha256");
for (const f of files.sort()) {
  const rel = relative(OUT, f).split(sep).join("/");
  if (rel === "sw.js") continue;
  h.update(rel + "\0"); h.update(readFileSync(f)); h.update("\0");
}
h.update(url + "\0" + key + "\0" + appName);
const version = h.digest("hex").slice(0, 12);

const config = `/* Generated by scripts/build-config.mjs — do not edit, do not commit. */
window.APP_CONFIG = Object.freeze({
  SUPABASE_URL: ${JSON.stringify(url)},
  SUPABASE_ANON_KEY: ${JSON.stringify(key)},
  APP_NAME: ${JSON.stringify(appName)},
  APP_VERSION: ${JSON.stringify(version)}
});
`;
writeFileSync(join(OUT, "config.js"), config);

const swPath = join(OUT, "sw.js");
writeFileSync(swPath, readFileSync(swPath, "utf8").replace("__BUILD_VERSION__", version));

// Keep the manifest name in sync with APP_NAME
const manPath = join(OUT, "manifest.webmanifest");
const man = JSON.parse(readFileSync(manPath, "utf8"));
if (appName !== "My Budget") { man.name = appName; if (appName.length <= 12) man.short_name = appName; }
writeFileSync(manPath, JSON.stringify(man, null, 2) + "\n");

const leftover = join(SRC, "config.js");
if (existsSync(leftover) && onHost) { try { unlinkSync(leftover); } catch (e) { /* ignore */ } }

console.log(`✔ Built dist/ — version ${version}${url.includes("YOUR-PROJECT") ? " (placeholder config)" : ` — ${new URL(url).hostname}`}`);
