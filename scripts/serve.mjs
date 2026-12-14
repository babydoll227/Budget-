#!/usr/bin/env node
/**
 * Tiny zero-dependency static server for local testing of dist/ with the same
 * security headers as production (read from vercel.json).
 *   node scripts/serve.mjs [port]      → http://localhost:5173
 * (upgrade-insecure-requests is dropped locally because localhost is plain http.)
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(root, "dist");
const port = +(process.argv[2] || process.env.PORT || 5173);
if (!existsSync(DIST)) { console.error("Run `node scripts/build-config.mjs` first."); process.exit(1); }
const vercel = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
const rules = vercel.headers.map(r => ({ re: new RegExp("^" + r.source.replace(/\./g, "\\.").replace(/\(\\\.\*\)|\(\.\*\)/g, ".*") + "$"), headers: r.headers }));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".ico": "image/x-icon" };

createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  let path = decodeURIComponent(url.pathname);
  if (path === "/") path = "/index.html";
  let file = normalize(join(DIST, path));
  let status = 200;
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) { file = join(DIST, "404.html"); status = 404; }
  const headers = { "Content-Type": TYPES[extname(file)] || "application/octet-stream" };
  for (const r of rules) if (r.re.test(url.pathname)) for (const h of r.headers) headers[h.key] = h.value;
  if (headers["Content-Security-Policy"]) headers["Content-Security-Policy"] = headers["Content-Security-Policy"].replace(/;\s*upgrade-insecure-requests/, "");
  delete headers["Strict-Transport-Security"];
  res.writeHead(status, headers);
  res.end(readFileSync(file));
}).listen(port, () => console.log(`Serving dist/ on http://localhost:${port}`));
