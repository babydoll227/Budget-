#!/usr/bin/env node
/**
 * Zero-dependency checks (used by CI and `npm run check`).
 *   node scripts/check.mjs          checks the source tree (public/, scripts/, root JSON)
 *   node scripts/check.mjs dist     checks the built output
 * - node --check on every JavaScript file
 * - every JSON file parses (vercel.json, package.json, manifest, assetlinks)
 * - no inline <script> blocks, inline on*= handlers or javascript: URLs (CSP script-src 'self')
 * - security.txt has Contact + a future Expires
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = process.argv[2] === "dist" ? join(root, "dist") : join(root, "public");
if (!existsSync(target)) { console.error("✖ " + target + " does not exist (run the build first)."); process.exit(1); }
const errors = [];
const list = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? (n === "node_modules" ? [] : list(p)) : [p]; });
const files = list(target);
const rel = p => relative(root, p);

// 1. JavaScript syntax
const js = files.filter(f => /\.(m?js)$/.test(f)).concat(process.argv[2] === "dist" ? [] : list(join(root, "scripts")).filter(f => f.endsWith(".mjs")));
if (process.argv[2] !== "dist" && existsSync(join(root, "config.example.js"))) js.push(join(root, "config.example.js"));
for (const f of js) {
  try { execFileSync(process.execPath, ["--check", f], { stdio: "pipe" }); }
  catch (e) { errors.push(`JS syntax: ${rel(f)}\n${String(e.stderr || e.message)}`); }
}

// 2. JSON
const json = files.filter(f => /\.(json|webmanifest)$/.test(f));
if (process.argv[2] !== "dist") ["vercel.json", "package.json"].forEach(n => json.push(join(root, n)));
for (const f of json) {
  try { JSON.parse(readFileSync(f, "utf8")); } catch (e) { errors.push(`JSON: ${rel(f)} — ${e.message}`); }
}

// 3. CSP hygiene: no inline scripts / handlers
for (const f of files.filter(f => extname(f) === ".html")) {
  const html = readFileSync(f, "utf8");
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\bsrc\s*=/.test(m[1]) || m[2].trim()) errors.push(`Inline <script> in ${rel(f)}`);
  }
  if (/<[^>]+\son[a-z]+\s*=/i.test(html)) errors.push(`Inline event handler (on*=) in ${rel(f)}`);
  if (/javascript:/i.test(html)) errors.push(`javascript: URL in ${rel(f)}`);
}
for (const f of files.filter(f => extname(f) === ".js" && !f.includes(join("vendor", "")))) {
  const src = readFileSync(f, "utf8");
  // HTML built in template strings must not carry on*= attributes either
  const hit = src.match(/<[a-z][^<>`]*\son[a-z]+\s*=\s*["'{$]/i);
  if (hit) errors.push(`Inline handler inside HTML string in ${rel(f)}: ${hit[0].slice(0, 80)}`);
  if (/\beval\s*\(|new Function\s*\(/.test(src)) errors.push(`eval/new Function in ${rel(f)} (blocked by CSP)`);
}

// 4. security.txt
const sec = join(target, ".well-known", "security.txt");
if (!existsSync(sec)) errors.push("Missing .well-known/security.txt");
else {
  const t = readFileSync(sec, "utf8");
  if (!/^Contact:\s*mailto:/m.test(t)) errors.push("security.txt: missing Contact: mailto:");
  const exp = /^Expires:\s*(\S+)/m.exec(t);
  if (!exp || !(Date.parse(exp[1]) > Date.now())) errors.push("security.txt: Expires missing or in the past — renew it.");
}
if (!existsSync(join(target, ".well-known", "assetlinks.json"))) errors.push("Missing .well-known/assetlinks.json");

if (errors.length) { console.error("✖ " + errors.length + " problem(s):\n- " + errors.join("\n- ")); process.exit(1); }
console.log(`✔ ${rel(target)}: ${js.length} JS files, ${json.length} JSON files, HTML/CSP and security.txt checks passed.`);
