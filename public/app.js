"use strict";
/* =====================================================================
   Keel — app.js
   All application code lives here (no inline scripts, so the strict
   Content-Security-Policy `script-src 'self'` holds).

   Sections
     1. Config, helpers, escaping, icons
     2. Toast, sheets, alerts, segmented controls
     3. Pure calculation module (integer cents)
     4. Data model + per-user local cache
     5. Cloud sync (Supabase, local-first, last-write-wins)
     6. Navigation / routing
     7. Screens
     8. Account: auth screens, password, sign out, delete account
     9. Service worker updates
    10. Boot
    11. Keel Pro (paywall, status, insights, reports, app lock, themes)
   ===================================================================== */

/* ================= 1. CONFIG & HELPERS ================= */
const CFG = Object.assign({ SUPABASE_URL: "", SUPABASE_ANON_KEY: "", APP_NAME: "Keel", APP_VERSION: "dev" }, window.APP_CONFIG || {});
const APP_NAME = String(CFG.APP_NAME || "Keel");
const CONTACT_EMAIL = "gwynnllc@proton.me";
const OPERATOR = "Gwynn LLC";
const IS_CONFIGURED = /^https:\/\/[^\s/]+$/i.test(String(CFG.SUPABASE_URL || "").replace(/\/+$/, "")) &&
  !/YOUR-PROJECT/i.test(CFG.SUPABASE_URL) && !!CFG.SUPABASE_ANON_KEY && !/^YOUR-/i.test(CFG.SUPABASE_ANON_KEY);
const MIN_PASSWORD = 8;
const APP_RELEASE = "2.1.0";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };
/** Escape any value before it goes into innerHTML (text or attribute). */
const esc = v => String(v == null ? "" : v).replace(/[&<>"'`]/g, c => ESC_MAP[c]);
const TYPES = ["Needs", "Wants", "Savings", "Income"];
const typeCls = t => (TYPES.includes(t) ? t : "None");
const reduceMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || "").trim());
const isNetErr = e => !navigator.onLine || /Failed to fetch|NetworkError|Load failed|network|fetch/i.test(String((e && e.message) || e || ""));

/* SF-Symbols-style line icons (24×24, stroke = currentColor) */
const ICON_PATHS = {
  house: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v11h13V9"/><path d="M10 20v-5.5h4V20"/>',
  chartpie: '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z"/><path d="M15 3.2A8.6 8.6 0 0 1 20.8 9H15z"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.6" cy="6.5" r="1.1" fill="currentColor"/><circle cx="4.6" cy="12" r="1.1" fill="currentColor"/><circle cx="4.6" cy="17.5" r="1.1" fill="currentColor"/>',
  checklist: '<path d="m3.5 6.5 1.6 1.6 2.9-3M3.5 12.5l1.6 1.6 2.9-3M3.5 18.5l1.6 1.6 2.9-3"/><path d="M11 7h9.5M11 13h9.5M11 19h9.5"/>',
  ellipsis: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="16" cy="12" r="1" fill="currentColor"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  bars: '<path d="M5.5 20v-8M12 20V5M18.5 20v-11"/>',
  banknote: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.7"/><path d="M6 9.5v.01M18 14.5v.01"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>',
  columns: '<path d="M3 9.5 12 4l9 5.5M5.5 10.5v7M10 10.5v7M14 10.5v7M18.5 10.5v7M3 20h18"/>',
  chartline: '<path d="M3.5 17.5 9 12l4 3 7.5-8"/><path d="M15.5 7h5v5"/>',
  nosign: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  repeat: '<path d="m17 3 3 3-3 3"/><path d="M20 6H9a5 5 0 0 0-5 5v.5"/><path d="m7 21-3-3 3-3"/><path d="M4 18h11a5 5 0 0 0 5-5v-.5"/>',
  doc: '<path d="M6.5 3h7.5l4.5 4.5V21h-12z"/><path d="M14 3v4.5h4.5M9.5 12.5h5M9.5 16.5h5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  plusCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  chevR: '<path d="m9.5 5 7 7-7 7"/>',
  chevL: '<path d="m15 5-7 7 7 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  cloudCheck: '<path d="M7 18.5a4.5 4.5 0 0 1-.7-8.95A6 6 0 0 1 17.7 9a4.3 4.3 0 0 1-.2 9.5z"/><path d="m9.5 13.8 1.9 1.9 3.4-3.7"/>',
  cloudSlash: '<path d="M7 18.5a4.5 4.5 0 0 1-.7-8.95A6 6 0 0 1 17.7 9a4.3 4.3 0 0 1-.2 9.5z"/><path d="m4 4 16 16"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.4" r=".9" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".9" fill="currentColor"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.5"/>',
  person: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m10.9 12.1 8.1-8.1M16 7l2.5 2.5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4.5h6V7"/>',
  signout: '<path d="M14.5 4H18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3.5"/><path d="m10 16.5-4.5-4.5L10 7.5M5.5 12H16"/>',
  envelope: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 6.5 8.5 7 8.5-7"/>',
  shield: '<path d="M12 3 19.5 6v6c0 4.4-3.2 7.8-7.5 9-4.3-1.2-7.5-4.6-7.5-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.7.3-1.1.9-1.1 1.6v.5"/><circle cx="12" cy="16.9" r=".9" fill="currentColor"/>',
  tray: '<path d="M3.5 13.5h4.8l1.4 2.8h4.6l1.4-2.8h4.8"/><path d="M5.8 5h12.4l2.3 8.5V19H3.5v-5.5z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M2.5 12S6 5.5 12 5.5c1.6 0 3 .4 4.2 1M21.5 12S18 18.5 12 18.5c-1.6 0-3-.4-4.2-1"/><path d="m4 4 16 16"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M4.5 20h15"/>',
  upload: '<path d="M12 16V5M7 9.5l5-5 5 5M4.5 20h15"/>',
  arrowsync: '<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5"/><path d="M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.6L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3"/><path d="M4 7.5V17.5A2 2 0 0 0 6 19.5h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 5.5"/><circle cx="16" cy="13.8" r="1" fill="currentColor"/>',
  circleHalf: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
  calendarCheck: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
  sparkle: '<path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2z"/>',
  arrowUpRight: '<path d="M7 17 17 7M8.5 7H17v8.5"/>',
  flag: '<path d="M5.5 21V4"/><path d="M5.5 4.5h11.5l-2.3 4.2 2.3 4.3H5.5"/>',
  trendDown: '<path d="M3.5 7 9 12.5l4-3 7.5 7.5"/><path d="M15.5 17h5v-5"/>'
};
function ic(name, extra = "") {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICON_PATHS[name] || ""}</svg>`;
}

/* ================= 2. TOAST, SHEETS, ALERTS, CONTROLS ================= */
let toastTimer;
function toast(message) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = String(message);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3800);
}
window.alert = m => toast(String(m)); // never block with native dialogs

const sheetStack = [];
/**
 * Bottom sheet (phones) / centred modal (larger screens).
 * body is trusted HTML built by this file — every user value inside it must be esc()'d.
 */
function openSheet({ title = "", body = "", alert = false, right = null, onMount = null, onClose = null, dismissible = true } = {}) {
  const root = $("#sheetRoot");
  const backdrop = document.createElement("div");
  backdrop.className = "sheet-backdrop";
  const sheet = document.createElement("div");
  sheet.className = "sheet" + (alert ? " alert" : "");
  sheet.setAttribute("role", alert ? "alertdialog" : "dialog");
  sheet.setAttribute("aria-modal", "true");
  if (title) sheet.setAttribute("aria-label", title);
  const header = alert ? "" :
    `<div class="sheet-h"><div class="side"></div><h3>${esc(title)}</h3><div class="side r">${right !== null ? right :
      `<button type="button" class="iconbtn round" data-close aria-label="Close">${ic("x")}</button>`}</div></div>`;
  sheet.innerHTML = `<div class="grabber" aria-hidden="true"></div>${header}<div class="sheet-b">${body}</div>`;
  root.append(backdrop, sheet);
  const previousFocus = document.activeElement;
  let closed = false;
  const close = result => {
    if (closed) return;
    closed = true;
    sheet.classList.remove("open");
    backdrop.classList.remove("open");
    document.removeEventListener("keydown", onKey);
    const i = sheetStack.indexOf(close);
    if (i >= 0) sheetStack.splice(i, 1);
    setTimeout(() => { backdrop.remove(); sheet.remove(); }, reduceMotion() ? 0 : 480);
    if (previousFocus && previousFocus.focus && document.contains(previousFocus)) { try { previousFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    if (onClose) onClose(result);
  };
  const onKey = e => { if (e.key === "Escape" && dismissible && sheetStack[sheetStack.length - 1] === close) close(false); };
  document.addEventListener("keydown", onKey);
  if (dismissible) backdrop.addEventListener("click", () => close(false));
  sheet.addEventListener("click", e => { if (e.target.closest("[data-close]")) close(false); });
  // drag-down to dismiss (phones)
  if (dismissible) {
    let startY = null, dy = 0;
    const handle = sheet.querySelector(".grabber");
    const head = sheet.querySelector(".sheet-h") || handle;
    [handle, head].forEach(h => h && h.addEventListener("pointerdown", e => {
      if (e.target.closest("button") || window.innerWidth >= 600) return;
      startY = e.clientY; dy = 0; sheet.style.transition = "none";
    }));
    window.addEventListener("pointermove", e => {
      if (startY === null) return;
      dy = Math.max(0, e.clientY - startY);
      sheet.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (startY === null) return;
      startY = null; sheet.style.transition = ""; sheet.style.transform = "";
      if (dy > 110) close(false);
    };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  sheetStack.push(close);
  requestAnimationFrame(() => requestAnimationFrame(() => { backdrop.classList.add("open"); sheet.classList.add("open"); }));
  if (onMount) onMount(sheet, close);
  layoutSegments(sheet);
  setTimeout(() => {
    const f = sheet.querySelector("[data-autofocus]") || (alert ? sheet.querySelector("button.btn") : null);
    if (f) { try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }, 80);
  return close;
}
function closeAllSheets() { sheetStack.slice().reverse().forEach(c => c(false)); }

/** iOS-style alert. Resolves true when the primary button is pressed. */
function ask(message, { title = "", ok = "OK", cancel = "Cancel", destructive = false } = {}) {
  return new Promise(resolve => {
    openSheet({
      alert: true,
      body: `${title ? `<h4>${esc(title)}</h4>` : ""}<p class="msg">${esc(message)}</p>
        <div class="sheet-actions"><button type="button" class="btn block ${destructive ? "destructive" : ""}" data-ok>${esc(ok)}</button>
        <button type="button" class="btn block gray" data-close>${esc(cancel)}</button></div>`,
      onMount: (sheet, close) => sheet.querySelector("[data-ok]").addEventListener("click", () => close(true)),
      onClose: r => resolve(r === true)
    });
  });
}

/** iOS-style alert with several stacked buttons; can't be dismissed by tapping outside. Resolves the chosen id. */
function choose(message, { title = "", actions = [] } = {}) {
  return new Promise(resolve => {
    openSheet({
      alert: true, dismissible: false,
      body: `${title ? `<h4>${esc(title)}</h4>` : ""}<p class="msg">${esc(message)}</p>
        <div class="sheet-actions">${actions.map((a, i) => `<button type="button" class="btn block ${a.style || (i ? "gray" : "")}" data-choice="${esc(a.id)}">${esc(a.label)}</button>`).join("")}</div>`,
      onMount: (sheet, close) => $$("[data-choice]", sheet).forEach(b => b.addEventListener("click", () => close(b.dataset.choice))),
      onClose: r => resolve(r)
    });
  });
}

function segmented(items, active, attr, label = "") {
  return `<div class="segmented" role="tablist"${label ? ` aria-label="${esc(label)}"` : ""}><span class="thumb" aria-hidden="true"></span>${items.map(([v, l]) =>
    `<button type="button" role="tab" aria-selected="${v === active}" class="${v === active ? "active" : ""}" data-${attr}="${esc(v)}">${esc(l)}</button>`).join("")}</div>`;
}
function layoutSegments(root = document) {
  $$(".segmented", root).forEach(s => {
    const b = s.querySelector("button.active"), t = s.querySelector(".thumb");
    if (!b || !t || !b.offsetWidth) return;
    if (!t.dataset.ready) { t.style.transition = "none"; }
    t.style.width = b.offsetWidth + "px";
    t.style.transform = `translateX(${b.offsetLeft - 2}px)`;
    if (!t.dataset.ready) { void t.offsetWidth; t.style.transition = ""; t.dataset.ready = "1"; }
  });
}
function setSegment(seg, value, attr) {
  $$("button", seg).forEach(b => { const on = b.dataset[attr] === value; b.classList.toggle("active", on); b.setAttribute("aria-selected", on); });
  layoutSegments(seg.parentNode || document);
}
function toggleSwitch(attrs, checked, label) {
  return `<label class="switch"><input type="checkbox" role="switch" ${attrs} ${checked ? "checked" : ""} aria-label="${esc(label)}"><span class="track"></span><span class="knob"></span></label>`;
}
function emptyState(icon, title, text, actionHTML = "") {
  return `<div class="empty"><div class="e-ico">${ic(icon)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${actionHTML}</div>`;
}
/** Progress ring (SVG). pct 0–100; cls: ok | warn | over | good. */
function ring(pct, cls, inner, size = "") {
  const r = 42, c = 2 * Math.PI * r, p = Math.max(0, Math.min(isFinite(pct) ? pct : 0, 100)), off = c * (1 - p / 100);
  return `<div class="ring ${size}" role="img" aria-label="${Math.round(p)}%"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="trk" cx="50" cy="50" r="${r}" fill="none" stroke-width="8"/>` +
    `<circle class="arc ${cls || ""}" cx="50" cy="50" r="${r}" fill="none" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" style="--c:${c.toFixed(2)}${p <= 0 ? ";stroke-opacity:0" : ""}"/></svg><div class="ring-val">${inner}</div></div>`;
}
/** Count money figures up from zero when a screen first appears (skipped with reduced motion). */
function countUps(root) {
  const nodes = $$("[data-count]", root);
  if (!nodes.length || reduceMotion()) return;
  const t0 = performance.now(), D = 650;
  const paint = k => nodes.forEach(n => { const v = Math.round(+n.dataset.count * k); n.textContent = n.dataset.signed ? fmtSigned(v) : fmt(v); });
  paint(0);
  const step = now => { const k = Math.min((now - t0) / D, 1); paint(1 - Math.pow(1 - k, 3)); if (k < 1 && nodes[0].isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const money = (cents, signed = false) => `<span data-count="${Math.round(cents) || 0}"${signed ? ' data-signed="1"' : ""}>${signed ? fmtSigned(cents) : fmt(cents)}</span>`;
function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.innerHTML; btn.innerHTML = `<span class="spinner sm"></span>`; btn.disabled = true; btn.setAttribute("aria-busy", "true"); }
  else { btn.innerHTML = label ? esc(label) : (btn.dataset.label || btn.innerHTML); btn.disabled = false; btn.removeAttribute("aria-busy"); }
}

/* ================= 3. PURE CALCULATION MODULE — all money is integer cents =================
   Amounts stored positive; type derived from category.
   DOCUMENTED DESIGN DECISION: Total Expenses includes ALL outflows — Needs + Wants + Savings.
   Savings contributions are real money leaving an account, so this keeps KPIs, Net, account
   balances and the Savings Rate consistent:  Net = Income − Expenses;  Savings Rate = Net ÷ Income */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const safeDiv = (a, b) => { if (!isFinite(a) || !isFinite(b) || b === 0) return 0; const r = a / b; return isFinite(r) ? r : 0; };
const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const fmt = c => (c == null || !isFinite(c) ? "$0.00" : USD.format(c / 100));
const fmtSigned = c => (c < 0 ? "−" + fmt(-c) : fmt(c));
const negCls = c => (c < 0 ? "neg" : "");
const monthKey = d => String(d || "").slice(0, 7);
function catType(name, cats) {
  const c = cats.find(x => x.name === name);
  if (c) return c.type;
  const ic2 = ((typeof state !== "undefined" && state && state.incomeCategories) || []).find(x => x.name === name);
  return ic2 ? "Income" : null;
}
function sumType(txns, cats, type, month) { return txns.reduce((a, t) => { if (month && monthKey(t.date) !== month) return a; return catType(t.category, cats) === type ? a + t.amount : a; }, 0); }
function kpis(txns, cats, month) {
  const income = sumType(txns, cats, "Income", month);
  const expenses = txns.reduce((a, t) => { if (month && monthKey(t.date) !== month) return a; const ty = catType(t.category, cats); return (ty && ty !== "Income") ? a + t.amount : a; }, 0);
  const net = income - expenses;
  return { income, expenses, net, savingsRate: safeDiv(net, income) };
}
function byMonth(txns, cats) { return MONTHS.map((_, i) => kpis(txns, cats, Y + "-" + String(i + 1).padStart(2, "0"))); }
function spendingByCategory(txns, cats, month) {
  const m = new Map();
  txns.forEach(t => { if (month && monthKey(t.date) !== month) return; const ty = catType(t.category, cats); if (!ty || ty === "Income") return; m.set(t.category, (m.get(t.category) || 0) + t.amount); });
  return [...m.entries()].map(([name, cents]) => ({ name, type: (cats.find(c => c.name === name) || {}).type, cents })).sort((a, b) => b.cents - a.cents);
}
function accountBalances(accounts, txns, cats) {
  return accounts.map(a => {
    let bal = a.starting;
    txns.forEach(t => { if (t.account !== a.name) return; const ty = catType(t.category, cats); if (ty === "Income") bal += t.amount; else if (ty) bal -= t.amount; });
    return { name: a.name, balance: bal };
  });
}
function monthlyEquivalent(cents, freq) {
  switch (freq) {
    case "Weekly": return Math.round(cents * 52 / 12);
    case "Bi-Weekly": return Math.round(cents * 26 / 12);
    case "Yearly": return Math.round(cents / 12);
    default: return cents; // Monthly
  }
}
function needsWantsSavings(txns, cats, month) { return { needs: sumType(txns, cats, "Needs", month), wants: sumType(txns, cats, "Wants", month), savings: sumType(txns, cats, "Savings", month) }; }
/* NPER = −ln(1 − r·B/P)/ln(1+r), r = APR/12; guards: r=0, payment ≤ interest */
function debtMonths(balance, aprPct, payment) {
  const r = aprPct / 100 / 12, interest = balance * r;
  if (payment <= 0) return null;
  if (r === 0) return Math.ceil(balance / payment);
  if (payment <= interest) return null;
  const x = 1 - r * balance / payment;
  if (x <= 0) return null;
  const n = -Math.log(x) / Math.log(1 + r);
  return isFinite(n) ? Math.ceil(n * 100) / 100 : null;
}
function debtTotalInterest(balance, aprPct, payment) { // exact simulation, cents
  const n = debtMonths(balance, aprPct, payment);
  if (n == null) return null;
  let bal = balance, interest = 0, mo = 0; const r = aprPct / 100 / 12;
  while (bal > 0.005 && mo < 1200) { const i = bal * r; interest += i; bal = bal + i - Math.min(payment, bal + i); mo++; }
  return Math.round(interest); // cents (v1 multiplied by 100 here, overstating interest 100×)
}
function debtPayoffDate(months) {
  if (months == null) return "—";
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + Math.ceil(months), 1);
  return MONTHS[d.getMonth()] + " " + d.getFullYear();
}
/* FV monthly compounding: P(1+i)^n + C·[((1+i)^n−1)/i], guarded i=0 */
function forecastRows(startCents, monthlyCents, annualPct, years = 30) {
  const i = annualPct / 100 / 12; const rows = []; let bal = startCents;
  for (let m = 1; m <= years * 12; m++) { bal = Math.round(bal * (1 + i) + monthlyCents); if (m % 12 === 0) rows.push({ year: m / 12, balance: bal }); }
  return rows;
}
const Y = String(new Date().getFullYear());
const CUR_MONTH = new Date().getMonth() + 1;
const ymKey = mi => Y + "-" + String(mi).padStart(2, "0");

/* ================= 4. DATA MODEL + PER-USER LOCAL CACHE ================= */
const LEGACY_KEY = "budgetApp.v1";                  // v1 single-device storage (offered for import)
const cacheKey = uid => "budgetApp.v2." + uid;       // local-first cache, one per signed-in user (or "guest")
const GUEST_ID = "guest";                          // guest mode: budget kept on this device only, never synced
const importAskedKey = uid => "budgetApp.importAsked." + uid;
const THEME_KEY = "budgetApp.theme";
const DEFAULT_EXPENSE_CATS = [
  ["Rent/Mortgage", "Needs"], ["Utilities", "Needs"], ["Groceries", "Needs"], ["Transportation", "Needs"],
  ["Insurance", "Needs"], ["Phone & Internet", "Needs"], ["Healthcare", "Needs"], ["Childcare", "Needs"],
  ["Dining Out", "Wants"], ["Entertainment", "Wants"], ["Shopping", "Wants"], ["Subscriptions", "Wants"],
  ["Travel", "Wants"], ["Personal Care", "Wants"], ["Gifts", "Wants"], ["Hobbies", "Wants"],
  ["Emergency Fund", "Savings"], ["Investing", "Savings"], ["Debt Payments", "Savings"], ["Sinking Funds", "Savings"]
].map(([name, type]) => ({ name, type }));
const DEFAULT_INCOME_CATS = ["Salary", "Freelance", "Business", "Investment Income", "Other Income"].map(name => ({ name }));
const DEFAULT_ACCOUNTS = [{ name: "Checking", starting: 25000 }, { name: "Savings", starting: 1200000 }, { name: "Credit Card", starting: -45000 }];
const SAMPLE_TXNS = [
  { date: "2026-01-01", description: "January salary", category: "Salary", amount: 450000, account: "Checking" },
  { date: "2026-01-01", description: "Rent — January", category: "Rent/Mortgage", amount: 180000, account: "Checking" },
  { date: "2026-01-03", description: "Electricity & water", category: "Utilities", amount: 12000, account: "Checking" },
  { date: "2026-01-05", description: "Weekly groceries", category: "Groceries", amount: 9500, account: "Credit Card" },
  { date: "2026-01-10", description: "Dinner with friends", category: "Dining Out", amount: 6500, account: "Credit Card" },
  { date: "2026-01-12", description: "Emergency fund transfer", category: "Emergency Fund", amount: 20000, account: "Savings" },
  { date: "2026-02-01", description: "February salary", category: "Salary", amount: 450000, account: "Checking" },
  { date: "2026-02-01", description: "Rent — February", category: "Rent/Mortgage", amount: 180000, account: "Checking" },
  { date: "2026-02-08", description: "Weekly groceries", category: "Groceries", amount: 11200, account: "Credit Card" },
  { date: "2026-02-14", description: "Concert tickets", category: "Entertainment", amount: 14000, account: "Credit Card" },
  { date: "2026-03-01", description: "March salary", category: "Salary", amount: 450000, account: "Checking" },
  { date: "2026-03-01", description: "Rent — March", category: "Rent/Mortgage", amount: 180000, account: "Checking" }
];
SAMPLE_TXNS.forEach(t => { t.date = Y + t.date.slice(4); });
const SAMPLE_RECURRING = [
  { name: "Rent", category: "Rent/Mortgage", amount: 180000, frequency: "Monthly" },
  { name: "Phone & Internet", category: "Phone & Internet", amount: 7500, frequency: "Monthly" },
  { name: "Gym membership", category: "Hobbies", amount: 3500, frequency: "Monthly" },
  { name: "Car insurance", category: "Insurance", amount: 9000, frequency: "Bi-Weekly" },
  { name: "Streaming bundle", category: "Subscriptions", amount: 1800, frequency: "Monthly" }
];
const SAMPLE_BILLS = [
  { name: "Rent", amount: 180000, dueDay: 1 }, { name: "Electricity", amount: 12000, dueDay: 5 },
  { name: "Internet", amount: 6000, dueDay: 8 }, { name: "Credit Card payment", amount: 25000, dueDay: 15 },
  { name: "Phone", amount: 4500, dueDay: 20 }
];
const DEFAULT_SINKING = [{ name: "Vacation", goal: 300000, monthly: 15000 }, { name: "Car maintenance", goal: 120000, monthly: 8000 }];
const DEFAULT_DEBTS = [{ name: "Credit Card", balance: 320000, apr: 19.99, payment: 30000 }, { name: "Car Loan", balance: 1450000, apr: 6.5, payment: 45000 }];
const DEFAULT_503020 = { needs: 50, wants: 30, savings: 20 };

function freshState() {
  return {
    version: 1, categories: DEFAULT_EXPENSE_CATS.map(c => ({ ...c })), incomeCategories: DEFAULT_INCOME_CATS.map(c => ({ ...c })),
    accounts: DEFAULT_ACCOUNTS.map(a => ({ ...a })), transactions: SAMPLE_TXNS.map(t => ({ ...t })),
    recurring: SAMPLE_RECURRING.map(r => ({ ...r })), bills: SAMPLE_BILLS.map(b => ({ ...b })),
    billsPaid: {}, budgets: {}, budget503020: { ...DEFAULT_503020 },
    sinkingFunds: DEFAULT_SINKING.map(s => ({ ...s })), debts: DEFAULT_DEBTS.map(d => ({ ...d })),
    netWorth: {}, nospend: {}, hasSample: true
  };
}
/** An empty budget (default categories, no sample data) — used after sign-out / account deletion. */
function blankState() {
  const s = freshState();
  Object.assign(s, { transactions: [], recurring: [], bills: [], sinkingFunds: [], debts: [], hasSample: false });
  s.accounts = DEFAULT_ACCOUNTS.map(a => ({ name: a.name, starting: 0 }));
  return s;
}
/** True when a budget holds nothing the user entered (only defaults and/or untouched sample data). */
function isBudgetEmpty(d) {
  if (!d || typeof d !== "object") return true;
  const s = normalize(d);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const isSampleTx = t => SAMPLE_TXNS.some(x => x.date === t.date && x.description === t.description && x.amount === t.amount && x.category === t.category);
  const blankAccounts = DEFAULT_ACCOUNTS.map(a => ({ name: a.name, starting: 0 }));
  const hasKeys = o => Object.keys(o || {}).some(k => { const v = o[k]; return v && typeof v === "object" ? Object.keys(v).length > 0 : !!v; });
  return !s.transactions.some(t => !isSampleTx(t)) &&
    [["recurring", SAMPLE_RECURRING], ["bills", SAMPLE_BILLS], ["sinkingFunds", DEFAULT_SINKING], ["debts", DEFAULT_DEBTS]].every(([k, def]) => !s[k].length || same(s[k], def)) &&
    same(s.categories, DEFAULT_EXPENSE_CATS) && same(s.incomeCategories, DEFAULT_INCOME_CATS) &&
    (same(s.accounts, DEFAULT_ACCOUNTS) || same(s.accounts, blankAccounts) || !s.accounts.length) &&
    !hasKeys(s.budgets) && !hasKeys(s.netWorth) && !hasKeys(s.nospend) && !hasKeys(s.billsPaid) && !s.forecastCfg &&
    same(s.budget503020, DEFAULT_503020);
}
/** Validate + migrate any stored/imported/cloud object into a safe state shape. */
function normalize(d) {
  const base = freshState();
  if (!d || typeof d !== "object" || Array.isArray(d)) return base;
  const s = JSON.parse(JSON.stringify(d));
  Object.keys(base).forEach(k => {
    if (s[k] === undefined || s[k] === null || Array.isArray(base[k]) !== Array.isArray(s[k]) || typeof s[k] !== typeof base[k]) s[k] = base[k];
  });
  const num = v => (typeof v === "number" && isFinite(v) ? v : (isFinite(parseFloat(v)) ? parseFloat(v) : 0));
  const str = v => (v == null ? "" : String(v));
  s.transactions = s.transactions.filter(t => t && typeof t === "object" && /^\d{4}-\d{2}-\d{2}$/.test(str(t.date)))
    .map(t => ({ date: str(t.date), description: str(t.description), category: str(t.category), amount: Math.round(num(t.amount)), account: str(t.account) }));
  s.categories = s.categories.filter(c => c && c.name != null).map(c => ({ name: str(c.name), type: ["Needs", "Wants", "Savings"].includes(c.type) ? c.type : "Needs" }));
  s.incomeCategories = s.incomeCategories.filter(c => c && c.name != null).map(c => ({ name: str(c.name) }));
  s.accounts = s.accounts.filter(a => a && a.name != null).map(a => ({ name: str(a.name), starting: Math.round(num(a.starting)) }));
  s.recurring = s.recurring.filter(r => r && r.name != null).map(r => Object.assign({ name: str(r.name), category: str(r.category), amount: Math.round(num(r.amount)), frequency: ["Monthly", "Weekly", "Bi-Weekly", "Yearly"].includes(r.frequency) ? r.frequency : "Monthly" },
    // Keel Pro: auto-add to Activity (fields only present when turned on, so untouched data compares equal to the defaults)
    r.auto && /^\d{4}-\d{2}-\d{2}$/.test(str(r.next)) ? { auto: true, next: str(r.next), day: Math.min(Math.max(Math.round(num(r.day)) || +str(r.next).slice(8), 1), 31), account: str(r.account) } : {}));
  s.bills = s.bills.filter(b => b && b.name != null).map(b => ({ name: str(b.name), amount: Math.round(num(b.amount)), dueDay: Math.min(Math.max(Math.round(num(b.dueDay)) || 1, 1), 31) }));
  s.sinkingFunds = s.sinkingFunds.filter(f => f && f.name != null).map(f => ({ name: str(f.name), goal: Math.round(num(f.goal)), monthly: Math.round(num(f.monthly)) }));
  s.debts = s.debts.filter(x => x && x.name != null).map(x => ({ name: str(x.name), balance: Math.round(num(x.balance)), apr: num(x.apr), payment: Math.round(num(x.payment)) }));
  ["needs", "wants", "savings"].forEach(k => { s.budget503020[k] = num(s.budget503020[k] != null ? s.budget503020[k] : DEFAULT_503020[k]); });
  Object.keys(s.netWorth).forEach(k => { if (!s.netWorth[k] || typeof s.netWorth[k] !== "object") s.netWorth[k] = {}; });
  if (s.forecastCfg && typeof s.forecastCfg === "object") s.forecastCfg = { start: Math.round(num(s.forecastCfg.start)), monthly: Math.round(num(s.forecastCfg.monthly)), ret: num(s.forecastCfg.ret) };
  else delete s.forecastCfg;
  if ([3, 7, 14].includes(s.billReminderDays)) s.billReminderDays = +s.billReminderDays; else delete s.billReminderDays;
  s.hasSample = !!s.hasSample;
  return s;
}

let state = null;                 // current budget (signed-in user's or the guest's)
let currentUser = null;           // Supabase user (null in guest mode)
let guestMode = false;            // true while running without an account (data on this device only)
let guestMerge = null;            // { data, live, busy } guest budget waiting to be moved into the account just signed in to
const activeId = () => (currentUser ? currentUser.id : guestMode ? GUEST_ID : null);
let meta = { updatedAt: 0, remoteAt: 0, dirty: false }; // updatedAt = last local edit (ms); remoteAt = last value known to be in the cloud
let sizeWarned = false;

function readCache(uid) {
  try {
    const o = JSON.parse(localStorage.getItem(cacheKey(uid)) || "null");
    if (o && o.data && typeof o.data === "object") return { data: o.data, meta: { updatedAt: +o.updatedAt || 0, remoteAt: +o.remoteAt || 0, dirty: !!o.dirty } };
  } catch (e) { /* corrupted cache: ignore, cloud copy wins */ }
  return null;
}
function writeCache() {
  const id = activeId();
  if (!id || !state) return;
  try { localStorage.setItem(cacheKey(id), JSON.stringify({ data: state, updatedAt: meta.updatedAt, remoteAt: meta.remoteAt, dirty: meta.dirty })); }
  catch (e) { toast("This device's storage is full — changes may not be kept offline."); }
}
/** Every edit calls save(): write the local cache now, push to the cloud ~1.5 s later. */
function save() {
  if (!state || !activeId()) return;
  meta.updatedAt = Math.max(Date.now(), meta.updatedAt + 1);
  if (!currentUser) { writeCache(); return; } // guest: this device only, nothing to sync
  meta.dirty = true;
  writeCache();
  if (!sizeWarned && JSON.stringify(state).length > 900000) { sizeWarned = true; toast("Your budget is close to the 1 MB sync limit. Consider removing old transactions."); }
  Sync.schedule();
}
/** save() then re-render after the browser has moved focus (keeps Tab order working). */
function commit() { save(); setTimeout(render, 0); }
function clearUserData(uid) {
  try { localStorage.removeItem(cacheKey(uid)); localStorage.removeItem(importAskedKey(uid)); } catch (e) { /* ignore */ }
}
function clearGuestData() {
  try { localStorage.removeItem(cacheKey(GUEST_ID)); } catch (e) { /* ignore */ }
}
/** The guest budget on this device, if it holds anything the user entered (so it's worth moving into an account). */
function guestBudgetToMove() {
  const g = readCache(GUEST_ID);
  return g && g.meta.updatedAt > 0 && !isBudgetEmpty(g.data) ? g : null;
}
function legacyData() {
  try { const raw = localStorage.getItem(LEGACY_KEY); if (!raw) return null; const d = JSON.parse(raw); return d && typeof d === "object" && Array.isArray(d.transactions) ? d : null; }
  catch (e) { return null; }
}

/* ================= 5. CLOUD SYNC (Supabase) =================
   Local-first: the UI always reads/writes `state` + the per-user localStorage cache.
   Pushes are debounced (1.5 s). Conflicts resolve last-write-wins on updated_at.
   No realtime channel: we pull on sign-in, on focus/visibility, and every 3 minutes while visible. */
let sb = null;
const Sync = {
  timer: null, retryTimer: null, backoff: 0, inflight: false, again: false, status: "", started: false, lastPull: 0, interval: null,
  setStatus(s) {
    this.status = s;
    const pill = $("#syncPill");
    if (!pill) return;
    const map = {
      saved: [ic("cloudCheck"), "Saved"], syncing: ['<span class="spinner"></span>', "Syncing"],
      offline: [ic("cloudSlash"), "Offline"], error: [ic("alert"), "Not synced"]
    };
    const [icon, label] = map[s] || map.saved;
    pill.className = "sync " + s;
    pill.innerHTML = icon + `<span>${label}</span>`;
    pill.title = s === "offline" ? "You're offline. Changes are saved on this device and will sync when you reconnect."
      : s === "error" ? "Couldn't reach the server. We'll keep trying." : s === "syncing" ? "Syncing changes…" : "All changes saved to your account.";
    const st = $("#syncStatusText");
    if (st) st.textContent = label;
  },
  schedule(ms = 1500) {
    clearTimeout(this.timer);
    if (!navigator.onLine) { this.setStatus("offline"); return; }
    this.setStatus("syncing");
    this.timer = setTimeout(() => this.push(), ms);
  },
  async fetchRow() {
    const { data, error } = await sb.from("budgets").select("data, updated_at").eq("user_id", currentUser.id).maybeSingle();
    if (error) throw error;
    return data;
  },
  async push() {
    clearTimeout(this.timer);
    if (!currentUser || !sb) return;
    if (guestMerge) { this.resolveGuestMerge(); return; } // finish moving the guest budget in before anything is pushed
    if (!meta.dirty) { this.setStatus(navigator.onLine ? "saved" : "offline"); return; }
    if (!navigator.onLine) { this.setStatus("offline"); return; }
    if (this.inflight) { this.again = true; return; }
    this.inflight = true;
    this.setStatus("syncing");
    const uid = currentUser.id, at = meta.updatedAt, body = JSON.parse(JSON.stringify(state));
    try {
      // Last-write-wins: if the cloud copy is newer than this edit (another device), take it instead of overwriting it.
      const { data: head, error: e1 } = await sb.from("budgets").select("updated_at").eq("user_id", uid).maybeSingle();
      if (e1) throw e1;
      const remoteAt = head ? Date.parse(head.updated_at) || 0 : 0;
      if (head && remoteAt > at) {
        const full = await this.fetchRow();
        if (full && currentUser && currentUser.id === uid) adoptRemote(full, true);
      } else {
        const { error } = await sb.from("budgets").upsert({ user_id: uid, data: body, updated_at: new Date(at).toISOString() }, { onConflict: "user_id" });
        if (error) throw error;
        if (currentUser && currentUser.id === uid) {
          meta.remoteAt = at;
          if (meta.updatedAt === at) meta.dirty = false;
          writeCache();
        }
      }
      this.backoff = 0;
      this.inflight = false;
    } catch (err) {
      this.inflight = false;
      this.fail(err);
      return;
    }
    if (meta.dirty || this.again) { this.again = false; if (meta.dirty) { this.schedule(400); return; } }
    this.setStatus("saved");
  },
  fail(err) {
    const offline = isNetErr(err);
    this.setStatus(offline ? "offline" : "error");
    const msg = String((err && err.message) || "");
    if (/JWT|token|401/i.test(msg) && sb) sb.auth.refreshSession().catch(() => {});
    if (/budgets_data_size|check constraint|too large/i.test(msg)) toast("Your budget is over the 1 MB sync limit. Remove old data so it can sync.");
    this.backoff = Math.min((this.backoff || 4000) * 2, 300000);
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => (meta.dirty ? this.push() : this.pull(true)), offline ? 15000 : this.backoff);
  },
  async pull(force = false) {
    if (!currentUser || !sb || !navigator.onLine) { if (currentUser && !navigator.onLine) this.setStatus("offline"); return; }
    if (!force && (document.hidden || Date.now() - this.lastPull < 5000)) return;
    if (this.inflight) return;
    if (guestMerge) return this.resolveGuestMerge();
    if (meta.dirty) return this.push();
    this.lastPull = Date.now();
    try {
      const uid = currentUser.id;
      const row = await this.fetchRow();
      if (!currentUser || currentUser.id !== uid) return;
      reconcile(row, true);
      if (!meta.dirty) this.setStatus("saved");
    } catch (e) { this.fail(e); }
  },
  /** Signed in from guest mode while offline: once the server is reachable, decide where the guest budget goes. */
  async resolveGuestMerge() {
    if (!guestMerge || guestMerge.busy || !currentUser || !navigator.onLine) { if (currentUser && !navigator.onLine) this.setStatus("offline"); return; }
    const uid = currentUser.id;
    guestMerge.busy = true;
    let row;
    try { this.setStatus("syncing"); row = await this.fetchRow(); }
    catch (e) { if (guestMerge) guestMerge.busy = false; this.fail(e); return; }
    if (!currentUser || currentUser.id !== uid || !guestMerge) return;
    guestMerge.busy = false;
    await mergeGuest(row);
    if (currentUser && currentUser.id === uid) maybeOfferImport(true);
  },
  start() {
    if (this.started) return;
    this.started = true;
    window.addEventListener("online", () => { if (!currentUser) return; this.setStatus("syncing"); meta.dirty ? this.push() : this.pull(true); });
    window.addEventListener("offline", () => { if (currentUser) this.setStatus("offline"); });
    document.addEventListener("visibilitychange", () => {
      if (!currentUser) return;
      if (document.hidden) { if (meta.dirty) this.push(); } else this.pull();
    });
    window.addEventListener("focus", () => { if (currentUser) this.pull(); });
    this.interval = setInterval(() => { if (currentUser && !document.hidden) this.pull(); }, 3 * 60 * 1000);
  },
  stop() { clearTimeout(this.timer); clearTimeout(this.retryTimer); this.inflight = false; this.again = false; this.backoff = 0; }
};
function adoptRemote(row, notify) {
  const rAt = Date.parse(row.updated_at) || 0;
  const changed = JSON.stringify(row.data) !== JSON.stringify(state);
  state = normalize(row.data);
  meta = { updatedAt: rAt, remoteAt: rAt, dirty: false };
  writeCache();
  if (changed && appShown) { requestRender(); if (notify) toast("Updated with your latest changes from another device."); }
}
/** Compare the cloud row with the local cache and move whichever side is older. */
function reconcile(row, notify) {
  if (!row) { if (meta.updatedAt > 0) { meta.dirty = true; Sync.schedule(0); } return; }
  const rAt = Date.parse(row.updated_at) || 0;
  if (rAt > meta.updatedAt) adoptRemote(row, notify);
  else if (rAt < meta.updatedAt) { meta.dirty = true; writeCache(); Sync.schedule(0); }
  else if (meta.dirty) { meta.dirty = false; meta.remoteAt = rAt; writeCache(); }
}
let renderPending = false;
function requestRender() {
  const a = document.activeElement;
  if (a && a.closest && a.closest("#content") && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) {
    if (renderPending) return;
    renderPending = true;
    a.addEventListener("blur", () => { renderPending = false; setTimeout(render, 0); }, { once: true });
    return;
  }
  render();
}

/* ================= 6. NAVIGATION / ROUTING ================= */
const ROUTES = {
  dashboard: { title: "Home", tab: "dashboard", icon: "house" },
  budget: { title: "Budget", tab: "budget", icon: "chartpie" },
  annual: { title: "Budget", tab: "budget", icon: "bars", label: "Annual Totals" },
  activity: { title: "Activity", tab: "activity", icon: "list" },
  calendar: { title: "Activity", tab: "activity", icon: "calendar", label: "Calendar" },
  plan: { title: "Goals", tab: "plan", icon: "flag", label: "Goals & Bills" },
  bills: { title: "Bills", tab: "plan", parent: "plan", icon: "calendarCheck", color: "c-red" },
  recurring: { title: "Recurring", tab: "plan", parent: "plan", icon: "repeat", color: "c-indigo" },
  sinking: { title: "Sinking Funds", tab: "plan", parent: "plan", icon: "banknote", color: "c-green" },
  debt: { title: "Debt Payoff", tab: "plan", parent: "plan", icon: "card", color: "c-orange" },
  nospend: { title: "No-Spend Challenge", tab: "plan", parent: "plan", icon: "nosign", color: "c-teal" },
  more: { title: "More", tab: "more", icon: "ellipsis" },
  insights: { title: "Insights", tab: "more", parent: "more", icon: "bars", color: "c-indigo" },
  reports: { title: "Reports", tab: "more", parent: "more", icon: "doc", color: "c-blue", label: "PDF Reports" },
  rule: { title: "50/30/20 Rule", tab: "more", parent: "more", icon: "target", color: "c-blue" },
  dist: { title: "Expense Distribution", tab: "more", parent: "more", icon: "chartpie", color: "c-purple" },
  networth: { title: "Net Worth", tab: "more", parent: "more", icon: "columns", color: "c-indigo" },
  forecast: { title: "Investment Forecast", tab: "more", parent: "more", icon: "chartline", color: "c-green" },
  settings: { title: "Settings", tab: "more", parent: "more", icon: "gear", color: "c-gray" }
};
const TABS = [["dashboard", "house", "Home"], ["budget", "chartpie", "Budget"], ["activity", "list", "Activity"], ["plan", "flag", "Goals"], ["more", "ellipsis", "More"]];
const SIDEBAR = [
  ["Overview", ["dashboard", "budget", "annual", "activity", "calendar"]],
  ["Planning", ["plan", "sinking", "debt", "bills", "recurring", "nospend"]],
  ["Insights", ["insights", "reports", "rule", "dist", "networth", "forecast"]],
  ["", ["settings"]]
];
let route = "dashboard", lastRendered = null, appShown = false, navBuilt = false;
const ui = { budgetMonth: ymKey(CUR_MONTH), calMonth: CUR_MONTH, calDay: null, nsMonth: CUR_MONTH, billsMonth: CUR_MONTH, filters: { month: "", cat: "", q: "" }, trendView: "total", billsView: "month" };

function routeFromHash() { const m = /^#\/([a-z]+)/.exec(location.hash); return m && ROUTES[m[1]] ? m[1] : null; }
function go(id) {
  if (!ROUTES[id]) id = "dashboard";
  const h = "#/" + id;
  if (location.hash !== h) location.hash = h; // hashchange → navigate()
  else navigate(id);
}
function navigate(id) {
  route = id;
  closeAllSheets();
  render();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", () => { const r = routeFromHash(); if (r && appShown) navigate(r); });

function buildNav() {
  if (navBuilt) return;
  navBuilt = true;
  $("#tabbar").innerHTML = TABS.map(([id, icon, label]) =>
    `<button type="button" data-go="${id}" data-tab="${id}" aria-label="${esc(label)}">${ic(icon)}<span>${esc(label)}</span></button>`).join("");
  $("#sidebar").innerHTML = `<div class="sb-brand"><img src="apple-touch-icon.png" alt="" width="30" height="30"><span>${esc(APP_NAME)}</span></div>` +
    SIDEBAR.map(([g, ids]) => (g ? `<div class="sb-group">${esc(g)}</div>` : '<div class="sb-group"></div>') + ids.map(id =>
      `<button type="button" class="sb-item" data-go="${id}" data-route="${id}">${ic(ROUTES[id].icon)}<span>${esc(ROUTES[id].label || ROUTES[id].title)}</span></button>`).join("")).join("") +
    `<div class="sb-foot"><div class="email" id="sbEmail"></div><button type="button" class="linkbtn" id="sbAccountBtn" data-action="signout">Sign Out</button></div>`;
  $("#addBtn").innerHTML = ic("plus");
  const title = $("#pageTitle"), bar = $("#topbar");
  let ticking = false;
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; updateTopbar(); }); } }, { passive: true });
  void title; void bar;
}
/** Show the compact title + hairline once the large title has scrolled under the bar (iOS behaviour). */
function updateTopbar() {
  const title = $("#pageTitle"), bar = $("#topbar");
  if (!title || !bar) return;
  bar.classList.toggle("scrolled", title.getBoundingClientRect().bottom < bar.getBoundingClientRect().bottom + 4);
}
function setActive() {
  const tab = ROUTES[route].tab;
  $$("#tabbar button").forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle("active", on); b.setAttribute("aria-current", on ? "page" : "false"); });
  $$(".sb-item").forEach(b => { b.classList.toggle("active", b.dataset.route === route); if (b.dataset.route === "insights" || b.dataset.route === "reports") b.hidden = !proVisible(); });
}

/* charts: Chart.js with the system palette, re-read on every render so dark mode is always right */
const charts = {};
function pal() {
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  return { accent: v("--accent"), green: v("--green"), red: v("--red"), orange: v("--orange"), indigo: v("--indigo"), purple: v("--purple"), pink: v("--pink"),
    teal: v("--teal"), mint: v("--mint"), cyan: v("--cyan"), yellow: v("--yellow"), brown: v("--brown"), label2: v("--label2"), label3: v("--label3"), sep: v("--sep"), bg2: v("--bg2"),
    pos: v("--pos-bar"), neg: v("--neg-bar"), d: ["--d1", "--d2", "--d3", "--d4", "--d5", "--d6"].map(v) };
}
/* restrained six-colour data palette (indigo family + earthy neutrals), repeated with lighter tints */
const seriesColors = p => p.d.concat(p.d.map(c => hexA(c, .55)));
/** "#RRGGBB" (or "#RGB") + alpha → rgba(); anything else is returned unchanged. */
function hexA(c, a) {
  let h = String(c || "").trim();
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h)) return h;
  if (h.length === 4) h = "#" + h.slice(1).split("").map(x => x + x).join("");
  const n = parseInt(h.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}
/** Vertical gradient for Chart.js bars / areas (scriptable option). */
const vGrad = (color, top, bottom) => ctx => {
  const ch = ctx.chart, area = ch.chartArea;
  if (!area) return hexA(color, top);
  const g = ch.ctx.createLinearGradient(0, area.bottom, 0, area.top);
  g.addColorStop(0, hexA(color, bottom)); g.addColorStop(1, hexA(color, top));
  return g;
};
function chartSetup() {
  if (!window.Chart) return;
  const p = pal();
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;
  Chart.defaults.color = p.label2;
  Chart.defaults.borderColor = p.sep;
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.animation.duration = reduceMotion() ? 0 : 650;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.pointStyle = "circle";
  Chart.defaults.plugins.legend.labels.boxWidth = 8;
  Chart.defaults.plugins.legend.labels.boxHeight = 8;
  Chart.defaults.plugins.tooltip.backgroundColor = "rgba(22,22,28,.92)";
  Chart.defaults.plugins.tooltip.cornerRadius = 12;
  Chart.defaults.plugins.legend.labels.padding = 16;
  Chart.defaults.elements.bar.borderSkipped = false;
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.displayColors = false;
}
function drawChart(id, config) {
  const cv = document.getElementById(id);
  if (!window.Chart || !cv) return;
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(cv, config);
}
const shortMoney = v => { const n = Number(v), a = Math.abs(n); return (n < 0 ? "−$" : "$") + (a >= 1e6 ? +(a / 1e6).toFixed(1) + "M" : a >= 1000 ? +(a / 1000).toFixed(1) + "k" : a.toLocaleString()); };
const moneyAxis = { ticks: { callback: shortMoney, maxTicksLimit: 4, padding: 8 }, grid: { display: false, drawTicks: false }, border: { display: false } };
const catAxis = { grid: { display: false }, border: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 8 } };

/* ================= MAIN RENDER ================= */
function render() {
  if (!state || !appShown) return;
  const r = ROUTES[route] || ROUTES.dashboard;
  $("#pageTitle").textContent = r.title;
  $("#miniTitle").textContent = r.title;
  document.title = r.title + " · " + APP_NAME;
  $("#navLeft").innerHTML = r.parent ? `<button type="button" class="backbtn" data-go="${r.parent}">${ic("chevL")}<span>${esc(ROUTES[r.parent].title)}</span></button>` : "";
  setActive();
  chartSetup();
  const focusSel = focusSelector(document.activeElement);
  Object.keys(charts).forEach(k => { charts[k].destroy(); delete charts[k]; });
  const content = $("#content");
  content.innerHTML = "";
  const el = document.createElement("div");
  el.className = "view" + (lastRendered !== route ? " anim" : "");
  content.appendChild(el);
  (screens[route] || screens.dashboard)(el);
  const fresh = lastRendered !== route;
  lastRendered = route;
  if (fresh) countUps(el);
  requestAnimationFrame(() => { layoutSegments(el); updateTopbar(); });
  if (focusSel) { const f = el.querySelector(focusSel); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}
function focusSelector(a) {
  if (!a || !a.closest || !a.closest("#content")) return null;
  const parts = Object.keys(a.dataset || {}).map(k => `[data-${k.replace(/[A-Z]/g, m => "-" + m.toLowerCase())}="${CSS.escape(a.dataset[k])}"]`);
  if (a.id) parts.unshift("#" + CSS.escape(a.id));
  return parts.length ? a.tagName.toLowerCase() + parts.join("") : null;
}

/* ================= 7. SCREENS ================= */
const screens = {};
const opt = (v, label, sel) => `<option value="${esc(v)}"${sel ? " selected" : ""}>${esc(label == null ? v : label)}</option>`;
function catOptions(selected, withIncome = true) {
  const g = (label, list) => `<optgroup label="${esc(label)}">${list.map(c => opt(c.name, c.name, c.name === selected)).join("")}</optgroup>`;
  return g("Expenses", state.categories) + (withIncome ? g("Income", state.incomeCategories) : "");
}
function monthsBar(active, attr) {
  return `<div class="months" role="tablist">${MONTHS.map((m, i) =>
    `<button type="button" role="tab" aria-selected="${i + 1 === active}" class="${i + 1 === active ? "active" : ""}" data-${attr}="${i + 1}">${m}</button>`).join("")}</div>`;
}
function scrollMonthsIntoView(el) {
  const a = el.querySelector(".months button.active");
  if (a && a.scrollIntoView) { try { a.scrollIntoView({ block: "nearest", inline: "center" }); } catch (e) { /* ignore */ } window.scrollTo(window.scrollX, window.scrollY); }
}
const parseMoney = v => { const n = parseFloat(String(v).replace(/[$,\s]/g, "")); return isFinite(n) ? n : NaN; };
const toCents = v => Math.round(v * 100);
const centsInput = c => (c ? (c / 100).toFixed(2) : "");
const typeIcon = t => ({ Needs: ["house", "c-blue"], Wants: ["sparkle", "c-blue"], Savings: ["banknote", "c-blue"], Income: ["download", "c-green"] }[t] || ["tray", "c-gray"]);
function dayLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: String(y) === Y ? undefined : "numeric" });
}
function sampleBanner() {
  return state.hasSample ? `<div class="banner"><div class="ico round c-blue">${ic("sparkle")}</div><div class="grow"><b>You're viewing sample data</b><span>Explore, then clear it to start fresh.</span></div>
    <button type="button" class="btn small tinted" data-action="clear-sample">Clear</button></div>` : "";
}
function filterTx(list) {
  const f = ui.filters, q = f.q.trim().toLowerCase();
  return list.filter(t => (!f.month || monthKey(t.date) === f.month) && (!f.cat || t.category === f.cat) &&
    (!q || (t.description + " " + t.category + " " + t.account).toLowerCase().includes(q)));
}
function filterControls(withSearch, compact = false) {
  const f = ui.filters;
  if (compact) return `<div class="filters"><label class="sr-only" for="fMonth">Month</label><select id="fMonth">${opt("", "All months", !f.month)}${MONTHS_LONG.map((m, i) => opt(ymKey(i + 1), m, f.month === ymKey(i + 1))).join("")}</select>
    <label class="sr-only" for="fCat">Category</label><select id="fCat">${opt("", "All categories", !f.cat)}${catOptions(f.cat)}</select></div>`;
  return `<div class="flexrow" style="margin-bottom:16px">
    <div class="field"><label for="fMonth">Month</label><select id="fMonth">${opt("", "All months", !f.month)}${MONTHS_LONG.map((m, i) => opt(ymKey(i + 1), m + " " + Y, f.month === ymKey(i + 1))).join("")}</select></div>
    <div class="field"><label for="fCat">Category</label><select id="fCat">${opt("", "All categories", !f.cat)}${catOptions(f.cat)}</select></div>
    ${withSearch ? `<div class="field"><label for="fQ">Search</label><input id="fQ" type="search" placeholder="Description, account…" value="${esc(f.q)}" autocomplete="off"></div>` : ""}
  </div>`;
}
function bindFilters(el) {
  const m = el.querySelector("#fMonth"), c = el.querySelector("#fCat"), q = el.querySelector("#fQ");
  m.addEventListener("change", () => { ui.filters.month = m.value; render(); });
  c.addEventListener("change", () => { ui.filters.cat = c.value; render(); });
  if (q) { let t; q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { ui.filters.q = q.value; render(); }, 250); }); }
}
function txRow(t) {
  const ty = catType(t.category, state.categories) || "None";
  const [icon, color] = typeIcon(ty);
  const idx = state.transactions.indexOf(t);
  return `<button type="button" class="row has-ico" data-tx="${idx}"><span class="ico round ${color}">${ic(icon)}</span>
    <span class="grow"><span class="t">${esc(t.description || t.category)}</span><span class="s">${esc(t.category)} · ${esc(t.account)}</span></span>
    <span class="amt ${ty === "Income" ? "income" : ""}">${ty === "Income" ? "+" : "−"}${fmt(t.amount)}</span>${ic("chevR", 'class="chev"')}</button>`;
}
function bindTxRows(el) { $$("[data-tx]", el).forEach(b => b.addEventListener("click", () => { const t = state.transactions[+b.dataset.tx]; if (t) openTxSheet(t); })); }

/* ---- Monthly spending trend (pure SVG) ----
   Group expense transactions by YYYY-MM via string slicing (timezone-safe), zero-fill 12 months,
   exclude income (type derived from category). All values integer cents. */
function monthlyTrend(txns) {
  const arr = MONTHS.map(() => ({ total: 0, Needs: 0, Wants: 0, Savings: 0 }));
  txns.forEach(t => {
    if (t.date.slice(0, 4) !== Y) return;
    const ty = catType(t.category, state.categories);
    if (!ty || ty === "Income") return;
    const mi = +t.date.slice(5, 7) - 1;
    if (!(mi >= 0 && mi <= 11)) return;
    arr[mi][ty] += t.amount; arr[mi].total += t.amount;
  });
  return arr;
}
/** Smooth (Catmull-Rom → cubic Bézier) path through points, control points clamped to the plot. */
function smoothPath(pts, top, bottom) {
  if (!pts.length) return "";
  const cl = y => Math.min(Math.max(y, top), bottom), f = n => n.toFixed(1);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2, t = 0.18;
    d += ` C${f(p1[0] + (p2[0] - p0[0]) * t)} ${f(cl(p1[1] + (p2[1] - p0[1]) * t))} ${f(p2[0] - (p3[0] - p1[0]) * t)} ${f(cl(p2[1] - (p3[1] - p1[1]) * t))} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}
function trendSVG(data, view) {
  const p = pal();
  const vals = view === "total" ? data.map(d => d.total) : data.flatMap(d => [d.Needs, d.Wants, d.Savings]);
  const max = Math.max(...vals, 0);
  if (!(max > 0)) return emptyState("chartline", "No spending yet", "Add a transaction and your monthly trend appears here.", `<button type="button" class="btn small" data-action="add-tx">Add Transaction</button>`);
  const W = 560, H = 230, P = { l: 14, r: 14, t: 26, b: 30 }, iw = W - P.l - P.r, ih = H - P.t - P.b, base = P.t + ih;
  const yPos = v => P.t + ih - v / max * ih;
  const uid = "tg" + Math.random().toString(36).slice(2, 8);
  let svg = `<svg class="trend-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;max-height:280px" role="img" aria-label="Monthly spending trend">`;
  svg += `<defs><linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.accent}" stop-opacity=".22"/><stop offset="1" stop-color="${p.accent}" stop-opacity="0"/></linearGradient></defs>`;
  svg += `<text x="${P.l}" y="14" font-size="13">Peak ${esc(fmt(max).replace(/\.00$/, ""))}</text>`;
  svg += `<line class="grid" x1="${P.l}" y1="${base}" x2="${W - P.r}" y2="${base}" stroke-width="1"/>`;
  MONTHS.forEach((m, i) => { svg += `<text x="${(P.l + 8 + (iw - 16) * i / 11).toFixed(1)}" y="${H - 8}" font-size="13" text-anchor="middle">${m}</text>`; });
  const line = (arr, color, label, area) => {
    const pts = arr.map((v, i) => [P.l + 8 + (iw - 16) * i / 11, yPos(v)]);
    const d = smoothPath(pts, P.t, base);
    if (area) svg += `<path class="area" d="${d} L${pts[pts.length - 1][0].toFixed(1)} ${base} L${pts[0][0].toFixed(1)} ${base} Z" fill="url(#${uid})"/>`;
    svg += `<path class="ln" pathLength="1" d="${d}" fill="none" stroke="${color}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>`;
    const mi = arr.indexOf(Math.max(...arr));
    pts.forEach((pt, i) => {
      svg += `<circle cx="${pt[0].toFixed(1)}" cy="${pt[1].toFixed(1)}" r="${i === mi && arr[mi] > 0 ? 4 : 9}" fill="${i === mi && arr[mi] > 0 ? color : "transparent"}"${i === mi && arr[mi] > 0 ? ` stroke="${p.bg2}" stroke-width="2"` : ""}><title>${label} — ${MONTHS[i]}: ${fmt(arr[i])}</title></circle>`;
    });
  };
  const c = p.d;
  if (view === "total") line(data.map(d => d.total), p.accent, "Spending", true);
  else { line(data.map(d => d.Needs), c[0], "Needs"); line(data.map(d => d.Wants), c[3], "Wants"); line(data.map(d => d.Savings), c[2], "Savings"); }
  svg += "</svg>";
  if (view !== "total") svg += `<div class="legend"><span><i style="background:${c[0]}"></i>Needs</span><span><i style="background:${c[3]}"></i>Wants</span><span><i style="background:${c[2]}"></i>Savings</span></div>`;
  return svg;
}

/* ---------- Home ---------- */
screens.dashboard = function (el) {
  const all = state.transactions;
  const filt = filterTx(all);
  const k = kpis(filt, state.categories, null);
  const f = ui.filters;
  const scope = (f.month ? MONTHS_LONG[+f.month.slice(5) - 1] + " " + Y : "All time") + (f.cat ? " · " + f.cat : "");
  const bals = accountBalances(state.accounts, all, state.categories); // balances always use every transaction
  const sc = spendingByCategory(filt, state.categories, null);
  const total = sc.reduce((a, s) => a + s.cents, 0), top = sc.length ? sc[0].cents : 0;
  const recent = filt.slice().sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount).slice(0, 5);
  // Hero: what's left to spend this calendar month (budget if set, otherwise this month's income)
  const mk = ymKey(CUR_MONTH), mName = MONTHS_LONG[CUR_MONTH - 1], mb = state.budgets[mk] || {};
  const tBud = state.categories.filter(c => c.type !== "Income").reduce((a, c) => a + (mb[c.name] || 0), 0);
  const mk_ = kpis(all, state.categories, mk);
  const base = tBud > 0 ? tBud : mk_.income, left = base - mk_.expenses, over = base > 0 && left < 0;
  const pct = base > 0 ? Math.min(mk_.expenses / base * 100, 100) : 0;
  const hero = base > 0
    ? `<div class="hero"><div class="label">${over ? "Over budget" : "Left to spend"} · ${esc(mName)}</div><div class="value">${money(Math.abs(left))}</div>
        <div class="hero-bar" role="progressbar" aria-label="Spent this month" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><div class="${over ? "over" : ""}" style="width:${pct}%"></div></div>
        <div class="meta"><span>Spent ${fmt(mk_.expenses)}</span><span>of ${fmt(base)} ${tBud > 0 ? "budget" : "income"}</span></div></div>`
    : `<div class="hero"><div class="label">${mk_.expenses > 0 ? "Spent" : "Left to spend"} · ${esc(mName)}</div><div class="value">${money(mk_.expenses)}</div>
        <div class="hero-bar" aria-hidden="true"><div style="width:0"></div></div>
        <div class="meta"><span>Set a monthly budget to see what's left.</span></div><button type="button" class="btn small" data-go="budget">Set Budget</button></div>`;
  el.innerHTML = `${sampleBanner()}
  <div class="home-top">${hero}
  <div class="card"><div class="card-h"><h2>Overview</h2><span class="muted">${esc(scope)}</span></div>
    ${filterControls(false, true)}
    <div class="stats">
      <div><span class="muted">Income</span><span class="amt">${money(k.income)}</span></div>
      <div><span class="muted">Spending</span><span class="amt">${money(k.expenses)}</span></div>
      <div><span class="muted">Net</span><span class="amt ${negCls(k.net)}">${money(k.net, true)}</span></div></div>
    <p class="muted mt">Savings rate ${k.income > 0 ? (k.savingsRate * 100).toFixed(1) + "%" : "—"} · ${filt.length} transaction${filt.length === 1 ? "" : "s"}</p></div></div>
  ${upcomingBillsCard()}
  <div class="grid2">
    <div class="card"><h2>Income vs Spending · ${Y}</h2><div class="chart-box"><canvas id="chMonthly" aria-label="Income versus spending by month" role="img"></canvas></div></div>
    <div><div class="group-label" style="margin-top:0">Accounts</div><div class="list">${bals.length ? bals.map(b =>
      `<div class="row has-ico"><span class="ico">${ic(/credit/i.test(b.name) ? "card" : /sav/i.test(b.name) ? "banknote" : "wallet")}</span><span class="grow t">${esc(b.name)}</span><span class="amt ${negCls(b.balance)}">${fmtSigned(b.balance)}</span></div>`).join("") :
      `<div class="row"><span class="muted">No accounts yet — add one in Settings.</span></div>`}</div>
    <div class="group-label">Recent Transactions</div><div class="list">${recent.length ? recent.map(txRow).join("") + `<button type="button" class="row" data-go="activity"><span class="grow" style="color:var(--accent);font-weight:500">See All</span>${ic("chevR", 'class="chev"')}</button>` :
      emptyState("tray", "No transactions yet", "Add your first one to get started.", `<button type="button" class="btn small" data-action="add-tx">Add Transaction</button>`)}</div></div>
  </div>
  <div class="group-label">Spending by Category</div>${sc.length ? `<div class="list">${sc.map(s => `<div class="cat-row"><div class="top"><span class="n">${esc(s.name)} <span class="muted" style="font-size:13px;font-weight:400">· ${esc(s.type || "—")}</span></span><span class="amt">${fmt(s.cents)}</span><span class="p">${total > 0 ? (s.cents / total * 100).toFixed(1) + "%" : "—"}</span></div>
      <div class="pbar"><div style="width:${top > 0 ? s.cents / top * 100 : 0}%"></div></div></div>`).join("")}
    <div class="cat-row total"><span class="grow">Total</span><span class="amt">${fmt(total)}</span></div></div>`
    : `<div class="card">${emptyState("chartpie", "Nothing spent", "Spending by category shows up once you add expenses.")}</div>`}
  <div class="card"><div class="card-h"><h2>Monthly Spending · ${Y}</h2>${segmented([["total", "Total"], ["types", "By Type"]], ui.trendView, "trend", "Trend view")}</div><div id="trendChart"></div></div>`;
  const bm = byMonth(filt, state.categories), p = pal();
  drawChart("chMonthly", { type: "bar", data: { labels: MONTHS, datasets: [
    { label: "Income", data: bm.map(m => m.income / 100), backgroundColor: vGrad(p.accent, 1, .55), borderRadius: 8, maxBarThickness: 14, categoryPercentage: .7, barPercentage: .9 },
    { label: "Spending", data: bm.map(m => m.expenses / 100), backgroundColor: vGrad(p.accent, .32, .16), borderRadius: 8, maxBarThickness: 14, categoryPercentage: .7, barPercentage: .9 }] },
    options: { plugins: { legend: { position: "bottom" } }, scales: { y: moneyAxis, x: catAxis } } });
  const trend = monthlyTrend(filt);
  const tc = el.querySelector("#trendChart");
  tc.innerHTML = trendSVG(trend, ui.trendView);
  $$("[data-trend]", el).forEach(b => b.addEventListener("click", () => { ui.trendView = b.dataset.trend; setSegment(b.parentNode, ui.trendView, "trend"); tc.innerHTML = trendSVG(trend, ui.trendView); }));
  bindFilters(el);
  bindTxRows(el);
  bindUpcoming(el);
};

/* ---------- Activity (transactions) ---------- */
screens.activity = function (el) {
  const filt = filterTx(state.transactions).slice().sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
  const groups = [];
  filt.forEach(t => { const g = groups[groups.length - 1]; if (g && g.date === t.date) g.items.push(t); else groups.push({ date: t.date, items: [t] }); });
  const k = kpis(filt, state.categories, null);
  el.innerHTML = `<div class="seg-wrap">${segmented([["activity", "List"], ["calendar", "Calendar"]], "activity", "go", "Activity view")}</div>
    ${sampleBanner()}
    <button type="button" class="btn block" data-action="add-tx" style="margin-bottom:16px">${ic("plus", 'style="width:20px;height:20px"')}Add Transaction</button>
    ${filterControls(true)}
    <div class="muted" style="margin:0 4px 4px">${filt.length} transaction${filt.length === 1 ? "" : "s"} · In ${fmt(k.income)} · Out ${fmt(k.expenses)}</div>
    ${groups.length ? groups.map(g => `<div class="day-h">${esc(dayLabel(g.date))}</div><div class="list">${g.items.map(txRow).join("")}</div>`).join("")
      : `<div class="card">${state.transactions.length ? emptyState("tray", "No matches", "Try a different month, category or search.")
        : emptyState("tray", "No transactions yet", "Add income and expenses to see where your money goes.", `<button type="button" class="btn small" data-action="add-tx">Add Transaction</button>`)}</div>`}`;
  bindFilters(el);
  bindTxRows(el);
};

/** Add / edit transaction sheet (fast entry). */
function openTxSheet(tx = null) {
  if (!state) return;
  const editing = !!tx;
  const t = tx || { date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), description: "", category: (state.categories[0] || {}).name || "", amount: 0, account: (state.accounts[0] || {}).name || "" };
  openSheet({
    title: editing ? "Edit Transaction" : "New Transaction",
    body: `<form id="txForm" class="stack" novalidate>
      <div class="field amount-field"><label for="tAmt">Amount ($)</label><input id="tAmt" class="amount-input" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="${esc(centsInput(t.amount))}" data-autofocus></div>
      <div class="field"><label for="tDesc">Description</label><input id="tDesc" maxlength="140" placeholder="e.g. Weekly groceries" value="${esc(t.description)}"></div>
      <div class="field"><label for="tCat">Category</label><select id="tCat">${catOptions(t.category)}</select></div>
      <div class="form-grid" style="grid-template-columns:1fr 1fr">
        <div class="field"><label for="tDate">Date</label><input id="tDate" type="date" value="${esc(t.date)}"></div>
        <div class="field"><label for="tAcct">Account</label><select id="tAcct">${state.accounts.map(a => opt(a.name, a.name, a.name === t.account)).join("")}</select></div>
      </div>
      <div class="notice error" id="txErr" hidden></div>
      <div class="sheet-actions"><button type="submit" class="btn block">${editing ? "Save Changes" : "Add Transaction"}</button>
      ${editing ? `<button type="button" class="btn block destructive tinted" id="txDel">Delete Transaction</button>` : ""}</div></form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector("#txForm"), err = sheet.querySelector("#txErr");
      const showErr = m => { err.innerHTML = ic("alert") + `<span>${esc(m)}</span>`; err.hidden = false; };
      form.addEventListener("submit", e => {
        e.preventDefault();
        const date = sheet.querySelector("#tDate").value, desc = sheet.querySelector("#tDesc").value.trim(),
          cat = sheet.querySelector("#tCat").value, amt = parseMoney(sheet.querySelector("#tAmt").value), acct = sheet.querySelector("#tAcct").value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return showErr("Please pick a date.");
        if (!isFinite(amt) || amt <= 0) return showErr("Please enter an amount greater than zero.");
        const rec = { date, description: desc || cat, category: cat, amount: toCents(amt), account: acct };
        if (editing) { const i = state.transactions.indexOf(tx); if (i >= 0) state.transactions[i] = rec; else state.transactions.push(rec); }
        else state.transactions.push(rec);
        commit(); close(true); toast(editing ? "Transaction updated." : "Transaction added.");
      });
      const del = sheet.querySelector("#txDel");
      if (del) del.addEventListener("click", async () => {
        if (!(await ask("This transaction will be removed from your budget.", { title: "Delete Transaction?", ok: "Delete", destructive: true }))) return;
        const i = state.transactions.indexOf(tx); if (i >= 0) state.transactions.splice(i, 1);
        commit(); close(true); toast("Transaction deleted.");
      });
    }
  });
}

/* ---------- Budget (monthly) ---------- */
screens.budget = function (el) {
  const mi = +ui.budgetMonth.slice(5), mk = ui.budgetMonth;
  const b = state.budgets[mk] || {};
  const actualOf = name => state.transactions.filter(t => monthKey(t.date) === mk && t.category === name).reduce((a, t) => a + t.amount, 0);
  const cats = state.categories.filter(c => c.type !== "Income");
  const tBud = cats.reduce((a, c) => a + (b[c.name] || 0), 0);
  const k = kpis(state.transactions, state.categories, mk);
  const left = tBud - k.expenses;
  const rowsFor = type => cats.map((c, i) => [c, state.categories.indexOf(c)]).filter(([c]) => c.type === type).map(([c, ci]) => {
    const budget = b[c.name] || 0, actual = actualOf(c.name), diff = budget - actual;
    const pct = budget > 0 ? Math.min(actual / budget * 100, 100) : (actual > 0 ? 100 : 0);
    return `<div class="brow"><div class="top"><div class="name"><span class="n">${esc(c.name)}</span></div>
      <label class="sr-only" for="bud${ci}">Budget for ${esc(c.name)}</label><input id="bud${ci}" class="inline" type="number" inputmode="decimal" step="0.01" min="0" data-budget="${ci}" value="${esc(centsInput(budget))}" placeholder="0.00"></div>
      <div class="pbar"><div class="${progressClass(actual, budget)}" style="width:${pct}%"></div></div>
      <div class="meta"><span>Spent ${fmt(actual)}</span><span class="${budget > 0 && diff < 0 ? "neg" : ""}">${budget > 0 ? (diff < 0 ? fmt(-diff) + " over" : fmt(diff) + " left") : "No budget"}</span></div></div>`;
  }).join("");
  el.innerHTML = `<div class="seg-wrap">${segmented([["budget", "Monthly"], ["annual", "Annual"]], "budget", "go", "Budget view")}</div>
  ${monthsBar(mi, "bm")}
  <div class="card"><div class="card-h"><h2>${MONTHS_LONG[mi - 1]} ${Y}</h2><span class="chip ${tBud > 0 ? (left < 0 ? "None" : "Savings") : "Wants"}">${tBud > 0 ? (left < 0 ? "Over budget" : "On track") : "Set budgets below"}</span></div>
    <div class="ring-wrap">${ring(tBud > 0 ? k.expenses / tBud * 100 : 0, progressClass(k.expenses, tBud), tBud > 0 ? `${Math.round(k.expenses / tBud * 100)}%<small>spent</small>` : `—<small>no budget</small>`)}
      <div class="ring-stats">
        <div><span class="muted">Budgeted</span><span class="amt">${money(tBud)}</span></div>
        <div><span class="muted">Spent</span><span class="amt">${money(k.expenses)}</span></div>
        <div><span class="muted">${tBud > 0 && left < 0 ? "Over" : "Remaining"}</span><span class="amt ${left < 0 ? "neg" : ""}">${tBud > 0 ? money(Math.abs(left)) : "—"}</span></div></div></div>
    <table class="kv mt"><tr><td class="muted">Income</td><td class="num">${fmt(k.income)}</td></tr><tr><td class="muted">Expenses</td><td class="num">${fmt(k.expenses)}</td></tr>
    <tr><td><b>Net</b></td><td class="num ${negCls(k.net)}"><b>${fmtSigned(k.net)}</b></td></tr></table></div>
  ${["Needs", "Wants", "Savings"].map(t => { const r = rowsFor(t); return r ? `<div class="group-label">${t}</div><div class="list">${r}</div>` : ""; }).join("")}
  ${cats.length ? "" : `<div class="card">${emptyState("chartpie", "No categories", "Add expense categories in Settings to start budgeting.")}</div>`}
  <p class="group-foot">Budgets are per month. Spending comes from your transactions in each category.</p>`;
  $$("[data-bm]", el).forEach(btn => btn.addEventListener("click", () => { ui.budgetMonth = ymKey(+btn.dataset.bm); render(); }));
  $$("[data-budget]", el).forEach(inp => inp.addEventListener("change", () => {
    const c = state.categories[+inp.dataset.budget]; if (!c) return;
    state.budgets[mk] = state.budgets[mk] || {};
    const v = parseMoney(inp.value);
    state.budgets[mk][c.name] = isFinite(v) && v > 0 ? toCents(v) : 0;
    commit();
  }));
  scrollMonthsIntoView(el);
};
function progressClass(actual, budget) {
  if (!budget) return actual > 0 ? "over" : "";
  const r = actual / budget;
  if (r > 1) return "over"; if (r >= 0.85) return "warn"; return "ok";
}

/* ---------- Annual totals ---------- */
screens.annual = function (el) {
  const monthsKeys = MONTHS.map((_, i) => ymKey(i + 1));
  const cats = state.categories.filter(c => c.type !== "Income");
  const spend = (cat, mk) => state.transactions.filter(t => monthKey(t.date) === mk && t.category === cat).reduce((a, t) => a + t.amount, 0);
  let html = `<div class="seg-wrap">${segmented([["budget", "Monthly"], ["annual", "Annual"]], "annual", "go", "Budget view")}</div>
    <div class="card"><h2>${Y} at a Glance</h2><div class="scroll-x"><table><thead><tr><th>Category</th>`;
  html += MONTHS.map(m => '<th class="num">' + m + "</th>").join("") + '<th class="num">Total</th><th class="num">Avg / Month</th></tr></thead><tbody>';
  cats.forEach(c => {
    const vals = monthsKeys.map(mk => spend(c.name, mk));
    const tot = vals.reduce((a, b) => a + b, 0);
    html += `<tr><td style="white-space:nowrap">${esc(c.name)} <span class="chip ${typeCls(c.type)}">${esc(c.type)}</span></td>` + vals.map(v => '<td class="num">' + (v ? fmt(v) : "—") + "</td>").join("") +
      `<td class="num"><b>${fmt(tot)}</b></td><td class="num">${fmt(Math.round(tot / 12))}</td></tr>`;
  });
  const bm = byMonth(state.transactions, state.categories);
  const row = (label, vals) => '<tr class="totals-row"><td>' + label + "</td>" + vals.map(v => '<td class="num ' + negCls(v) + '">' + (v ? fmtSigned(v) : "—") + "</td>").join("") +
    '<td class="num">' + fmtSigned(vals.reduce((a, b) => a + b, 0)) + '</td><td class="num">' + fmtSigned(Math.round(vals.reduce((a, b) => a + b, 0) / 12)) + "</td></tr>";
  html += row("Income", bm.map(m => m.income)) + row("Total Expenses", bm.map(m => m.expenses)) + row("Net", bm.map(m => m.net));
  html += "</tbody></table></div></div>";
  el.innerHTML = html;
};

/* ---------- Calendar ---------- */
screens.calendar = function (el) {
  const mi = ui.calMonth;
  const first = new Date(+Y, mi - 1, 1), days = new Date(+Y, mi, 0).getDate(), lead = first.getDay();
  const dayTotals = {};
  state.transactions.forEach(t => { if (monthKey(t.date) === ymKey(mi)) { const d = +t.date.slice(8); const ty = catType(t.category, state.categories); if (ty !== "Income") dayTotals[d] = (dayTotals[d] || 0) + t.amount; } });
  const today = new Date();
  let cells = "";
  for (let i = 0; i < lead; i++) cells += "<div></div>";
  for (let d = 1; d <= days; d++) {
    const amt = dayTotals[d] || 0;
    const isToday = today.getFullYear() === +Y && today.getMonth() + 1 === mi && today.getDate() === d;
    const cls = (amt > 0 ? "spent " : "") + (amt > 15000 ? "big " : "") + (isToday ? "today " : "") + (ui.calDay === d ? "sel" : "");
    cells += `<button type="button" class="daycell ${cls}" data-day="${d}" aria-label="${MONTHS_LONG[mi - 1]} ${d}${amt ? ", spent " + fmt(amt) : ""}"><span>${d}</span><span class="a">${amt ? "$" + Math.round(amt / 100).toLocaleString() : ""}</span></button>`;
  }
  let detail = `<div class="card">${emptyState("calendar", "Pick a day", "Tap a day to see its transactions.")}</div>`;
  if (ui.calDay && ui.calDay <= days) {
    const key = ymKey(mi) + "-" + String(ui.calDay).padStart(2, "0");
    const txns = state.transactions.filter(t => t.date === key).sort((a, b) => b.amount - a.amount);
    detail = `<div class="day-h">${esc(dayLabel(key))}</div>` + (txns.length ? `<div class="list">${txns.map(txRow).join("")}</div>` : `<div class="card">${emptyState("tray", "No transactions", "Nothing was recorded on this day.")}</div>`);
  }
  el.innerHTML = `<div class="seg-wrap">${segmented([["activity", "List"], ["calendar", "Calendar"]], "calendar", "go", "Activity view")}</div>
    ${monthsBar(mi, "cm")}
    <div class="card"><h2>${MONTHS_LONG[mi - 1]} ${Y}</h2>
      <div class="cal-head"><div>Sun</div><div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div></div>
      <div class="cal-grid">${cells}</div></div>${detail}`;
  $$("[data-cm]", el).forEach(b => b.addEventListener("click", () => { ui.calMonth = +b.dataset.cm; ui.calDay = null; render(); }));
  $$("[data-day]", el).forEach(c => c.addEventListener("click", () => { ui.calDay = +c.dataset.day; render(); }));
  bindTxRows(el);
  scrollMonthsIntoView(el);
};

/* ---------- Plan hub ---------- */
function hubRow(id, sub) {
  const r = ROUTES[id];
  return `<button type="button" class="row has-ico" data-go="${id}"><span class="ico ${r.color || "c-blue"}">${ic(r.icon)}</span><span class="grow"><span class="t">${esc(r.label || r.title)}</span>${sub ? `<span class="s">${esc(sub)}</span>` : ""}</span>${ic("chevR", 'class="chev"')}</button>`;
}
const fundSaved = f => state.transactions.filter(t => t.category === "Sinking Funds" && t.description.toLowerCase().includes(f.name.toLowerCase())).reduce((a, t) => a + t.amount, 0);
screens.plan = function (el) {
  const mk = ymKey(CUR_MONTH), paid = state.billsPaid[mk] || {};
  const nPaid = state.bills.filter(b => paid[b.name]).length;
  const recTotal = state.recurring.reduce((a, r) => a + monthlyEquivalent(r.amount, r.frequency), 0);
  const debtTotal = state.debts.reduce((a, d) => a + d.balance, 0);
  const nsCount = Object.keys(state.nospend).filter(k => k.startsWith(mk) && state.nospend[k]).length;
  const goal = state.sinkingFunds.reduce((a, f) => a + f.goal, 0), saved = state.sinkingFunds.reduce((a, f) => a + Math.min(fundSaved(f), f.goal || Infinity), 0);
  const sPct = goal > 0 ? saved / goal * 100 : 0;
  const months = state.debts.map(d => debtMonths(d.balance, d.apr, d.payment));
  const debtFree = !state.debts.length ? "Plan your payoff" : months.some(m => m == null) ? "A payment is too low" : "Debt-free " + debtPayoffDate(Math.max(...months));
  el.innerHTML = `<p class="subtitle">Savings goals, debt payoff and the bills that keep it all on track.</p>
  <div class="goal-cards">
    <button type="button" class="goal" data-go="sinking">${ring(sPct, "good", `${Math.round(sPct)}%`, "sm")}<div style="min-width:0;max-width:100%"><div class="label">Savings</div><div class="value">${money(saved)}</div><div class="s">${state.sinkingFunds.length ? "of " + fmt(goal) + " goal" : "Save for planned expenses"}</div></div></button>
    <button type="button" class="goal" data-go="debt"><span class="ico" style="width:64px;height:64px;border-radius:32px">${ic("trendDown", 'style="width:26px;height:26px"')}</span><div style="min-width:0;max-width:100%"><div class="label">Debt</div><div class="value">${money(debtTotal)}</div><div class="s">${esc(debtFree)}</div></div></button>
  </div>
  <div class="group-label">Goals</div><div class="list">
    ${hubRow("sinking", state.sinkingFunds.length ? state.sinkingFunds.length + " fund" + (state.sinkingFunds.length === 1 ? "" : "s") : "Save for planned expenses")}
    ${hubRow("debt", state.debts.length ? fmt(debtTotal) + " total balance" : "Plan your payoff")}</div>
  <div class="group-label">Bills & Spending</div><div class="list">
    ${hubRow("bills", state.bills.length ? `${nPaid} of ${state.bills.length} paid in ${MONTHS_LONG[CUR_MONTH - 1]}` : "Track due dates")}
    ${hubRow("recurring", state.recurring.length ? fmt(recTotal) + " / month" : "Subscriptions and repeating costs")}
    ${hubRow("nospend", nsCount + " no-spend day" + (nsCount === 1 ? "" : "s") + " this month")}</div>`;
};

/* ---------- More hub ---------- */
screens.more = function (el) {
  const email = (currentUser && currentUser.email) || "";
  const head = currentUser
    ? `<button type="button" class="row has-ico" data-go="settings"><span class="ico round c-blue" style="width:44px;height:44px;font-weight:700;font-size:18px">${esc((email[0] || "?").toUpperCase())}</span>
      <span class="grow"><span class="t">${esc(email)}</span><span class="s">Account, categories, backup & security</span></span>${ic("chevR", 'class="chev"')}</button>`
    : `<button type="button" class="row has-ico" data-go="settings"><span class="ico round c-gray" style="width:44px;height:44px">${ic("person")}</span>
      <span class="grow"><span class="t">Guest</span><span class="s">Saved on this device · Categories, backup & settings</span></span>${ic("chevR", 'class="chev"')}</button>`;
  const proLine = isPro() ? proStatusLine() : "";
  const proGroup = isPro() ? `<div class="list"><button type="button" class="row has-ico" data-action="pro"><span class="ico pro-ico">${ic("sparkle")}</span><span class="grow"><span class="t">Keel Pro</span><span class="s">${esc(proLine || "Active")}</span></span><span class="pro-tag on">${Pro.info && Pro.info.status === "trialing" ? "Trial" : "Active"}</span>${ic("chevR", 'class="chev"')}</button></div>`
    : canSell() ? `<div class="list"><button type="button" class="row has-ico pro-row" data-paywall=""><span class="ico pro-ico">${ic("sparkle")}</span><span class="grow"><span class="t">Keel Pro</span><span class="s">Insights, reports and more</span></span><span class="pro-tag">Try Free</span>${ic("chevR", 'class="chev"')}</button></div>` : "";
  el.innerHTML = `<div class="list">${head}</div>${proGroup}
    <div class="group-label">Insights</div><div class="list">${proVisible() ? proRow("insights", "Trends and forecast") + proRow("reports", "Monthly and yearly statements") : ""}${hubRow("rule", "Needs, wants and savings vs targets")}${hubRow("dist", "Where your money goes")}${hubRow("networth", "Assets minus liabilities")}${hubRow("forecast", "Project your investments")}</div>
    <div class="group-label">Help & Legal</div><div class="list">
      <a class="row has-ico" href="support.html"><span class="ico c-teal">${ic("help")}</span><span class="grow t">Help & Support</span>${ic("chevR", 'class="chev"')}</a>
      <a class="row has-ico" href="privacy.html"><span class="ico c-blue">${ic("lock")}</span><span class="grow t">Privacy Policy</span>${ic("chevR", 'class="chev"')}</a>
      <a class="row has-ico" href="terms.html"><span class="ico c-gray">${ic("doc")}</span><span class="grow t">Terms of Use</span>${ic("chevR", 'class="chev"')}</a>
      <a class="row has-ico" href="security.html"><span class="ico c-green">${ic("shield")}</span><span class="grow t">Security</span>${ic("chevR", 'class="chev"')}</a></div>
    ${currentUser ? `<div class="list"><button type="button" class="row danger" data-action="signout" style="justify-content:center">Sign Out</button></div>`
      : sb ? `<div class="list"><button type="button" class="row" data-action="signin" style="justify-content:center;color:var(--accent)">Sign In or Create Account</button></div>` : ""}
    <p class="group-foot" style="text-align:center">${esc(APP_NAME)} · Operated by ${OPERATOR}</p>`;
};

/* ---------- 50/30/20 ---------- */
screens.rule = function (el) {
  const targets = state.budget503020;
  const k = kpis(state.transactions, state.categories, null);
  const nws = needsWantsSavings(state.transactions, state.categories, null);
  const data = [["Needs", "needs", nws.needs], ["Wants", "wants", nws.wants], ["Savings", "savings", nws.savings]];
  const sum = targets.needs + targets.wants + targets.savings;
  const p = pal();
  el.innerHTML = `<div class="card"><h2>Targets (% of income)</h2><div class="flexrow">
    ${data.map(([lbl, key]) => `<div class="field"><label for="tg-${key}">${lbl} %</label><input id="tg-${key}" type="number" inputmode="decimal" step="1" min="0" max="100" data-t="${key}" value="${esc(targets[key])}"></div>`).join("")}
    </div>${sum !== 100 ? `<p class="hint bad" style="padding-left:4px">Targets add up to ${esc(sum)}% — usually they total 100%.</p>` : ""}</div>
  <div class="grid2">
    <div class="card"><h2>Actual (year to date)</h2><div class="chart-box donut"><canvas id="chDonut" role="img" aria-label="Needs, wants and savings"></canvas></div></div>
    <div class="card"><h2>Breakdown</h2><div class="scroll-x narrow"><table><thead><tr><th>Type</th><th class="num">Actual</th><th class="num">% of Income</th><th class="num">Target</th><th class="num">Difference</th></tr></thead><tbody>
    ${data.map(([lbl, key, val]) => { const target = Math.round(k.income * targets[key] / 100), diff = val - target;
      return `<tr><td><span class="chip ${lbl}">${lbl}</span></td><td class="num">${fmt(val)}</td><td class="num">${k.income > 0 ? (val / k.income * 100).toFixed(1) + "%" : "—"}</td><td class="num">${fmt(target)}</td><td class="num ${negCls(diff)}">${fmtSigned(diff)}</td></tr>`; }).join("")}
    </tbody></table></div></div></div>`;
  drawChart("chDonut", { type: "doughnut", data: { labels: data.map(d => d[0]), datasets: [{ data: data.map(d => d[2] / 100), backgroundColor: [p.d[0], p.d[3], p.d[2]], borderWidth: 0, borderRadius: 4, spacing: 2, hoverOffset: 4 }] },
    options: { cutout: "74%", plugins: { legend: { position: "bottom" } } } });
  $$("[data-t]", el).forEach(inp => inp.addEventListener("change", () => { const v = parseFloat(inp.value); state.budget503020[inp.dataset.t] = isFinite(v) && v >= 0 ? v : 0; commit(); }));
};

/* ---------- Expense distribution ---------- */
screens.dist = function (el) {
  const sc = spendingByCategory(state.transactions, state.categories, null);
  const total = sc.reduce((a, s) => a + s.cents, 0);
  const p = pal(), cols = seriesColors(p);
  el.innerHTML = sc.length ? `<div class="grid2">
    <div class="card"><h2>Share of Total Spending</h2><div class="chart-box donut"><canvas id="chPie" role="img" aria-label="Spending share by category"></canvas></div></div>
    <div><div class="group-label" style="margin-top:0">Distribution</div><div class="list">${sc.map((s, i) =>
      `<div class="row"><i style="width:8px;height:8px;border-radius:4px;background:${cols[i % cols.length]};flex-shrink:0"></i><span class="grow"><span class="t">${esc(s.name)}</span><span class="s">${esc(s.type || "")}</span></span>
       <span class="grow" style="flex:0 0 auto;text-align:right"><span class="amt">${fmt(s.cents)}</span><span class="s">${total > 0 ? (s.cents / total * 100).toFixed(1) + "%" : "—"}</span></span></div>`).join("")}
      <div class="row"><b class="grow">Total</b><b class="amt">${fmt(total)}</b></div></div></div></div>`
    : `<div class="card">${emptyState("chartpie", "Nothing to show yet", "Add expenses to see how your spending is distributed.")}</div>`;
  if (sc.length) drawChart("chPie", { type: "doughnut", data: { labels: sc.map(s => s.name), datasets: [{ data: sc.map(s => s.cents / 100), backgroundColor: sc.map((_, i) => cols[i % cols.length]), borderWidth: 0, borderRadius: 3, spacing: 1.5 }] },
    options: { cutout: "70%", plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => " " + c.label + ": " + fmt(Math.round(c.parsed * 100)) } } } } });
};

/* ---------- Sinking funds ---------- */
screens.sinking = function (el) {
  const funds = state.sinkingFunds;
  const totGoal = funds.reduce((a, f) => a + f.goal, 0), totSaved = funds.reduce((a, f) => a + Math.min(fundSaved(f), f.goal || Infinity), 0);
  el.innerHTML = `${funds.length ? `<div class="hero plain"><div class="label">Saved toward goals</div><div class="value">${money(totSaved)}</div>
    <div class="hero-bar"><div style="width:${totGoal > 0 ? Math.min(totSaved / totGoal * 100, 100) : 0}%"></div></div><div class="meta"><span>${funds.length} fund${funds.length === 1 ? "" : "s"}</span><span>of ${fmt(totGoal)}</span></div></div>` : ""}
  <p class="subtitle" style="margin-top:0">Saved amounts come from “Sinking Funds” transactions whose description includes the fund name.</p>
  ${funds.length ? `<div class="list">${funds.map((f, i) => {
    const saved = fundSaved(f);
    const rem = Math.max(f.goal - saved, 0), pct = f.goal > 0 ? Math.min(saved / f.goal * 100, 100) : 0;
    return `<div class="brow"><div class="top"><div class="name"><span class="n"><b>${esc(f.name)}</b></span></div><button type="button" class="iconbtn del" data-del="${i}" aria-label="Delete ${esc(f.name)}">${ic("trash")}</button></div>
      <div class="pbar"><div class="${pct >= 100 ? "good" : ""}" style="width:${pct}%"></div></div>
      <div class="meta"><span>${fmt(saved)} of ${fmt(f.goal)}</span><span>${fmt(rem)} to go</span></div>
      <div class="top mt"><span class="grow muted">Monthly contribution</span><label class="sr-only" for="sf${i}">Monthly contribution for ${esc(f.name)}</label><input id="sf${i}" class="inline" type="number" inputmode="decimal" step="0.01" min="0" data-si="${i}" value="${esc(centsInput(f.monthly))}" placeholder="0.00"></div></div>`;
  }).join("")}</div>` : `<div class="card">${emptyState("banknote", "No funds yet", "Create a fund for a planned expense like a vacation or car repairs.")}</div>`}
  <div class="group-label">Add Fund</div>${!isPro() && proVisible() ? `<p class="group-foot" style="margin:-4px 6px 10px">${Math.min(funds.length, FREE_LIMITS.goals)} of ${FREE_LIMITS.goals} goals included with Keel${canSell() ? " · unlimited with Keel Pro" : ""}.</p>` : ""}<div class="card"><div class="form-grid">
    <div class="field"><label for="sinkName">Name</label><input id="sinkName" maxlength="60"></div>
    <div class="field"><label for="sinkGoal">Goal ($)</label><input id="sinkGoal" type="number" inputmode="decimal" step="0.01" min="0"></div>
    <div class="field"><label for="sinkMonthly">Monthly ($)</label><input id="sinkMonthly" type="number" inputmode="decimal" step="0.01" min="0"></div>
    <button type="button" class="btn" id="sinkAdd">Add Fund</button></div></div>`;
  $$("[data-si]", el).forEach(inp => inp.addEventListener("change", () => { const v = parseMoney(inp.value); funds[+inp.dataset.si].monthly = isFinite(v) && v >= 0 ? toCents(v) : 0; commit(); }));
  $$("[data-del]", el).forEach(b => b.addEventListener("click", async () => {
    if (await ask("This fund will be removed. Transactions are not affected.", { title: "Delete Fund?", ok: "Delete", destructive: true })) { funds.splice(+b.dataset.del, 1); commit(); }
  }));
  el.querySelector("#sinkAdd").addEventListener("click", () => {
    const n = el.querySelector("#sinkName").value.trim(), g = parseMoney(el.querySelector("#sinkGoal").value), m = parseMoney(el.querySelector("#sinkMonthly").value);
    if (!n) return toast("Please enter a fund name.");
    if (!isPro() && funds.length >= FREE_LIMITS.goals && !needPro("goals", `You've reached the ${FREE_LIMITS.goals} savings goals included with Keel.`)) return;
    funds.push({ name: n, goal: isFinite(g) ? toCents(g) : 0, monthly: isFinite(m) ? toCents(m) : 0 });
    commit(); toast("Fund added.");
  });
};

/* ---------- Debt payoff ---------- */
screens.debt = function (el) {
  const debts = state.debts;
  const total = debts.reduce((a, d) => a + d.balance, 0);
  const dm = debts.map(d => debtMonths(d.balance, d.apr, d.payment));
  el.innerHTML = `${debts.length ? `<div class="hero plain"><div class="label">Total debt</div><div class="value">${money(total)}</div>
    <div class="meta"><span>${fmt(debts.reduce((a, d) => a + d.payment, 0))} / month</span><span>${dm.some(m => m == null) ? "A payment is too low" : "Debt-free " + esc(debtPayoffDate(Math.max(...dm)))}</span></div></div>
    <div class="list">${debts.map((d, i) => {
      const n = debtMonths(d.balance, d.apr, d.payment), ti = debtTotalInterest(d.balance, d.apr, d.payment), low = n == null;
      return `<div class="brow"><div class="top"><div class="name"><span class="n"><b>${esc(d.name)}</b></span></div><span class="amt">${fmt(d.balance)}</span><button type="button" class="iconbtn del" data-del="${i}" aria-label="Delete ${esc(d.name)}">${ic("trash")}</button></div>
        <div class="meta" style="margin-top:6px"><span>${d.apr.toFixed(2)}% APR</span><span>${low ? '<span class="neg">Payment too low</span>' : `${n.toFixed(1)} months · ${debtPayoffDate(n)}`}</span></div>
        <div class="meta"><span>Total interest</span><span>${ti != null ? fmt(ti) : "—"}</span></div>
        <div class="top mt"><span class="grow muted">Monthly payment</span><label class="sr-only" for="dp${i}">Monthly payment for ${esc(d.name)}</label><input id="dp${i}" class="inline" type="number" inputmode="decimal" step="0.01" min="0" data-di="${i}" value="${esc((d.payment / 100).toFixed(2))}"></div></div>`;
    }).join("")}</div>` : `<div class="card">${emptyState("card", "No debts", "Add a loan or card balance to see your payoff date and interest.")}</div>`}
  <div class="group-label">Add Debt</div><div class="card"><div class="form-grid">
    <div class="field"><label for="dName">Name</label><input id="dName" maxlength="60"></div>
    <div class="field"><label for="dBal">Balance ($)</label><input id="dBal" type="number" inputmode="decimal" step="0.01" min="0"></div>
    <div class="field"><label for="dApr">APR %</label><input id="dApr" type="number" inputmode="decimal" step="0.01" min="0"></div>
    <div class="field"><label for="dPay">Monthly Payment ($)</label><input id="dPay" type="number" inputmode="decimal" step="0.01" min="0"></div>
    <button type="button" class="btn" id="dAdd">Add Debt</button></div></div>`;
  $$("[data-di]", el).forEach(inp => inp.addEventListener("change", () => { const v = parseMoney(inp.value); if (isFinite(v) && v >= 0) { debts[+inp.dataset.di].payment = toCents(v); commit(); } }));
  $$("[data-del]", el).forEach(b => b.addEventListener("click", async () => {
    if (await ask("This debt will be removed from your payoff plan.", { title: "Delete Debt?", ok: "Delete", destructive: true })) { debts.splice(+b.dataset.del, 1); commit(); }
  }));
  el.querySelector("#dAdd").addEventListener("click", () => {
    const n = el.querySelector("#dName").value.trim(), b = parseMoney(el.querySelector("#dBal").value), a = parseFloat(el.querySelector("#dApr").value), p = parseMoney(el.querySelector("#dPay").value);
    if (!n || !isFinite(b) || b <= 0) return toast("Please enter a name and a positive balance.");
    debts.push({ name: n, balance: toCents(b), apr: isFinite(a) ? a : 0, payment: isFinite(p) ? toCents(p) : 0 });
    commit(); toast("Debt added.");
  });
};

/* ---------- Net worth ---------- */
const NW_ASSETS = ["Cash", "Savings", "Investments", "Retirement", "Property", "Other"];
const NW_LIABS = ["Mortgage", "Car Loan", "Credit Cards", "Student Loans", "Other"];
screens.networth = function (el) {
  // v1 stored both "Other" lines under one key; keep that behaviour for compatibility.
  if (!Object.keys(state.netWorth).length) { NW_ASSETS.concat(NW_LIABS).forEach(r => { state.netWorth[r] = {}; }); }
  NW_ASSETS.concat(NW_LIABS).forEach(r => { if (!state.netWorth[r]) state.netWorth[r] = {}; });
  const cell = (row, i) => `<td class="num"><input class="inline sm" type="number" inputmode="decimal" step="0.01" data-nw="${esc(row)}" data-mi="${i}" aria-label="${esc(row)} ${MONTHS[i]}" value="${esc(centsInput(state.netWorth[row][i]))}" placeholder="—"></td>`;
  const assetSum = i => NW_ASSETS.reduce((a, r) => a + (state.netWorth[r][i] || 0), 0);
  const liabSum = i => NW_LIABS.reduce((a, r) => a + (state.netWorth[r][i] || 0), 0);
  const nets = MONTHS.map((_, i) => assetSum(i) - liabSum(i));
  const lastIdx = MONTHS.map((_, i) => i).filter(i => assetSum(i) || liabSum(i)).pop();
  let html = `<div class="hero plain"><div class="label">Latest Net Worth${lastIdx != null ? " · " + MONTHS_LONG[lastIdx] : ""}</div><div class="value">${lastIdx != null ? fmtSigned(nets[lastIdx]) : "—"}</div><div class="meta"><span>Enter month-end balances below</span></div></div>
  <div class="card"><h2>${Y} Monthly Net Worth</h2><div class="scroll-x"><table><thead><tr><th>Line</th>`;
  html += MONTHS.map(m => '<th class="num">' + m + "</th>").join("") + "</tr></thead><tbody>";
  html += '<tr><td colspan="13" style="font-weight:700">Assets</td></tr>';
  NW_ASSETS.forEach(r => { html += "<tr><td>" + esc(r) + "</td>" + MONTHS.map((m, i) => cell(r, i)).join("") + "</tr>"; });
  html += '<tr><td colspan="13" style="font-weight:700">Liabilities</td></tr>';
  NW_LIABS.forEach(r => { html += "<tr><td>" + esc(r) + "</td>" + MONTHS.map((m, i) => cell(r, i)).join("") + "</tr>"; });
  html += '<tr class="totals-row"><td>Net Worth</td>' + nets.map(v => '<td class="num ' + negCls(v) + '">' + (v ? fmtSigned(v) : "—") + "</td>").join("") + "</tr>";
  html += '</tbody></table></div></div><div class="card"><h2>Net Worth Over Time</h2><div class="chart-box"><canvas id="chNW" role="img" aria-label="Net worth by month"></canvas></div></div>';
  el.innerHTML = html;
  $$("[data-nw]", el).forEach(inp => inp.addEventListener("change", () => { const v = parseMoney(inp.value); state.netWorth[inp.dataset.nw][+inp.dataset.mi] = isFinite(v) ? toCents(v) : 0; commit(); }));
  const p = pal();
  drawChart("chNW", { type: "line", data: { labels: MONTHS, datasets: [{ label: "Net Worth", data: nets.map(v => v / 100), borderColor: p.accent, borderWidth: 2, backgroundColor: vGrad(p.accent, .22, 0), fill: true, tension: .4, pointRadius: 0, pointHoverRadius: 4, pointBackgroundColor: p.accent }] },
    options: { plugins: { legend: { display: false } }, scales: { y: moneyAxis, x: catAxis } } });
};

/* ---------- Investment forecast ---------- */
screens.forecast = function (el) {
  const cfg = state.forecastCfg || { start: 1000000, monthly: 50000, ret: 5 };
  const rows = forecastRows(cfg.start, cfg.monthly, cfg.ret, 30);
  const last = rows[rows.length - 1];
  el.innerHTML = `<div class="hero plain"><div class="label">In 30 years</div><div class="value">${money(last ? last.balance : 0)}</div><div class="meta"><span>${fmt(cfg.monthly)}/mo at ${esc(cfg.ret)}%</span><span>Start ${fmt(cfg.start)}</span></div></div>
  <div class="card"><h2>Assumptions</h2><div class="flexrow">
    <div class="field"><label for="fStart">Starting amount ($)</label><input id="fStart" type="number" inputmode="decimal" step="0.01" min="0" value="${esc((cfg.start / 100).toFixed(2))}"></div>
    <div class="field"><label for="fMonthly">Monthly contribution ($)</label><input id="fMonthly" type="number" inputmode="decimal" step="0.01" min="0" value="${esc((cfg.monthly / 100).toFixed(2))}"></div>
    <div class="field"><label for="fRet">Annual return %</label><input id="fRet" type="number" inputmode="decimal" step="0.01" min="0" value="${esc(cfg.ret)}"></div>
    <button type="button" class="btn" id="fGo">Project</button></div>
    <p class="hint" style="padding-left:4px">Illustration only — not financial advice. Returns are not guaranteed.</p></div>
  <div class="grid2"><div class="card"><h2>30-Year Projection</h2><div class="chart-box tall"><canvas id="chFV" role="img" aria-label="Projected balance"></canvas></div></div>
  <div class="card"><h2>Projection Table</h2><div style="max-height:320px;overflow-y:auto"><table><thead><tr><th class="num">Year</th><th class="num">Balance</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td class="num">${r.year}</td><td class="num">${fmt(r.balance)}</td></tr>`).join("")}</tbody></table></div></div></div>`;
  const p = pal();
  drawChart("chFV", { type: "line", data: { labels: rows.map(r => "Yr " + r.year), datasets: [{ label: "Balance", data: rows.map(r => r.balance / 100), borderColor: p.accent, borderWidth: 2, backgroundColor: vGrad(p.accent, .22, 0), fill: true, pointRadius: 0, pointHoverRadius: 4, tension: .35 }] },
    options: { plugins: { legend: { display: false } }, scales: { y: moneyAxis, x: Object.assign({}, catAxis, { ticks: { maxTicksLimit: 6, maxRotation: 0 } }) } } });
  el.querySelector("#fGo").addEventListener("click", () => {
    const s = parseMoney(el.querySelector("#fStart").value), m = parseMoney(el.querySelector("#fMonthly").value), r = parseFloat(el.querySelector("#fRet").value);
    state.forecastCfg = { start: isFinite(s) && s >= 0 ? toCents(s) : 0, monthly: isFinite(m) && m >= 0 ? toCents(m) : 0, ret: isFinite(r) && r >= 0 ? r : 0 };
    commit();
  });
};

/* ---------- No-spend challenge ---------- */
screens.nospend = function (el) {
  const mi = ui.nsMonth, days = new Date(+Y, mi, 0).getDate();
  let cells = "";
  for (let d = 1; d <= days; d++) {
    const key = ymKey(mi) + "-" + String(d).padStart(2, "0"), hit = !!state.nospend[key];
    cells += `<button type="button" class="nsday ${hit ? "hit" : ""}" data-d="${key}" aria-pressed="${hit}" aria-label="${MONTHS_LONG[mi - 1]} ${d}${hit ? ", no-spend day" : ""}">${hit ? ic("check") : d}</button>`;
  }
  const monthCount = Object.keys(state.nospend).filter(k => k.startsWith(ymKey(mi)) && state.nospend[k]).length;
  const yearCount = Object.keys(state.nospend).filter(k => k.startsWith(Y + "-") && state.nospend[k]).length;
  el.innerHTML = `${monthsBar(mi, "nm")}
    <div class="kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="kpi"><div class="label">No-spend days — ${MONTHS[mi - 1]}</div><div class="value">${monthCount}</div></div>
    <div class="kpi"><div class="label">No-spend days — ${Y}</div><div class="value">${yearCount}</div></div></div>
    <div class="card"><h2>${MONTHS_LONG[mi - 1]} ${Y}</h2><p class="muted" style="margin:-6px 0 14px">Tap each day you spent nothing.</p><div class="nospend-grid">${cells}</div></div>`;
  $$("[data-nm]", el).forEach(b => b.addEventListener("click", () => { ui.nsMonth = +b.dataset.nm; render(); }));
  $$(".nsday", el).forEach(c => c.addEventListener("click", () => {
    const k = c.dataset.d; state.nospend[k] = !state.nospend[k]; if (!state.nospend[k]) delete state.nospend[k]; commit();
  }));
  scrollMonthsIntoView(el);
};

/* ---------- Recurring ---------- */
screens.recurring = function (el) {
  const rec = state.recurring;
  const total = rec.reduce((a, r) => a + monthlyEquivalent(r.amount, r.frequency), 0);
  el.innerHTML = `${rec.length ? `<div class="hero plain"><div class="label">Recurring per month</div><div class="value">${money(total)}</div><div class="meta"><span>${fmt(total * 12)} per year</span><span>${rec.length} item${rec.length === 1 ? "" : "s"}</span></div></div>
    <div class="list">${rec.map((r, i) => `<div class="row-wrap rec"><div class="row" style="padding:0;min-height:0"><span class="grow"><span class="t">${esc(r.name)}</span><span class="s">${esc(r.category)} · ${fmt(r.amount)} ${esc(r.frequency.toLowerCase())}</span></span>
      <span class="grow" style="flex:0 0 auto;text-align:right"><span class="amt">${fmt(monthlyEquivalent(r.amount, r.frequency))}</span><span class="s">per month</span></span>
      <button type="button" class="iconbtn del" data-del="${i}" aria-label="Delete ${esc(r.name)}">${ic("trash")}</button></div>
      ${isPro() || r.auto ? `<div class="rec-auto"><span class="grow s">${r.auto ? (isPro() ? `Adds to Activity · next ${esc(fmtDate(Date.parse(r.next + "T12:00:00")))}${r.account ? " · " + esc(r.account) : ""}` : "Auto-add paused") : "Add to Activity automatically"}</span>${isPro() ? toggleSwitch(`data-auto="${i}"`, !!r.auto, "Auto-add " + r.name) : ""}</div>` : ""}</div>`).join("")}</div>`
    : `<div class="card">${emptyState("repeat", "Nothing recurring yet", "Add rent, subscriptions and other repeating costs to see their monthly total.")}</div>`}
  ${rec.length ? proBanner("recurring", "Add these to Activity automatically", "Keel Pro records each one on its due date.") : ""}
  <div class="group-label">Add Recurring</div><div class="card"><div class="form-grid">
    <div class="field"><label for="rName">Name</label><input id="rName" maxlength="60"></div>
    <div class="field"><label for="rCat">Category</label><select id="rCat">${catOptions("", false)}</select></div>
    <div class="field"><label for="rAmt">Amount ($)</label><input id="rAmt" type="number" inputmode="decimal" step="0.01" min="0"></div>
    <div class="field"><label for="rFreq">Frequency</label><select id="rFreq"><option>Monthly</option><option>Weekly</option><option>Bi-Weekly</option><option>Yearly</option></select></div>
    <button type="button" class="btn" id="rAdd">Add</button></div></div>`;
  $$("[data-del]", el).forEach(b => b.addEventListener("click", async () => {
    if (await ask("This recurring item will be removed.", { title: "Delete Recurring Item?", ok: "Delete", destructive: true })) { rec.splice(+b.dataset.del, 1); commit(); }
  }));
  $$("[data-auto]", el).forEach(cb => cb.addEventListener("change", () => {
    const r = rec[+cb.dataset.auto]; if (!r) return;
    if (cb.checked) { cb.checked = false; if (needPro("recurring")) autoPostSheet(r); }
    else { delete r.auto; delete r.next; delete r.day; delete r.account; commit(); toast("Auto-add turned off."); }
  }));
  el.querySelector("#rAdd").addEventListener("click", () => {
    const n = el.querySelector("#rName").value.trim(), a = parseMoney(el.querySelector("#rAmt").value);
    if (!n || !isFinite(a) || a <= 0) return toast("Please enter a name and a positive amount.");
    rec.push({ name: n, category: el.querySelector("#rCat").value, amount: toCents(a), frequency: el.querySelector("#rFreq").value });
    commit(); toast("Recurring item added.");
  });
};

/* ---------- Bills ---------- */
screens.bills = function (el) {
  const bills = state.bills, mi = ui.billsMonth, mk = ymKey(mi);
  state.billsPaid[mk] = state.billsPaid[mk] || {};
  const paidMap = state.billsPaid[mk];
  const due = bills.reduce((a, b) => a + b.amount, 0), paid = bills.filter(b => paidMap[b.name]).reduce((a, b) => a + b.amount, 0);
  const sorted = bills.map((b, i) => [b, i]).sort((a, b) => a[0].dueDay - b[0].dueDay);
  el.innerHTML = `<div class="seg-wrap">${segmented([["month", "Month"], ["year", "Year Grid"]], ui.billsView, "bv", "Bills view")}</div>
  ${ui.billsView === "month" ? `${monthsBar(mi, "blm")}
    ${bills.length ? `<div class="card"><div class="card-h"><h2>${MONTHS_LONG[mi - 1]}</h2><span class="muted">${fmt(paid)} of ${fmt(due)} paid</span></div><div class="pbar"><div class="ok" style="width:${due ? paid / due * 100 : 0}%"></div></div></div>
    <div class="list">${sorted.map(([b, i]) => `<div class="row"><span class="grow"><span class="t">${esc(b.name)}</span><span class="s">Due on the ${ordinal(b.dueDay)} · ${fmt(b.amount)}</span></span>
      ${toggleSwitch(`data-bpaid="${i}"`, !!paidMap[b.name], "Paid: " + b.name)}<button type="button" class="iconbtn del" data-del="${i}" aria-label="Delete ${esc(b.name)}">${ic("trash")}</button></div>`).join("")}</div>`
      : `<div class="card">${emptyState("calendarCheck", "No bills yet", "Add your regular bills to check them off each month.")}</div>`}`
  : `<div class="card"><h2>Monthly Bills — ${Y}</h2><div class="scroll-x"><table><thead><tr><th>Bill</th><th class="num">Amount</th><th class="num">Due</th>${MONTHS.map(m => '<th style="text-align:center">' + m + "</th>").join("")}</tr></thead><tbody>
    ${bills.map((b, i) => `<tr><td>${esc(b.name)}</td><td class="num">${fmt(b.amount)}</td><td class="num">${b.dueDay}</td>${MONTHS.map((m, j) => {
      const key = ymKey(j + 1); const isPaid = !!(state.billsPaid[key] && state.billsPaid[key][b.name]);
      return `<td style="text-align:center"><input type="checkbox" class="rcheck" data-bp="${key}" data-bi="${i}" ${isPaid ? "checked" : ""} aria-label="${esc(b.name)} paid in ${MONTHS_LONG[j]}"></td>`; }).join("")}</tr>`).join("") ||
      '<tr><td colspan="15" class="muted">No bills yet.</td></tr>'}</tbody></table></div></div>`}
  ${isPro() ? `<div class="group-label">Upcoming Bills on Home</div><div class="card" style="padding:12px">${segmented([["3", "3 days"], ["7", "7 days"], ["14", "14 days"]], String(state.billReminderDays || 7), "brd", "Show bills due within")}</div>
    <p class="group-foot">Unpaid bills due within this window, and any that are overdue, appear on Home.</p>` : bills.length ? proBanner("bills", "See bills due soon on Home", "Keel Pro shows what's coming up so nothing slips.") : ""}
  <div class="group-label">Add Bill</div><div class="card"><div class="form-grid">
    <div class="field"><label for="bName">Name</label><input id="bName" maxlength="60"></div>
    <div class="field"><label for="bAmt">Amount ($)</label><input id="bAmt" type="number" inputmode="decimal" step="0.01" min="0"></div>
    <div class="field"><label for="bDay">Due day (1–31)</label><input id="bDay" type="number" inputmode="numeric" min="1" max="31"></div>
    <button type="button" class="btn" id="bAdd">Add Bill</button></div></div>`;
  $$("[data-bv]", el).forEach(b => b.addEventListener("click", () => { ui.billsView = b.dataset.bv; render(); }));
  $$("[data-brd]", el).forEach(b => b.addEventListener("click", () => { state.billReminderDays = +b.dataset.brd; save(); setSegment(b.parentNode, b.dataset.brd, "brd"); }));
  $$("[data-blm]", el).forEach(b => b.addEventListener("click", () => { ui.billsMonth = +b.dataset.blm; render(); }));
  $$("[data-bpaid]", el).forEach(cb => cb.addEventListener("change", () => { const b = bills[+cb.dataset.bpaid]; if (!b) return; paidMap[b.name] = cb.checked; save(); setTimeout(render, 280); }));
  $$("[data-bp]", el).forEach(cb => cb.addEventListener("change", () => { const b = bills[+cb.dataset.bi]; if (!b) return; state.billsPaid[cb.dataset.bp] = state.billsPaid[cb.dataset.bp] || {}; state.billsPaid[cb.dataset.bp][b.name] = cb.checked; save(); }));
  $$("[data-del]", el).forEach(btn => btn.addEventListener("click", async () => {
    if (await ask("This bill will be removed.", { title: "Delete Bill?", ok: "Delete", destructive: true })) { bills.splice(+btn.dataset.del, 1); commit(); }
  }));
  el.querySelector("#bAdd").addEventListener("click", () => {
    const n = el.querySelector("#bName").value.trim(), a = parseMoney(el.querySelector("#bAmt").value), d = parseInt(el.querySelector("#bDay").value, 10);
    if (!n || !isFinite(a) || a <= 0) return toast("Please enter a name and a positive amount.");
    bills.push({ name: n, amount: toCents(a), dueDay: isFinite(d) ? Math.min(Math.max(d, 1), 31) : 1 });
    commit(); toast("Bill added.");
  });
  scrollMonthsIntoView(el);
};
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"));

/* ---------- Settings ---------- */
screens.settings = function (el) {
  const email = (currentUser && currentUser.email) || "";
  const theme = localStorage.getItem(THEME_KEY) || "system";
  const hasLegacy = !!legacyData();
  const guest = !currentUser;
  const importRow = hasLegacy ? `<button type="button" class="row has-ico" data-action="import-legacy"><span class="ico c-indigo">${ic("download")}</span><span class="grow"><span class="t">Import From This Device</span><span class="s">Budget saved by the previous version</span></span>${ic("chevR", 'class="chev"')}</button>` : "";
  const accountGroup = guest ? `
  <div class="group-label" style="margin-top:0">Account</div><div class="list">
    ${sb ? `<button type="button" class="row has-ico" data-action="signin"><span class="ico c-blue">${ic("person")}</span><span class="grow"><span class="t">Sign In or Create Account</span><span class="s">Using ${esc(APP_NAME)} as a guest</span></span>${ic("chevR", 'class="chev"')}</button>`
      : `<div class="row has-ico"><span class="ico c-gray">${ic("person")}</span><span class="grow"><span class="t">Guest</span><span class="s">Accounts aren't available in this copy of the app</span></span></div>`}
    ${importRow}</div>
  <p class="group-foot">${sb ? "Sign in to back up and sync your budget across devices." : "Your budget is saved on this device only."}</p>
` : `
  <div class="group-label" style="margin-top:0">Account</div><div class="list">
    <div class="row has-ico"><span class="ico c-blue">${ic("person")}</span><span class="grow"><span class="t">${esc(email)}</span><span class="s">Signed in</span></span></div>
    <button type="button" class="row has-ico" data-action="change-password"><span class="ico c-gray">${ic("key")}</span><span class="grow t">Change Password</span>${ic("chevR", 'class="chev"')}</button>
    <button type="button" class="row has-ico" data-action="signout"><span class="ico c-orange">${ic("signout")}</span><span class="grow t">Sign Out</span>${ic("chevR", 'class="chev"')}</button></div>

  <div class="group-label">Sync</div><div class="list">
    <div class="row has-ico"><span class="ico c-teal">${ic("arrowsync")}</span><span class="grow"><span class="t">Cloud Sync</span><span class="s" id="syncStatusText">${esc(({ saved: "Saved", syncing: "Syncing", offline: "Offline", error: "Not synced" })[Sync.status] || "Saved")}</span></span>
      <button type="button" class="btn small tinted" data-action="sync-now">Sync Now</button></div>
    ${importRow}
  </div><p class="group-foot">Changes save on this device instantly and sync to your account in the background — including after you've been offline.</p>
`;
  el.innerHTML = `${accountGroup}
  <div class="group-label">Appearance</div><div class="card" style="padding:12px">${segmented([["system", "Automatic"], ["light", "Light"], ["dark", "Dark"]], theme, "theme", "Appearance")}${palettePicker()}</div>
  ${proVisible() || Lock.enabled() ? `<div class="group-label">Security</div><div class="list"><button type="button" class="row has-ico" data-action="app-lock"><span class="ico">${ic("lock")}</span><span class="grow"><span class="t">App Lock</span><span class="s">${Lock.enabled() ? "Passcode required on this device" : "Protect Keel with a passcode"}</span></span>${Lock.enabled() ? '<span class="v">On</span>' : proTag()}${ic("chevR", 'class="chev"')}</button></div>` : ""}

  <div class="group-label">Expense Categories</div><div class="list">${state.categories.map((c, i) => `<div class="row"><span class="grow t">${esc(c.name)}</span>
      <label class="sr-only" for="ct${i}">Type for ${esc(c.name)}</label><select id="ct${i}" data-ci="${i}" style="width:130px;min-height:36px;font-size:15px">${["Needs", "Wants", "Savings"].map(t => opt(t, t, c.type === t)).join("")}</select>
      <button type="button" class="iconbtn del" data-cdel="${i}" aria-label="Delete ${esc(c.name)}">${ic("trash")}</button></div>`).join("") || '<div class="row muted">No categories.</div>'}</div>
  <div class="card"><div class="form-grid"><div class="field"><label for="ncName">New category</label><input id="ncName" maxlength="60"></div>
    <div class="field"><label for="ncType">Type</label><select id="ncType"><option>Needs</option><option>Wants</option><option>Savings</option></select></div>
    <button type="button" class="btn" id="ncAdd">Add</button></div></div>
  ${!isPro() && proVisible() ? `<p class="group-foot" style="margin:-8px 6px 0">${Math.min(customCategoryCount(), FREE_LIMITS.categories)} of ${FREE_LIMITS.categories} custom categories included with Keel${canSell() ? " · unlimited with Keel Pro" : ""}.</p>` : ""}

  <div class="group-label">Income Categories</div><div class="list">${state.incomeCategories.map((c, i) => `<div class="row"><span class="grow t">${esc(c.name)}</span><button type="button" class="iconbtn del" data-idel="${i}" aria-label="Delete ${esc(c.name)}">${ic("trash")}</button></div>`).join("") || '<div class="row muted">No income categories.</div>'}</div>
  <div class="card"><div class="form-grid"><div class="field"><label for="niName">New income category</label><input id="niName" maxlength="60"></div><button type="button" class="btn" id="niAdd">Add</button></div></div>

  <div class="group-label">Accounts & Starting Balances</div><div class="list">${state.accounts.map((a, i) => `<div class="row"><span class="grow t">${esc(a.name)}</span>
      <label class="sr-only" for="ab${i}">Starting balance for ${esc(a.name)}</label><input id="ab${i}" class="inline" type="number" inputmode="decimal" step="0.01" data-ai="${i}" value="${esc((a.starting / 100).toFixed(2))}">
      <button type="button" class="iconbtn del" data-adel="${i}" aria-label="Delete ${esc(a.name)}">${ic("trash")}</button></div>`).join("") || '<div class="row muted">No accounts.</div>'}</div>
  <div class="card"><div class="form-grid"><div class="field"><label for="naName">New account</label><input id="naName" maxlength="60"></div>
    <div class="field"><label for="naBal">Starting balance ($)</label><input id="naBal" type="number" inputmode="decimal" step="0.01"></div><button type="button" class="btn" id="naAdd">Add</button></div></div>

  <div class="group-label">Backup & Restore</div><div class="card">
    <p class="muted" style="margin-bottom:10px">${guest ? "Your budget is saved only on this device." : "Your budget syncs to your account automatically."} You can also keep your own copy: create a backup and save the text somewhere safe, or paste one here to restore it.</p>
    <label class="sr-only" for="bkText">Backup text</label><textarea id="bkText" placeholder="Backup text appears here. Paste a backup here to restore."></textarea>
    <div class="flexrow mt"><button type="button" class="btn" id="bkMake">Create Backup</button><button type="button" class="btn tinted" id="bkCopy">Copy</button><button type="button" class="btn tinted" id="bkRestore">Restore</button></div></div>

  <div class="group-label">Help & Legal</div><div class="list">
    <a class="row" href="support.html"><span class="grow t">Help & Support</span>${ic("chevR", 'class="chev"')}</a>
    <a class="row" href="privacy.html"><span class="grow t">Privacy Policy</span>${ic("chevR", 'class="chev"')}</a>
    <a class="row" href="terms.html"><span class="grow t">Terms of Use</span>${ic("chevR", 'class="chev"')}</a>
    <a class="row" href="security.html"><span class="grow t">Security</span>${ic("chevR", 'class="chev"')}</a>
    <a class="row" href="mailto:${CONTACT_EMAIL}"><span class="grow t">Contact Us</span><span class="v">${CONTACT_EMAIL}</span></a></div>

  <div class="group-label">Danger Zone</div><div class="list">
    ${state.hasSample ? `<button type="button" class="row danger" data-action="clear-sample">Clear Sample Data</button>` : ""}
    <button type="button" class="row danger" id="resetAll">Erase All Budget Data</button>
    ${guest ? "" : `<button type="button" class="row danger" data-action="delete-account">Delete Account…</button>`}</div>
  <p class="group-foot">${guest ? "Erasing removes the budget saved on this device." : "Erasing budget data keeps your account. Deleting your account permanently removes your account and everything stored with it."}</p>
  <img class="about-ico" src="apple-touch-icon.png" alt="" width="56" height="56"><p class="group-foot" style="text-align:center;margin-top:8px">${esc(APP_NAME)} · Version ${APP_RELEASE} (${esc(CFG.APP_VERSION || "dev")})<br>Operated by ${OPERATOR}</p>`;

  $$("[data-theme]", el).forEach(b => b.addEventListener("click", () => { setTheme(b.dataset.theme); setSegment(b.parentNode, b.dataset.theme, "theme"); setTimeout(render, 250); }));
  $$("[data-palette]", el).forEach(b => b.addEventListener("click", () => { setPalette(b.dataset.palette); setTimeout(render, 120); }));
  $$("[data-ci]", el).forEach(s => s.addEventListener("change", () => { state.categories[+s.dataset.ci].type = s.value; commit(); }));
  $$("[data-cdel]", el).forEach(b => b.addEventListener("click", async () => {
    const c = state.categories[+b.dataset.cdel];
    if (state.transactions.some(t => t.category === c.name)) return toast("Can't delete: some transactions use this category.");
    if (await ask(`Delete the category “${c.name}”?`, { title: "Delete Category?", ok: "Delete", destructive: true })) { state.categories.splice(+b.dataset.cdel, 1); commit(); }
  }));
  $$("[data-idel]", el).forEach(b => b.addEventListener("click", async () => {
    const c = state.incomeCategories[+b.dataset.idel];
    if (state.transactions.some(t => t.category === c.name)) return toast("Can't delete: some transactions use this category.");
    if (await ask(`Delete the income category “${c.name}”?`, { title: "Delete Category?", ok: "Delete", destructive: true })) { state.incomeCategories.splice(+b.dataset.idel, 1); commit(); }
  }));
  $$("[data-ai]", el).forEach(inp => inp.addEventListener("change", () => { const v = parseMoney(inp.value); if (isFinite(v)) { state.accounts[+inp.dataset.ai].starting = toCents(v); save(); } }));
  $$("[data-adel]", el).forEach(b => b.addEventListener("click", async () => {
    const a = state.accounts[+b.dataset.adel];
    if (state.transactions.some(t => t.account === a.name)) return toast("Can't delete: some transactions use this account.");
    if (await ask(`Delete the account “${a.name}”?`, { title: "Delete Account?", ok: "Delete", destructive: true })) { state.accounts.splice(+b.dataset.adel, 1); commit(); }
  }));
  el.querySelector("#ncAdd").addEventListener("click", () => {
    const n = el.querySelector("#ncName").value.trim();
    if (!n) return toast("Enter a category name.");
    if (state.categories.some(c => c.name === n) || state.incomeCategories.some(c => c.name === n)) return toast("That category already exists.");
    if (!isPro() && customCategoryCount() >= FREE_LIMITS.categories && !needPro("categories", `You've reached the ${FREE_LIMITS.categories} custom categories included with Keel.`)) return;
    state.categories.push({ name: n, type: el.querySelector("#ncType").value }); commit();
  });
  el.querySelector("#niAdd").addEventListener("click", () => {
    const n = el.querySelector("#niName").value.trim();
    if (!n) return toast("Enter a category name.");
    if (state.incomeCategories.some(c => c.name === n) || state.categories.some(c => c.name === n)) return toast("That category already exists.");
    if (!isPro() && customCategoryCount() >= FREE_LIMITS.categories && !needPro("categories", `You've reached the ${FREE_LIMITS.categories} custom categories included with Keel.`)) return;
    state.incomeCategories.push({ name: n }); commit();
  });
  el.querySelector("#naAdd").addEventListener("click", () => {
    const n = el.querySelector("#naName").value.trim(), v = parseMoney(el.querySelector("#naBal").value);
    if (!n) return toast("Enter an account name.");
    if (state.accounts.some(a => a.name === n)) return toast("That account already exists.");
    state.accounts.push({ name: n, starting: isFinite(v) ? toCents(v) : 0 }); commit();
  });
  const bk = el.querySelector("#bkText");
  el.querySelector("#bkMake").addEventListener("click", () => { bk.value = JSON.stringify(state); bk.focus(); bk.select(); toast("Backup created. Tap Copy and keep it somewhere safe."); });
  el.querySelector("#bkCopy").addEventListener("click", () => {
    if (!bk.value) bk.value = JSON.stringify(state);
    bk.focus(); bk.select();
    const fallback = () => { try { document.execCommand("copy"); toast("Copied."); } catch (e) { toast("Select the text and copy it manually."); } };
    try { navigator.clipboard.writeText(bk.value).then(() => toast("Copied."), fallback); } catch (e) { fallback(); }
  });
  el.querySelector("#bkRestore").addEventListener("click", async () => {
    let d; try { d = JSON.parse(bk.value); } catch (e) { return toast("That doesn't look like a valid backup."); }
    if (!d || typeof d !== "object" || !Array.isArray(d.transactions) || !Array.isArray(d.categories)) return toast("That doesn't look like a valid backup.");
    if (!(await ask(`All current budget data will be replaced with this backup${currentUser ? ", on every device" : ""}.`, { title: "Restore Backup?", ok: "Restore", destructive: true }))) return;
    state = normalize(d); commit(); toast("Backup restored.");
  });
  el.querySelector("#resetAll").addEventListener("click", async () => {
    if (!(await ask(currentUser ? "Every category, account, transaction and setting in your budget will be erased on all devices. Your account stays open." : "Every category, account, transaction and setting in your budget will be erased from this device.", { title: "Erase All Budget Data?", ok: "Erase", destructive: true }))) return;
    state = freshState(); state.hasSample = false; state.transactions = [];
    save(); go("dashboard"); render(); toast("Budget data erased.");
  });
};

async function clearSampleData() {
  if (!(await ask("Sample transactions will be removed. Categories, accounts and other planning data stay.", { title: "Clear Sample Data?", ok: "Clear", destructive: true }))) return;
  state.transactions = state.transactions.filter(t => !SAMPLE_TXNS.some(s => s.date === t.date && s.description === t.description && s.amount === t.amount && s.category === t.category));
  state.hasSample = false;
  commit();
  toast("Sample data cleared.");
}

/* ================= 8. ACCOUNT: AUTH SCREENS, PASSWORDS, SIGN OUT, DELETE ================= */
let authNotice = null;          // {type:'error'|'ok'|'info', text}
let recoveryMode = /(^|[#&])type=recovery(&|$)/.test(location.hash);
let pendingEmail = "";

function friendlyError(e) {
  const code = String((e && (e.code || e.error_code)) || "");
  const msg = String((e && (e.message || e.error_description)) || e || "");
  const both = code + " " + msg;
  if (isNetErr(e) && !/rate/i.test(both)) return "You appear to be offline. Check your connection and try again.";
  if (code === "invalid_credentials" || /Invalid login credentials/i.test(msg)) return "That email and password don't match. Try again or reset your password.";
  if (code === "email_not_confirmed" || /Email not confirmed/i.test(msg)) return "Please confirm your email first — check your inbox for the confirmation link.";
  if (code === "user_already_exists" || code === "email_exists" || /already (been )?registered/i.test(msg)) return "An account with this email already exists. Sign in instead.";
  if (code === "weak_password" || /pwned|leaked|weak/i.test(msg)) return "Please choose a stronger password. This one is too easy to guess or has appeared in a known data breach.";
  if (code === "same_password" || /different from the old/i.test(msg)) return "Your new password must be different from your current one.";
  if (/rate.?limit|too many|429/i.test(both)) return "Too many attempts. Please wait a minute and try again.";
  if (code === "email_address_invalid" || /invalid.*email|Unable to validate email/i.test(msg)) return "Please enter a valid email address.";
  if (code === "signup_disabled") return "New sign-ups are currently closed.";
  if (/otp_expired|expired/i.test(both)) return "This link has expired. Please request a new one.";
  if (code === "reauthentication_needed") return "For your security, please sign out and sign back in, then try again.";
  if (code === "session_not_found" || /session/i.test(msg)) return "Your session has ended. Please sign in again.";
  return msg ? msg.replace(/^Auth\w*Error:\s*/, "") : "Something went wrong. Please try again.";
}
function passwordField(id, label, autocomplete, placeholder) {
  return `<div class="f"><label for="${id}">${esc(label)}</label><input id="${id}" type="password" autocomplete="${autocomplete}" placeholder="${esc(placeholder)}" required minlength="${MIN_PASSWORD}">
    <button type="button" class="iconbtn reveal" data-reveal="${id}" aria-label="Show password">${ic("eye")}</button></div>`;
}
function noticeHTML(n) {
  if (!n) return "";
  const icon = n.type === "error" ? "alert" : n.type === "ok" ? "checkCircle" : "info";
  return `<div class="notice ${n.type}" role="${n.type === "error" ? "alert" : "status"}">${ic(icon)}<div>${esc(n.text)}${n.resend ? `<br><button type="button" class="linkbtn" data-action="resend" style="min-height:32px;padding:0">Resend confirmation email</button>` : ""}</div></div>`;
}
const authFooter = () => `<footer class="auth-foot"><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><a href="security.html">Security</a><a href="support.html">Support</a>
  <div class="copy">© ${new Date().getFullYear()} ${OPERATOR} · <a href="mailto:${CONTACT_EMAIL}" style="display:inline;color:inherit">${CONTACT_EMAIL}</a></div></footer>`;

function showAuth(view = "signin") {
  appShown = false;
  closeAllSheets();
  $("#boot").hidden = true;
  $("#app").hidden = true;
  const a = $("#auth");
  a.hidden = false;
  document.title = APP_NAME;
  const head = (title, sub) => `<div class="auth-head"><img class="app-mark" src="apple-touch-icon.png" alt="" width="76" height="76"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</div>`;
  const n = authNotice; authNotice = null;
  let html = "";
  if (view === "setup") {
    html = head(APP_NAME, "Almost ready") + noticeHTML({ type: "info", text: "This copy of the app isn't connected to its database yet. The site owner needs to set SUPABASE_URL and SUPABASE_ANON_KEY and redeploy (see README)." });
  } else if (view === "signin" || view === "signup") {
    const up = view === "signup";
    html = head(APP_NAME, up ? "Create an account to back up your budget and sync it across devices." : "Sign in to back up and sync your budget.") +
      segmented([["signin", "Sign In"], ["signup", "Create Account"]], view, "authview", "Account") +
      `<form id="authForm" novalidate>${noticeHTML(n)}
        <div class="fieldset"><div class="f"><label for="aEmail">Email</label><input id="aEmail" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com" required value="${esc(pendingEmail)}"></div>
        ${passwordField("aPass", "Password", up ? "new-password" : "current-password", up ? `At least ${MIN_PASSWORD} characters` : "Required")}
        ${up ? passwordField("aPass2", "Confirm", "new-password", "Repeat password") : ""}</div>
        ${up ? `<p class="hint">Use ${MIN_PASSWORD}+ characters. A passphrase of a few unrelated words works well.</p>` : ""}
        <div class="notice error" id="authErr" hidden></div>
        <button type="submit" class="btn block" id="authSubmit">${up ? "Create Account" : "Sign In"}</button>
        ${up ? `<p class="note">By creating an account you agree to the <a href="terms.html">Terms of Use</a> and <a href="privacy.html">Privacy Policy</a>.</p>`
          : `<div class="alt"><button type="button" class="linkbtn" data-authview="forgot">Forgot password?</button></div>`}
      </form>`;
  } else if (view === "forgot") {
    html = head("Reset Password", "Enter your account email and we'll send you a link to set a new password.") +
      `<form id="authForm" novalidate>${noticeHTML(n)}<div class="fieldset"><div class="f"><label for="aEmail">Email</label><input id="aEmail" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com" required value="${esc(pendingEmail)}"></div></div>
        <div class="notice error" id="authErr" hidden></div><button type="submit" class="btn block" id="authSubmit">Send Reset Link</button>
        <div class="alt"><button type="button" class="linkbtn" data-authview="signin">${ic("chevL", 'style="width:18px;height:18px"')}Back to Sign In</button></div></form>`;
  } else if (view === "check") {
    html = `<div class="auth-head"><div class="big-icon">${ic("envelope")}</div><h1>Check Your Inbox</h1><p>We sent a confirmation link to<br><b>${esc(pendingEmail)}</b></p></div>
      <div class="stack">${noticeHTML(n)}<p class="note">Tap the link in the email to activate your account. It may take a minute to arrive — check your spam folder too. The link opens ${esc(APP_NAME)} and signs you in.</p>
      <button type="button" class="btn block tinted" data-action="resend" id="resendBtn">Resend Email</button>
      <button type="button" class="btn block" data-authview="signin">Back to Sign In</button></div>`;
  } else if (view === "recovery") {
    html = head("Set a New Password", "Choose a new password for your account.") +
      `<form id="authForm" novalidate>${noticeHTML(n)}<div class="fieldset">${passwordField("aPass", "New", "new-password", `At least ${MIN_PASSWORD} characters`)}${passwordField("aPass2", "Confirm", "new-password", "Repeat password")}</div>
      <div class="notice error" id="authErr" hidden></div><button type="submit" class="btn block" id="authSubmit">Save Password</button></form>`;
  }
  // Opened from the app (guest mode): offer a way back. The recovery screen has none — a new password is required.
  const cancel = guestMode && state && view !== "recovery" && view !== "setup"
    ? `<div class="auth-nav"><button type="button" class="linkbtn" data-action="auth-cancel">${ic("chevL", 'style="width:20px;height:20px"')}Cancel</button></div>` : "";
  a.innerHTML = `${cancel}<div class="auth-card">${html}</div>${authFooter()}`;
  a.dataset.view = view;
  layoutSegments(a);
  bindAuth(a, view);
}

function bindAuth(root, view) {
  $$("[data-authview]", root).forEach(b => b.addEventListener("click", () => {
    const em = root.querySelector("#aEmail"); if (em) pendingEmail = em.value.trim();
    showAuth(b.dataset.authview);
  }));
  const form = root.querySelector("#authForm");
  if (!form) return;
  const err = root.querySelector("#authErr"), submit = root.querySelector("#authSubmit");
  const label = submit.textContent;
  const fail = m => { err.innerHTML = ic("alert") + `<div>${esc(m)}</div>`; err.hidden = false; setBusy(submit, false, label); };
  form.addEventListener("submit", async e => {
    e.preventDefault();
    err.hidden = true;
    const email = (root.querySelector("#aEmail") || {}).value, pass = (root.querySelector("#aPass") || {}).value || "", pass2 = (root.querySelector("#aPass2") || {}).value;
    if (view !== "recovery") { pendingEmail = String(email || "").trim(); if (!isEmail(pendingEmail)) return fail("Please enter a valid email address."); }
    if (view === "signin" && !pass) return fail("Please enter your password.");
    if ((view === "signup" || view === "recovery") && pass.length < MIN_PASSWORD) return fail(`Passwords need at least ${MIN_PASSWORD} characters.`);
    if ((view === "signup" || view === "recovery") && pass !== pass2) return fail("Those passwords don't match.");
    setBusy(submit, true);
    try {
      if (view === "signin") {
        const { error } = await sb.auth.signInWithPassword({ email: pendingEmail, password: pass });
        if (error) {
          if (error.code === "email_not_confirmed" || /not confirmed/i.test(error.message)) { authNotice = { type: "error", text: friendlyError(error), resend: true }; return showAuth("signin"); }
          return fail(friendlyError(error));
        }
        // onAuthStateChange(SIGNED_IN) takes over
      } else if (view === "signup") {
        const { data, error } = await sb.auth.signUp({ email: pendingEmail, password: pass, options: { emailRedirectTo: location.origin + "/" } });
        if (error) return fail(friendlyError(error));
        if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          authNotice = { type: "error", text: "An account with this email already exists. Sign in, or reset your password if you've forgotten it." };
          return showAuth("signin");
        }
        if (!data.session) { showAuth("check"); }
        // with confirmations disabled a session arrives and SIGNED_IN boots the app
      } else if (view === "forgot") {
        const { error } = await sb.auth.resetPasswordForEmail(pendingEmail, { redirectTo: location.origin + "/" });
        if (error) return fail(friendlyError(error));
        authNotice = { type: "ok", text: `If an account exists for ${pendingEmail}, a reset link is on its way. Open it on this device to choose a new password.` };
        showAuth("forgot");
      } else if (view === "recovery") {
        const { error } = await sb.auth.updateUser({ password: pass });
        if (error) return fail(friendlyError(error));
        recoveryMode = false;
        history.replaceState(null, "", location.pathname + "#/dashboard");
        toast("Password updated. You're signed in.");
        const { data } = await sb.auth.getSession();
        if (data && data.session) { currentUser = null; await bootUser(data.session.user); } else showAuth("signin");
      }
    } catch (ex) { fail(friendlyError(ex)); }
  });
}
let resendCooldown = 0;
async function resendConfirmation() {
  if (!pendingEmail) return showAuth("signin");
  if (Date.now() < resendCooldown) return toast("Please wait a moment before resending.");
  resendCooldown = Date.now() + 60000;
  const { error } = await sb.auth.resend({ type: "signup", email: pendingEmail, options: { emailRedirectTo: location.origin + "/" } });
  toast(error ? friendlyError(error) : "Confirmation email sent to " + pendingEmail + ".");
}

function changePasswordSheet() {
  openSheet({
    title: "Change Password",
    body: `<form id="cpForm" class="stack" novalidate><div class="fieldset">${passwordField("cpCur", "Current", "current-password", "Required")}${passwordField("cpNew", "New", "new-password", `${MIN_PASSWORD}+ characters`)}${passwordField("cpNew2", "Confirm", "new-password", "Repeat new password")}</div>
      <div class="notice error" id="cpErr" hidden></div><button type="submit" class="btn block" id="cpGo">Update Password</button>
      <p class="note muted" style="text-align:center">Forgot your current password? Sign out and use “Forgot password?”.</p></form>`,
    onMount(sheet, close) {
      const err = sheet.querySelector("#cpErr"), go = sheet.querySelector("#cpGo");
      const fail = m => { err.innerHTML = ic("alert") + `<div>${esc(m)}</div>`; err.hidden = false; setBusy(go, false, "Update Password"); };
      sheet.querySelector("#cpForm").addEventListener("submit", async e => {
        e.preventDefault(); err.hidden = true;
        const cur = sheet.querySelector("#cpCur").value, nw = sheet.querySelector("#cpNew").value, nw2 = sheet.querySelector("#cpNew2").value;
        if (!cur) return fail("Please enter your current password.");
        if (nw.length < MIN_PASSWORD) return fail(`Your new password needs at least ${MIN_PASSWORD} characters.`);
        if (nw !== nw2) return fail("The new passwords don't match.");
        if (nw === cur) return fail("Your new password must be different from your current one.");
        setBusy(go, true);
        try {
          const { error: e1 } = await sb.auth.signInWithPassword({ email: currentUser.email, password: cur }); // re-verify identity
          if (e1) return fail(e1.code === "invalid_credentials" || /Invalid login/i.test(e1.message) ? "Your current password is incorrect." : friendlyError(e1));
          const { error } = await sb.auth.updateUser({ password: nw });
          if (error) return fail(friendlyError(error));
          close(true); toast("Password updated.");
        } catch (ex) { fail(friendlyError(ex)); }
      });
    }
  });
}

async function signOut() {
  if (!currentUser) return;
  if (guestMerge) {
    // Signed in from guest mode but the guest budget hasn't reached the account yet (offline): keep it on this device.
    if (!(await ask("Your budget from this device hasn't been saved to your account yet. If you sign out, it stays on this device as a guest budget.", { title: "Sign Out?", ok: "Sign Out" }))) return;
    const uid0 = currentUser && currentUser.id;
    if (!uid0) return;
    teardownUser();
    clearUserData(uid0);
    try { await sb.auth.signOut({ scope: "local" }); } catch (e) { /* ignore */ }
    startGuest();
    return;
  }
  if (meta.dirty) await Sync.push();
  if (meta.dirty) {
    const ok = await ask("Some changes haven't synced yet because you're offline. If you sign out now they will be lost.", { title: "Sign Out Anyway?", ok: "Sign Out", destructive: true });
    if (!ok) return;
  } else if (!(await ask("Your budget stays safe in your account. Sign back in any time to see it. This device will start a new, empty guest budget.", { title: "Sign Out?", ok: "Sign Out" }))) return;
  const uid = currentUser && currentUser.id;
  if (!uid) return;
  teardownUser();           // stop syncing first so nothing is pushed mid sign-out
  clearUserData(uid);       // shared-device privacy: no budget left behind after sign-out
  try { await sb.auth.signOut({ scope: "local" }); } catch (e) { /* local sign-out still clears the session */ }
  clearGuestData();
  Lock.clear();
  startGuest({ blank: true });
  toast("Signed out. Your budget is safe in your account.");
}

function deleteAccountSheet() {
  openSheet({
    title: "Delete Account",
    body: `<div class="big-icon" style="background:color-mix(in srgb,var(--red) 14%,transparent);color:var(--red)">${ic("trash")}</div>
      <p class="msg" style="text-align:center">This permanently deletes your ${esc(APP_NAME)} account (${esc(currentUser.email || "")}) and all budget data stored with it, on every device. This can't be undone.</p>
      ${isPro() && Pro.info && !Pro.info.cancelAt ? `<div class="notice info" style="margin-bottom:14px">${ic("info")}<div>Deleting your account doesn't cancel your Keel Pro subscription.${canSell() ? ` Cancel it first in <button type="button" class="linkbtn" id="delManage" style="min-height:0;padding:0">Manage Subscription</button>.` : ""}</div></div>` : ""}
      <div class="field"><label for="delConfirm">Type DELETE to confirm</label><input id="delConfirm" class="confirm-input" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="DELETE" data-autofocus></div>
      <div class="notice error mt" id="delErr" hidden></div>
      <div class="sheet-actions"><button type="button" class="btn block destructive" id="delGo" disabled>Delete Account</button><button type="button" class="btn block gray" data-close>Cancel</button></div>`,
    onMount(sheet, close) {
      const inp = sheet.querySelector("#delConfirm"), btn = sheet.querySelector("#delGo"), err = sheet.querySelector("#delErr");
      inp.addEventListener("input", () => { btn.disabled = inp.value.trim() !== "DELETE"; });
      const dm = sheet.querySelector("#delManage"); if (dm) dm.addEventListener("click", () => openPortal());
      btn.addEventListener("click", async () => {
        if (inp.value.trim() !== "DELETE") return;
        err.hidden = true;
        if (!navigator.onLine) { err.innerHTML = ic("alert") + "<div>You need to be online to delete your account.</div>"; err.hidden = false; return; }
        setBusy(btn, true);
        const uid = currentUser.id;
        const { error } = await sb.rpc("delete_user");
        if (error) { setBusy(btn, false, "Delete Account"); err.innerHTML = ic("alert") + `<div>${esc(friendlyError(error))}</div>`; err.hidden = false; return; }
        Sync.stop(); meta.dirty = false;
        clearUserData(uid);
        try { localStorage.removeItem(LEGACY_KEY); } catch (e) { /* ignore */ }
        close(true);
        teardownUser();
        try { await sb.auth.signOut({ scope: "local" }); } catch (e) { /* user no longer exists */ }
        clearGuestData();
        Lock.clear();
        startGuest({ blank: true });
        toast("Your account and all of its data have been permanently deleted.");
      });
    }
  });
}

async function maybeOfferImport(remoteHasData) {
  const id = activeId();
  if (!id || !legacyData() || guestMerge) return;
  const k = importAskedKey(id);
  if (localStorage.getItem(k)) return;
  try { localStorage.setItem(k, "1"); } catch (e) { /* ignore */ }
  offerImport(remoteHasData);
}
async function offerImport(remoteHasData) {
  const leg = legacyData();
  if (!leg) return toast("No budget from the previous version was found on this device.");
  const n = leg.transactions.length;
  const signedIn = !!currentUser;
  const replaces = signedIn ? remoteHasData : !isBudgetEmpty(state);
  const ok = await ask(`We found a budget saved on this device by the previous version (${n} transaction${n === 1 ? "" : "s"}). ` +
    (signedIn ? "Import it into your account so it syncs everywhere?" : "Import it so you can keep using it here?") +
    (replaces ? (signedIn ? " This replaces the budget currently in your account." : " This replaces the budget currently on this device.") : ""),
    { title: "Import Your Existing Budget?", ok: "Import", cancel: "Not Now" });
  if (!ok || !activeId()) return;
  state = normalize(leg);
  commit();
  try { localStorage.removeItem(LEGACY_KEY); } catch (e) { /* ignore */ }
  toast(signedIn ? "Imported. Syncing to your account…" : "Imported.");
}

function teardownUser() {
  Sync.stop();
  currentUser = null; guestMode = false; guestMerge = null; state = null; meta = { updatedAt: 0, remoteAt: 0, dirty: false };
  Pro.clear(); applyTheme();
  appShown = false; lastRendered = null;
  Object.keys(charts).forEach(k => { charts[k].destroy(); delete charts[k]; });
  closeAllSheets();
  const c = $("#content"); if (c) c.innerHTML = "";
}
function showApp() {
  $("#boot").hidden = true;
  $("#auth").hidden = true;
  $("#app").hidden = false;
  buildNav();
  const em = $("#sbEmail"); if (em) em.textContent = currentUser ? (currentUser.email || "") : "Guest · saved on this device";
  const ab = $("#sbAccountBtn");
  if (ab) { ab.dataset.action = currentUser ? "signout" : "signin"; ab.textContent = currentUser ? "Sign Out" : "Sign In"; ab.hidden = !currentUser && !sb; }
  const pill = $("#syncPill"); if (pill) pill.hidden = !currentUser; // guests have nothing to sync
  const wasShown = appShown;
  appShown = true;
  if (!wasShown) { route = routeFromHash() || "dashboard"; lastRendered = null; }
  render();
}

/** Run without an account: the full app, with the budget kept only on this device (never synced). */
function startGuest({ blank = false } = {}) {
  if (currentUser || state) teardownUser();
  guestMode = true;
  const local = blank ? null : readCache(GUEST_ID);
  if (local) { state = normalize(local.data); meta = { updatedAt: local.meta.updatedAt, remoteAt: 0, dirty: false }; }
  else { state = blank ? blankState() : freshState(); meta = { updatedAt: 0, remoteAt: 0, dirty: false }; writeCache(); }
  showApp();
  // An email link that failed (expired / invalid) left a message: show it on the sign-in screen, with Cancel back to the app.
  if (authNotice && sb) { showAuth("signin"); return; }
  maybeOfferImport(false);
}
/** Open the sign-in / create-account screens from the app (guest mode). */
function openAuthFromApp(view = "signin") {
  if (!sb) return toast("Accounts aren't available in this copy of the app.");
  closeAllSheets();
  showAuth(view);
  window.scrollTo(0, 0);
}

/**
 * First sign-in from guest mode: move the guest budget into the account.
 *  - account has no budget yet → the guest budget becomes the account's budget (then pushed)
 *  - both have data → ask which one to keep
 * The guest cache is cleared once the account's local copy holds the result.
 */
async function mergeGuest(row) {
  const g = guestMerge;
  if (!g || g.busy || !currentUser) return;
  g.busy = true;
  const uid = currentUser.id;
  const device = g.live ? normalize(state) : normalize(g.data);
  const rAt = row ? Date.parse(row.updated_at) || 0 : 0;
  let useDevice = true;
  if (row && !isBudgetEmpty(row.data)) {
    const choice = await choose("This account already has a budget saved in the cloud. Which one do you want to keep? The other one will be replaced.", {
      title: "Keep Which Budget?",
      actions: [{ id: "cloud", label: "Keep Budget in Account" }, { id: "device", label: "Use This Device's Budget", style: "gray" }]
    });
    if (!currentUser || currentUser.id !== uid || guestMerge !== g) return;
    useDevice = choice === "device";
  }
  guestMerge = null;
  if (useDevice) {
    state = device;
    meta = { updatedAt: Math.max(Date.now(), rAt + 1), remoteAt: rAt, dirty: true };
    writeCache();
    clearGuestData();
    if (appShown) requestRender(); else showApp();
    toast(row ? "This device's budget will replace the one in your account." : "Your budget is now saved to your account.");
    Sync.push();
  } else {
    adoptRemote(row, false);
    clearGuestData();
    if (appShown) requestRender(); else showApp();
    if (!meta.dirty) Sync.setStatus("saved");
    toast("Kept the budget from your account.");
  }
}

async function bootUser(user) {
  guestMode = false;
  currentUser = user;
  Pro.load(user.id); applyTheme();
  const local = readCache(user.id);
  const guest = guestBudgetToMove();
  guestMerge = guest ? { data: guest.data, live: !local, busy: false } : null;
  let shown = false;
  if (local) { state = normalize(local.data); meta = local.meta; }
  else if (guest) { state = normalize(guest.data); meta = { updatedAt: 0, remoteAt: 0, dirty: false }; } // shown while we check the account
  if (local || guest) { showApp(); shown = true; Sync.setStatus(navigator.onLine ? "syncing" : "offline"); }
  let row = null, fetched = false;
  try { row = await Sync.fetchRow(); fetched = true; }
  catch (e) { Sync.setStatus(isNetErr(e) ? "offline" : "error"); }
  if (!currentUser || currentUser.id !== user.id) return; // signed out meanwhile
  if (guestMerge) {
    if (fetched) await mergeGuest(row);   // otherwise Sync resolves it once the server is reachable
    if (!currentUser || currentUser.id !== user.id) return;
  } else if (!shown) {
    if (row) adoptRemote(row, false);
    else { state = freshState(); meta = { updatedAt: 0, remoteAt: 0, dirty: false }; writeCache(); }
    showApp();
  } else if (fetched) reconcile(row, true);
  if (fetched && !meta.dirty) Sync.setStatus("saved");
  Sync.lastPull = Date.now();
  Sync.start();
  if (fetched && !guestMerge) maybeOfferImport(!!row || meta.remoteAt > 0);
  await Pro.refresh(true);
  if (!currentUser || currentUser.id !== user.id) return;
  if (fetched) runAutoPost();
  pollProAfterCheckout();
}

async function onAuth(event, session) {
  if (event === "PASSWORD_RECOVERY") { recoveryMode = true; teardownUser(); return showAuth("recovery"); }
  if (!session) {
    if (event === "INITIAL_SESSION") {
      recoveryMode = false;                       // a recovery link without a session didn't work
      if (!(guestMode && appShown)) startGuest();
      return;
    }
    if (event === "SIGNED_OUT") {
      if (!currentUser) return;                   // our own sign-out / account deletion already switched to guest mode
      const uid = currentUser.id;                 // signed out elsewhere (session revoked / expired)
      teardownUser();
      clearUserData(uid);
      clearGuestData();
      Lock.clear();
      startGuest({ blank: true });
      toast("You've been signed out.");
    }
    return;
  }
  if (recoveryMode) return showAuth("recovery");
  if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
    if (currentUser && currentUser.id === session.user.id) { currentUser = session.user; if (meta.dirty) Sync.push(); }
    return;
  }
  if (currentUser && currentUser.id === session.user.id) return; // already running for this user
  if (currentUser) teardownUser();
  if (urlFlags.confirmed) { urlFlags.confirmed = false; setTimeout(() => toast("Email confirmed — welcome to " + APP_NAME + "!"), 600); }
  await bootUser(session.user);
}

/* ================= THEME ================= */
function applyTheme() {
  let t = "system";
  try { t = localStorage.getItem(THEME_KEY) || "system"; } catch (e) { /* ignore */ }
  const root = document.documentElement;
  if (t === "light" || t === "dark") root.setAttribute("data-theme", t);
  else root.removeAttribute("data-theme");
  const p = currentPalette();
  if (p === "ivory") root.removeAttribute("data-palette"); else root.setAttribute("data-palette", p);
  const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
  $$('meta[name="theme-color"]').forEach(m => {
    if (!m.dataset.orig) m.dataset.orig = m.getAttribute("content");
    m.setAttribute("content", p !== "ivory" && bg ? bg : t === "light" ? "#F7F6F3" : t === "dark" ? "#0B0B0F" : m.dataset.orig);
  });
}
function setTheme(t) { try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ } applyTheme(); }
if (window.matchMedia) {
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => { if (appShown) render(); };
  if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
}

/* ================= 9. SERVICE WORKER UPDATES =================
   The new worker never activates on its own. When one is waiting we either
   (a) show the "Update ready — Tap to refresh" pill, or
   (b) apply it silently the next time the app is backgrounded or opened.
   Checks for updates on load, every 60 minutes and whenever the app becomes visible. */
const SWU = { reg: null, reloading: false, requested: false };
function registerSW() {
  if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (SWU.reloading || (!hadController && !SWU.requested)) return; // first install: nothing to reload
    SWU.reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then(reg => {
    SWU.reg = reg;
    const check = () => reg.update().catch(() => {});
    if (reg.waiting && navigator.serviceWorker.controller) onUpdateWaiting(reg.waiting, true);
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) onUpdateWaiting(w, false); });
    });
    check();
    setInterval(check, 60 * 60 * 1000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
      else if (reg.waiting && navigator.serviceWorker.controller) applyUpdate(reg.waiting); // backgrounded: update silently
    });
  }).catch(() => { /* offline or unsupported: app still works */ });
}
function onUpdateWaiting(worker, atLaunch) {
  // Found while the app is just opening: apply immediately (one reload, before any work starts).
  let applied = false;
  try { applied = !!sessionStorage.getItem("budgetApp.swAppliedAtLaunch"); } catch (e) { /* ignore */ }
  if (atLaunch && !applied) {
    try { sessionStorage.setItem("budgetApp.swAppliedAtLaunch", "1"); } catch (e) { /* ignore */ }
    return applyUpdate(worker);
  }
  const pill = $("#updatePill");
  pill.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => pill.classList.add("show")));
  pill.addEventListener("click", () => applyUpdate((SWU.reg && SWU.reg.waiting) || worker), { once: true });
}
function applyUpdate(worker) {
  if (!worker || SWU.requested) return;
  if (activeId() && state) writeCache(); // local cache is the source of truth; sync resumes after reload
  SWU.requested = true;
  worker.postMessage({ type: "SKIP_WAITING" });
}

/* ================= 11. KEEL PRO =================
   Paid tier, sold on the web only through Stripe Payment Links (no server holds a Stripe key).
   - Status: public.subscriptions (written only by the stripe-webhook Edge Function; RLS = read own row).
     trialing / active = Pro. Cached per user in localStorage for offline use; refreshed on sign-in and focus.
   - Store wrappers (Android TWA, Windows app): every purchase surface (Pro row, paywall, prices, payment and
     portal links) is hidden. A user who already has Pro keeps Pro features there.
   - Free stays exactly as before. Limits apply only to ADDING items beyond the free allowance;
     nothing a user already has is ever removed or locked. */
const PRO_LINKS = { monthly: "https://buy.stripe.com/fZuaEX4Iv0XPe9h3di2oE0g", yearly: "https://buy.stripe.com/6oUdR9ej55e5d5d15a2oE0h" };
const PRO_PORTAL = "https://billing.stripe.com/p/login/aFa28rfn97mdfdl7ty2oE02";
const PRO_PLANS = {
  yearly: { label: "Yearly", price: "$29.99", per: "year", note: "$2.50 a month, billed yearly", tag: "Save 37%" },
  monthly: { label: "Monthly", price: "$3.99", per: "month", note: "Billed monthly", tag: "" }
};
const FREE_LIMITS = { goals: 3, categories: 5 };
const PRO_CACHE = uid => "budgetApp.pro." + uid;
const PALETTE_KEY = "budgetApp.palette";
const WRAPPER_KEY = "budgetApp.storeWrapper";
const LOCK_KEY = "budgetApp.lock";

/** "android" | "windows" | "" — true when running inside a store package (purchase UI must stay hidden). */
const STORE = (function detectStoreWrapper() {
  const read = s => { try { return s.getItem(WRAPPER_KEY) || ""; } catch (e) { return ""; } };
  const write = (s, v) => { try { s.setItem(WRAPPER_KEY, v); } catch (e) { /* ignore */ } };
  let w = read(sessionStorage) || read(localStorage);
  if (w) { write(sessionStorage, w); return w; }
  const ref = String(document.referrer || ""), ua = String(navigator.userAgent || "");
  const mm = q => !!(window.matchMedia && matchMedia(q).matches);
  const standalone = mm("(display-mode: standalone)") || mm("(display-mode: window-controls-overlay)") || mm("(display-mode: minimal-ui)") || mm("(display-mode: fullscreen)");
  if (/^android-app:\/\//i.test(ref)) w = "android";                                              // Trusted Web Activity (Google Play)
  else if ((window.chrome && window.chrome.webview) || /MSAppHost|WebView2|EdgeWebView/i.test(ua)) w = "windows"; // WebView2 / UWP host
  if (w) { write(sessionStorage, w); write(localStorage, w); return w; }                         // definite: remember on this device
  if (/Windows NT/i.test(ua) && standalone) { write(sessionStorage, "windows"); return "windows"; } // Microsoft Store PWA (conservative)
  return "";
})();
const canSell = () => !STORE && IS_CONFIGURED;
const isPro = () => Pro.active;
/** Whether Pro features should appear at all: always for Pro users, and wherever Pro can be bought. */
const proVisible = () => isPro() || canSell();

const Pro = {
  info: null, active: false, lastFetch: 0, inflight: null, welcomePending: false,
  compute() {
    const i = this.info;
    let ok = !!(currentUser && i && (i.status === "active" || i.status === "trialing"));
    // Offline for a long time with a cached status: stop trusting it a few days after the paid period ended.
    if (ok && i.periodEnd && Date.now() > i.periodEnd + 3 * 864e5 && (i.checkedAt || 0) < i.periodEnd) ok = false;
    this.active = ok;
  },
  load(uid) {
    try { const o = JSON.parse(localStorage.getItem(PRO_CACHE(uid)) || "null"); this.info = o && typeof o === "object" ? o : null; }
    catch (e) { this.info = null; }
    this.compute();
  },
  clear() { this.info = null; this.active = false; this.lastFetch = 0; },
  async refresh(force = false) {
    if (!currentUser || !sb || !navigator.onLine) return this.active;
    if (!force && Date.now() - this.lastFetch < 20000) return this.active;
    if (this.inflight) return this.inflight;
    const uid = currentUser.id;
    this.inflight = (async () => {
      try {
        const { data, error } = await sb.from("subscriptions").select("status, plan, current_period_end, cancel_at_period_end, updated_at").eq("user_id", uid);
        if (error) throw error;
        if (!currentUser || currentUser.id !== uid) return false;
        this.lastFetch = Date.now();
        const rows = (data || []).map(r => ({ status: String(r.status || ""), plan: r.plan || "", periodEnd: Date.parse(r.current_period_end) || 0, cancelAt: !!r.cancel_at_period_end, at: Date.parse(r.updated_at) || 0 }));
        const live = rows.filter(r => r.status === "active" || r.status === "trialing").sort((a, b) => b.periodEnd - a.periodEnd);
        const best = live[0] || rows.sort((a, b) => b.at - a.at)[0] || null;
        const next = best ? { status: best.status, plan: best.plan, periodEnd: best.periodEnd, cancelAt: best.cancelAt } : null;
        const before = JSON.stringify(this.info ? { status: this.info.status, plan: this.info.plan, periodEnd: this.info.periodEnd, cancelAt: this.info.cancelAt } : null);
        const was = this.active;
        this.info = next ? Object.assign({ checkedAt: Date.now() }, next) : null;
        try { if (this.info) localStorage.setItem(PRO_CACHE(uid), JSON.stringify(this.info)); else localStorage.removeItem(PRO_CACHE(uid)); } catch (e) { /* ignore */ }
        this.compute();
        if (before !== JSON.stringify(next) || was !== this.active) onProChange(was);
      } catch (e) { /* offline or not reachable: keep the cached status */ }
      finally { this.inflight = null; }
      return this.active;
    })();
    return this.inflight;
  }
};
function onProChange(was) {
  applyTheme();
  if (appShown) requestRender();
  if (isPro()) setTimeout(runAutoPost, 400);
  if (!was && isPro() && Pro.welcomePending) { Pro.welcomePending = false; proWelcome(); }
}
/** Back from Stripe Checkout (?pro=success): the webhook usually lands within seconds — poll briefly. */
function pollProAfterCheckout() {
  if (!Pro.welcomePending) return;
  if (!currentUser) { toast("Sign in to the account you subscribed with to unlock Keel Pro."); return; }
  if (isPro()) { Pro.welcomePending = false; proWelcome(); return; }
  toast("Finishing your Keel Pro setup…");
  const delays = [0, 2500, 5000, 9000, 15000, 25000, 45000];
  let i = 0;
  const tick = async () => {
    if (!Pro.welcomePending || !currentUser) return;
    await Pro.refresh(true);
    if (isPro() || !Pro.welcomePending) return;
    i += 1;
    if (i < delays.length) setTimeout(tick, delays[i]);
    else { Pro.welcomePending = false; toast(`Your subscription is still being confirmed. It unlocks automatically — or email ${CONTACT_EMAIL}.`); }
  };
  setTimeout(tick, delays[0]);
}
const fmtDate = ms => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
function proStatusLine() {
  const i = Pro.info;
  if (!i) return "";
  const end = i.periodEnd ? fmtDate(i.periodEnd) : "";
  const plan = i.plan === "yearly" ? "Yearly" : i.plan === "monthly" ? "Monthly" : "";
  if (i.status === "trialing") return `Free trial${end ? (i.cancelAt ? " · ends " : " · first payment ") + end : ""}`;
  if (i.status === "active") return `${plan ? plan + " · " : ""}${i.cancelAt ? "ends " : "renews "}${end}`.replace(/ · $/, "");
  return "";
}

/* ---------- Gate helper ---------- */
const PRO_REASONS = {
  insights: "Insights is part of Keel Pro.",
  reports: "PDF reports are part of Keel Pro.",
  lock: "App Lock is part of Keel Pro.",
  themes: "Premium themes are part of Keel Pro.",
  bills: "Upcoming bills on Home are part of Keel Pro.",
  recurring: "Automatic recurring transactions are part of Keel Pro.",
  goals: `Keel includes ${FREE_LIMITS.goals} savings goals. Keel Pro gives you unlimited goals.`,
  categories: `Keel includes ${FREE_LIMITS.categories} custom categories. Keel Pro gives you unlimited categories.`
};
/** True if the user has Pro. Otherwise opens the paywall (web) or shows a neutral message (store app). */
function needPro(reason, storeMsg) {
  if (isPro()) return true;
  if (canSell()) openPaywall(reason);
  else if (storeMsg) toast(storeMsg);
  return false;
}
const DEFAULT_CAT_NAMES = new Set(DEFAULT_EXPENSE_CATS.map(c => c.name).concat(DEFAULT_INCOME_CATS.map(c => c.name)));
const customCategoryCount = () => state.categories.concat(state.incomeCategories).filter(c => !DEFAULT_CAT_NAMES.has(c.name)).length;
const proTag = () => (isPro() ? "" : `<span class="pro-tag">Pro</span>`);
function proRow(id, sub) {
  const r = ROUTES[id];
  return `<button type="button" class="row has-ico" data-go="${id}"><span class="ico ${r.color || "c-blue"}">${ic(r.icon)}</span><span class="grow"><span class="t">${esc(r.label || r.title)}</span>${sub ? `<span class="s">${esc(sub)}</span>` : ""}</span>${proTag()}${ic("chevR", 'class="chev"')}</button>`;
}
function proBanner(reason, title, text) {
  if (isPro() || !canSell()) return "";
  return `<button type="button" class="banner pro-banner" data-paywall="${esc(reason)}"><span class="ico">${ic("sparkle")}</span><span class="grow"><b>${esc(title)}</b><span>${esc(text)}</span></span><span class="pro-tag">Pro</span></button>`;
}

/* ---------- Paywall ---------- */
const PRO_FEATURES = [
  ["chartline", "Insights", "Yearly trends, categories and a forecast"],
  ["flag", "Unlimited goals and categories", "No limits on what you plan for"],
  ["calendarCheck", "Upcoming bills and recurring", "Bills due soon on Home, costs added for you"],
  ["doc", "PDF reports", "Monthly and yearly statements"],
  ["lock", "App Lock", "Passcode protection on this device"],
  ["circleHalf", "Premium themes", "Slate, Evergreen, Graphite, Bordeaux"]
];
function openPaywall(reason = "") {
  if (!canSell()) return;
  if (isPro()) return openProSheet();
  let plan = "yearly";
  const signedIn = !!currentUser;
  const fine = p => `7 days free, then ${PRO_PLANS[p].price} per ${PRO_PLANS[p].per}. Cancel anytime before the trial ends and you won't be charged. Payments are processed securely by Stripe.`;
  openSheet({
    title: "",
    body: `<div class="pw">
      <div class="pw-head"><img class="pw-mark" src="apple-touch-icon.png" alt="" width="64" height="64"><h2>Keel Pro</h2>
      <p>${esc(PRO_REASONS[reason] || "A deeper view of your money, in the same calm, private budget.")}</p></div>
      <ul class="pw-list">${PRO_FEATURES.map(([icon, t, s]) => `<li><span class="ico">${ic(icon)}</span><span><b>${esc(t)}</b><span>${esc(s)}</span></span></li>`).join("")}</ul>
      ${signedIn ? `<div class="pw-plans" role="radiogroup" aria-label="Plan">${["yearly", "monthly"].map(p => `<button type="button" role="radio" class="pw-plan${p === plan ? " on" : ""}" aria-checked="${p === plan}" data-plan="${p}">
          <span class="pw-radio" aria-hidden="true"></span><span class="grow"><b>${PRO_PLANS[p].label}</b><span>${esc(PRO_PLANS[p].note)}</span></span>
          <span class="pw-price"><b>${PRO_PLANS[p].price}</b><span>per ${PRO_PLANS[p].per}</span></span>${PRO_PLANS[p].tag ? `<span class="pw-save">${PRO_PLANS[p].tag}</span>` : ""}</button>`).join("")}</div>
        <div class="notice error" id="pwErr" hidden></div>
        <button type="button" class="btn block" id="pwGo">Start 7-Day Free Trial</button>
        <p class="pw-fine" id="pwFine">${esc(fine(plan))}</p>
        <p class="pw-fine"><a href="terms.html">Terms</a> · <a href="privacy.html">Privacy</a> · <button type="button" class="linkbtn" id="pwRestore">Already subscribed? Refresh</button></p>`
      : `<div class="notice info">${ic("person")}<div>Keel Pro is linked to a free Keel account, so it works on all your devices. Create one or sign in to start your free trial.</div></div>
        <div class="sheet-actions"><button type="button" class="btn block" data-pw-auth="signup">Create Free Account</button><button type="button" class="btn block tinted" data-pw-auth="signin">Sign In</button></div>
        <p class="pw-fine">7-day free trial, then ${PRO_PLANS.yearly.price} per year or ${PRO_PLANS.monthly.price} per month. Cancel anytime.</p>`}
    </div>`,
    onMount(sheet, close) {
      $$("[data-pw-auth]", sheet).forEach(b => b.addEventListener("click", () => { close(true); openAuthFromApp(b.dataset.pwAuth); }));
      $$("[data-plan]", sheet).forEach(b => b.addEventListener("click", () => {
        plan = b.dataset.plan;
        $$("[data-plan]", sheet).forEach(x => { const on = x.dataset.plan === plan; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); });
        sheet.querySelector("#pwFine").textContent = fine(plan);
      }));
      const restore = sheet.querySelector("#pwRestore");
      if (restore) restore.addEventListener("click", async () => {
        if (!navigator.onLine) return toast("You're offline. Connect to check your subscription.");
        await Pro.refresh(true);
        if (isPro()) { close(true); toast("Keel Pro is active."); } else toast("No active Keel Pro subscription found for this account.");
      });
      const goBtn = sheet.querySelector("#pwGo");
      if (goBtn) goBtn.addEventListener("click", async () => {
        const err = sheet.querySelector("#pwErr");
        if (!navigator.onLine) { err.innerHTML = ic("alert") + "<div>You're offline. Connect to the internet to start your trial.</div>"; err.hidden = false; return; }
        if (!currentUser) return;
        setBusy(goBtn, true);
        try { if (meta.dirty) await Promise.race([Sync.push(), new Promise(r => setTimeout(r, 2500))]); } catch (e) { /* the local copy is safe either way */ }
        writeCache();
        const u = new URL(PRO_LINKS[plan]);
        u.searchParams.set("client_reference_id", currentUser.id);
        if (currentUser.email) u.searchParams.set("prefilled_email", currentUser.email);
        location.assign(u.toString());
        setTimeout(() => setBusy(goBtn, false, "Start 7-Day Free Trial"), 8000);
      });
    }
  });
}
/** Pro users: status, shortcuts and Manage Subscription. */
function openProSheet() {
  if (!isPro()) return canSell() ? openPaywall() : undefined;
  const line = proStatusLine();
  openSheet({
    title: "Keel Pro",
    body: `<div class="pw"><div class="pw-head"><img class="pw-mark" src="apple-touch-icon.png" alt="" width="64" height="64"><h2>Keel Pro</h2><p>${esc(line || "Active")}</p></div>
      <div class="list">${[["insights", "chartline"], ["reports", "doc"]].map(([id, icon]) => `<button type="button" class="row has-ico" data-go="${id}"><span class="ico">${ic(icon)}</span><span class="grow t">${esc(ROUTES[id].title)}</span>${ic("chevR", 'class="chev"')}</button>`).join("")}
        <button type="button" class="row has-ico" data-action="app-lock"><span class="ico">${ic("lock")}</span><span class="grow t">App Lock</span><span class="v">${Lock.enabled() ? "On" : "Off"}</span>${ic("chevR", 'class="chev"')}</button>
        <button type="button" class="row has-ico" data-go="settings"><span class="ico">${ic("circleHalf")}</span><span class="grow t">Themes</span>${ic("chevR", 'class="chev"')}</button></div>
      ${canSell() ? `<div class="sheet-actions"><button type="button" class="btn block tinted" id="proManage">Manage Subscription</button></div>
        <p class="pw-fine">Opens the secure Stripe portal. Sign in with ${esc((currentUser && currentUser.email) || "your account email")} to switch plans, update your payment method, download invoices or cancel.</p>` : ""}
    </div>`,
    onMount(sheet, close) {
      const m = sheet.querySelector("#proManage");
      if (m) m.addEventListener("click", () => { openPortal(); close(true); });
    }
  });
}
function openPortal() {
  if (!canSell()) return;
  const u = new URL(PRO_PORTAL);
  if (currentUser && currentUser.email) u.searchParams.set("prefilled_email", currentUser.email);
  const w = window.open(u.toString(), "_blank", "noopener");
  if (!w) location.assign(u.toString());
}
function proWelcome() {
  openSheet({
    title: "",
    body: `<div class="pw"><div class="pw-head"><div class="big-icon">${ic("check")}</div><h2>Welcome to Keel Pro</h2>
      <p>${esc(proStatusLine() || "Your subscription is active.")}. Everything below is unlocked on all your devices.</p></div>
      <div class="sheet-actions"><button type="button" class="btn block" data-go="insights">Open Insights</button><button type="button" class="btn block gray" data-close>Done</button></div></div>`
  });
}

/* ---------- Upcoming bills (Home) + recurring transactions ---------- */
const isoDay = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const daysIn = (y, m) => new Date(y, m, 0).getDate(); // m = 1..12
/** Unpaid bills overdue this month or due within `days` days (crossing into next month). */
function upcomingBills(days) {
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out = [];
  state.bills.forEach(b => {
    for (let k = 0; k <= 1; k++) {
      const y = today.getFullYear() + (today.getMonth() + k > 11 ? 1 : 0), m = (today.getMonth() + k) % 12 + 1;
      const due = new Date(y, m - 1, Math.min(b.dueDay, daysIn(y, m)));
      const diff = Math.round((due - today) / 864e5);
      const mk = y + "-" + String(m).padStart(2, "0");
      const paid = !!(state.billsPaid[mk] && state.billsPaid[mk][b.name]);
      if (paid) continue;
      if ((k === 0 && diff < 0) || (diff >= 0 && diff <= days)) out.push({ bill: b, due, diff, mk });
    }
  });
  return out.sort((a, b) => a.diff - b.diff);
}
function upcomingBillsCard() {
  if (!isPro() || !state.bills.length) return "";
  const days = state.billReminderDays || 7;
  const list = upcomingBills(days);
  const when = x => x.diff < 0 ? `Overdue since ${x.due.toLocaleDateString("en-US", { month: "short", day: "numeric" })}` :
    x.diff === 0 ? "Due today" : `Due ${x.due.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · in ${x.diff} day${x.diff === 1 ? "" : "s"}`;
  return `<div class="card upcoming"><div class="card-h"><h2>Upcoming Bills</h2><button type="button" class="linkbtn" data-go="bills">Next ${days} days</button></div>
    ${list.length ? `<div class="up-list">${list.map(x => `<div class="up-row${x.diff < 0 ? " late" : ""}"><span class="grow"><span class="t">${esc(x.bill.name)}</span><span class="s">${esc(when(x))}</span></span>
      <span class="amt">${fmt(x.bill.amount)}</span><button type="button" class="btn small tinted" data-billpay="${esc(x.mk)}" data-billname="${esc(x.bill.name)}">Paid</button></div>`).join("")}</div>`
      : `<p class="muted">Nothing due in the next ${days} days.</p>`}</div>`;
}
function bindUpcoming(el) {
  $$("[data-billpay]", el).forEach(b => b.addEventListener("click", () => {
    const mk = b.dataset.billpay, name = b.dataset.billname;
    state.billsPaid[mk] = state.billsPaid[mk] || {};
    state.billsPaid[mk][name] = true;
    commit(); toast(`${name} marked as paid.`);
  }));
}
function nextOccurrence(iso, freq, anchorDay) {
  const [y, m, d] = iso.split("-").map(Number);
  let dt;
  if (freq === "Weekly") dt = new Date(y, m - 1, d + 7);
  else if (freq === "Bi-Weekly") dt = new Date(y, m - 1, d + 14);
  else if (freq === "Yearly") { const ny = y + 1; dt = new Date(ny, m - 1, Math.min(anchorDay || d, daysIn(ny, m))); }
  else { const nm = m === 12 ? 1 : m + 1, ny = m === 12 ? y + 1 : y; dt = new Date(ny, nm - 1, Math.min(anchorDay || d, daysIn(ny, nm))); }
  return isoDay(dt);
}
/** Pro: add every due occurrence of auto-add recurring items as real transactions (up to today). */
function runAutoPost() {
  if (!isPro() || !state || guestMerge || !appShown) return 0;
  const today = isoDay(new Date());
  let n = 0;
  state.recurring.forEach(r => {
    if (!r.auto || !/^\d{4}-\d{2}-\d{2}$/.test(r.next || "")) return;
    let guard = 0;
    while (r.next <= today && guard < 120) {
      const acct = state.accounts.some(a => a.name === r.account) ? r.account : ((state.accounts[0] || {}).name || "");
      state.transactions.push({ date: r.next, description: r.name, category: r.category, amount: r.amount, account: acct });
      r.next = nextOccurrence(r.next, r.frequency, r.day);
      n++; guard++;
    }
  });
  if (n) { save(); requestRender(); toast(`Added ${n} recurring transaction${n === 1 ? "" : "s"} to Activity.`); }
  return n;
}
function autoPostSheet(r) {
  const today = isoDay(new Date());
  openSheet({
    title: "Auto-Add to Activity",
    body: `<form id="apForm" class="stack" novalidate><p class="msg" style="margin-bottom:0">${esc(r.name)} · ${fmt(r.amount)} ${esc(r.frequency.toLowerCase())}. Keel adds it to Activity on each due date.</p>
      <div class="form-grid" style="grid-template-columns:1fr 1fr">
        <div class="field"><label for="apNext">Next date</label><input id="apNext" type="date" value="${esc(r.next || today)}"></div>
        <div class="field"><label for="apAcct">Account</label><select id="apAcct">${state.accounts.map(a => opt(a.name, a.name, a.name === r.account)).join("")}</select></div></div>
      <div class="sheet-actions"><button type="submit" class="btn block">Turn On</button></div></form>`,
    onMount(sheet, close) {
      sheet.querySelector("#apForm").addEventListener("submit", e => {
        e.preventDefault();
        const next = sheet.querySelector("#apNext").value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) return toast("Please pick a date.");
        Object.assign(r, { auto: true, next, day: +next.slice(8), account: sheet.querySelector("#apAcct").value });
        close(true); commit();
        setTimeout(runAutoPost, 300);
        toast(next <= today ? "Turned on. Adding what's due now." : `Turned on. First one on ${fmtDate(Date.parse(next + "T12:00:00"))}.`);
      });
    }
  });
}

/* ---------- Insights ---------- */
function yearsWithData() {
  const ys = new Set(state.transactions.map(t => t.date.slice(0, 4)));
  ys.add(Y);
  return Array.from(ys).filter(y => /^\d{4}$/.test(y)).sort().reverse();
}
function monthSpend(yr, m) { return kpis(state.transactions, state.categories, yr + "-" + String(m).padStart(2, "0")); }
/** Simple forecast: what's spent so far, plus everyday spending at its usual daily rate for the days left,
    plus bills not yet paid. Large one-off payments (rent, big purchases) are not extrapolated. */
function spendingForecast() {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1, d = now.getDate(), dim = daysIn(y, m), left = dim - d;
  const isExp = t => { const ty = catType(t.category, state.categories); return ty && ty !== "Income"; };
  const monthTx = (yy, mm) => state.transactions.filter(t => t.date.startsWith(yy + "-" + String(mm).padStart(2, "0")) && isExp(t));
  const everyday = list => { const tot = list.reduce((a, t) => a + t.amount, 0), cap = Math.max(50000, tot * 0.2); return list.filter(t => t.amount < cap).reduce((a, t) => a + t.amount, 0); };
  const cur = monthTx(y, m), spent = cur.reduce((a, t) => a + t.amount, 0);
  const prev = [1, 2, 3].map(k => { const dt = new Date(y, m - 1 - k, 1); const l = monthTx(dt.getFullYear(), dt.getMonth() + 1); return { total: l.reduce((a, t) => a + t.amount, 0), daily: everyday(l) / daysIn(dt.getFullYear(), dt.getMonth() + 1) }; }).filter(x => x.total > 0);
  const avg3 = prev.length ? Math.round(prev.reduce((a, x) => a + x.total, 0) / prev.length) : 0;
  const histDaily = prev.length ? prev.reduce((a, x) => a + x.daily, 0) / prev.length : 0;
  const curDaily = d > 0 ? everyday(cur) / d : 0;
  const daily = prev.length ? (d >= 7 ? curDaily * 0.5 + histDaily * 0.5 : histDaily) : curDaily;
  const mk = y + "-" + String(m).padStart(2, "0"), paid = state.billsPaid[mk] || {};
  const billsLeft = state.bills.filter(b => !paid[b.name] && Math.min(b.dueDay, dim) > d).reduce((a, b) => a + b.amount, 0);
  const month = Math.round(spent + daily * left + billsLeft);
  const nextMonth = avg3 ? Math.round((avg3 + month) / 2) : month;
  const ytd = state.transactions.reduce((a, t) => (t.date.startsWith(y + "-") && isExp(t) ? a + t.amount : a), 0);
  const yearEnd = ytd - spent + month + nextMonth * (12 - m);
  const mb = state.budgets[mk] || {};
  const budget = state.categories.filter(c => c.type !== "Income").reduce((a, c) => a + (mb[c.name] || 0), 0);
  return { spent, month, billsLeft, nextMonth, yearEnd, budget, avg3, hasHistory: prev.length > 0, monthName: MONTHS_LONG[m - 1], nextName: MONTHS_LONG[m % 12], year: y };
}
function proLocked(el, reason, icon, title, text) {
  if (!canSell()) { go("more"); return; }
  el.innerHTML = `<div class="card">${emptyState(icon, title, text, `<button type="button" class="btn small" data-paywall="${esc(reason)}">See Keel Pro</button>`)}</div>`;
}
screens.insights = function (el) {
  if (!isPro()) return proLocked(el, "insights", "chartline", "Insights is part of Keel Pro", "See yearly trends, category breakdowns and a simple forecast of your spending.");
  const years = yearsWithData();
  if (!years.includes(ui.insYear)) ui.insYear = Y;
  const yr = ui.insYear, prevYr = String(+yr - 1);
  const mStats = MONTHS.map((_, i) => monthSpend(yr, i + 1)), pStats = MONTHS.map((_, i) => monthSpend(prevYr, i + 1));
  const hasPrev = pStats.some(s => s.expenses > 0);
  const cur = yr === Y, monthsElapsed = cur ? CUR_MONTH : 12;
  const spentY = mStats.reduce((a, s) => a + s.expenses, 0), incY = mStats.reduce((a, s) => a + s.income, 0);
  const spentPrevSame = pStats.slice(0, monthsElapsed).reduce((a, s) => a + s.expenses, 0);
  const yoy = spentPrevSame > 0 ? (spentY - spentPrevSame) / spentPrevSame * 100 : null;
  const f = spendingForecast();
  // category breakdown: selected year, plus last 3 months vs the 3 before (current year only)
  const cats = spendingByCategory(state.transactions.filter(t => t.date.startsWith(yr + "-")), state.categories, null);
  const total = cats.reduce((a, c) => a + c.cents, 0), top = cats.length ? cats[0].cents : 0;
  const now = new Date(), win = (from, to) => { const s = isoDay(new Date(now.getFullYear(), now.getMonth() - from, 1)), e = isoDay(new Date(now.getFullYear(), now.getMonth() - to, 1)); return t => t.date >= s && t.date < e; };
  const recent = win(2, -1), before = win(5, 2);
  const catChange = name => {
    if (!cur) return null;
    const a = state.transactions.filter(t => t.category === name && recent(t)).reduce((s, t) => s + t.amount, 0);
    const b = state.transactions.filter(t => t.category === name && before(t)).reduce((s, t) => s + t.amount, 0);
    return b > 0 ? (a - b) / b * 100 : null;
  };
  const chg = v => v == null || !isFinite(v) ? "" : `<span class="chg ${v > 0.5 ? "up" : v < -0.5 ? "down" : ""}">${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(0)}%</span>`;
  const largest = state.transactions.filter(t => t.date.startsWith(yr + "-") && catType(t.category, state.categories) !== "Income").sort((a, b) => b.amount - a.amount).slice(0, 5);
  const busiest = mStats.map((s, i) => [s.expenses, i]).sort((a, b) => b[0] - a[0])[0];
  const pctOf = f.budget > 0 ? f.month / f.budget * 100 : 0;
  el.innerHTML = `<div class="seg-wrap">${years.length > 1 ? segmented(years.slice(0, 4).map(y => [y, y]), yr, "insyear", "Year") : ""}</div>
  ${cur ? `<div class="hero"><div class="label">Forecast · ${esc(f.monthName)}</div><div class="value">${money(f.month)}</div>
    ${f.budget > 0 ? `<div class="hero-bar" aria-hidden="true"><div class="${pctOf > 100 ? "over" : ""}" style="width:${Math.min(pctOf, 100)}%"></div></div>` : ""}
    <div class="meta"><span>Spent so far ${fmt(f.spent)}</span><span>${f.budget > 0 ? (f.month > f.budget ? fmt(f.month - f.budget) + " over budget" : fmt(f.budget - f.month) + " under budget") : (f.billsLeft ? fmt(f.billsLeft) + " in bills still due" : "Projected month-end spending")}</span></div></div>
  <div class="kpis"><div class="kpi"><div class="label">${esc(f.nextName)} estimate</div><div class="value">${fmt(f.nextMonth)}</div></div>
    <div class="kpi"><div class="label">${f.year} projected spending</div><div class="value">${fmt(f.yearEnd)}</div></div></div>
  <p class="group-foot" style="margin:-6px 6px 18px">${f.hasHistory ? "Estimates use your everyday spending rate from this month and the last three, plus bills still due." : "Estimates use this month's everyday spending rate plus bills still due. They improve as you add more months."} Not financial advice.</p>` : ""}
  <div class="card"><div class="card-h"><h2>Spending by Month · ${esc(yr)}</h2>${yoy != null ? `<span class="muted">${chg(yoy)} vs ${esc(prevYr)}</span>` : ""}</div>
    <div class="chart-box"><canvas id="chIns" role="img" aria-label="Spending by month"></canvas></div>
    <div class="stats mt"><div><span class="muted">Spent</span><span class="amt">${money(spentY)}</span></div><div><span class="muted">Avg / month</span><span class="amt">${money(Math.round(spentY / monthsElapsed))}</span></div>
    <div><span class="muted">Saved</span><span class="amt ${negCls(incY - spentY)}">${incY > 0 ? ((incY - spentY) / incY * 100).toFixed(0) + "%" : "—"}</span></div></div>
    ${busiest && busiest[0] > 0 ? `<p class="muted mt">Highest month: ${MONTHS_LONG[busiest[1]]} (${fmt(busiest[0])}).</p>` : ""}</div>
  <div class="group-label">Category Breakdown · ${esc(yr)}</div>
  ${cats.length ? `<div class="list">${cats.map(c => `<div class="cat-row"><div class="top"><span class="n">${esc(c.name)}</span>${chg(catChange(c.name))}<span class="amt">${fmt(c.cents)}</span><span class="p">${total > 0 ? (c.cents / total * 100).toFixed(1) + "%" : "—"}</span></div>
      <div class="pbar"><div style="width:${top > 0 ? c.cents / top * 100 : 0}%"></div></div><div class="cat-sub">${fmt(Math.round(c.cents / monthsElapsed))} a month on average${c.type ? " · " + esc(c.type) : ""}</div></div>`).join("")}</div>
    ${cur ? `<p class="group-foot">Change compares the last three months with the three before.</p>` : ""}`
    : `<div class="card">${emptyState("chartpie", "No spending in " + yr, "Add expenses to see where your money goes.")}</div>`}
  ${largest.length ? `<div class="group-label">Largest Expenses · ${esc(yr)}</div><div class="list">${largest.map(txRow).join("")}</div>` : ""}`;
  const p = pal();
  drawChart("chIns", { type: "bar", data: { labels: MONTHS, datasets: [
    { type: "bar", label: yr, data: mStats.map(s => s.expenses / 100), backgroundColor: vGrad(p.accent, .95, .55), borderRadius: 8, maxBarThickness: 16, order: 2 }
  ].concat(hasPrev ? [{ type: "line", label: prevYr, data: pStats.map(s => s.expenses / 100), borderColor: p.label3, borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, tension: .35, order: 1 }] : []) },
    options: { plugins: { legend: { display: hasPrev, position: "bottom" } }, scales: { y: moneyAxis, x: catAxis } } });
  $$("[data-insyear]", el).forEach(b => b.addEventListener("click", () => { ui.insYear = b.dataset.insyear; render(); }));
  bindTxRows(el);
};

/* ---------- PDF reports (jsPDF, self-hosted, loaded on demand) ---------- */
let pdfLib = null;
function loadPdfLib() {
  if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  if (pdfLib) return pdfLib;
  pdfLib = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "vendor/jspdf.umd.min.js"; s.async = true;
    s.onload = () => (window.jspdf && window.jspdf.jsPDF ? resolve(window.jspdf.jsPDF) : reject(new Error("PDF library failed to load")));
    s.onerror = () => { pdfLib = null; reject(new Error("PDF library failed to load")); };
    document.head.appendChild(s);
  });
  return pdfLib;
}
const pdfText = s => String(s == null ? "" : s).replace(/[\u2212\u2013\u2014]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\u2026/g, "...").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
function reportData(kind, yr, mi) {
  const mk = yr + "-" + String(mi).padStart(2, "0");
  const inScope = t => (kind === "month" ? t.date.startsWith(mk) : t.date.startsWith(yr + "-"));
  const txns = state.transactions.filter(inScope).sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
  const k = kpis(txns, state.categories, null);
  const cats = spendingByCategory(txns, state.categories, null);
  const budgets = {};
  if (kind === "month") Object.assign(budgets, state.budgets[mk] || {});
  else Object.keys(state.budgets).filter(x => x.startsWith(yr + "-")).forEach(x => Object.entries(state.budgets[x] || {}).forEach(([n, v]) => { budgets[n] = (budgets[n] || 0) + (v || 0); }));
  const months = kind === "year" ? MONTHS.map((_, i) => kpis(state.transactions, state.categories, yr + "-" + String(i + 1).padStart(2, "0"))) : null;
  const paid = state.billsPaid[mk] || {};
  const bills = kind === "month" ? state.bills.slice().sort((a, b) => a.dueDay - b.dueDay).map(b => ({ name: b.name, amount: b.amount, dueDay: b.dueDay, paid: !!paid[b.name] })) : [];
  return { kind, mk, yr, mi, title: kind === "month" ? `${MONTHS_LONG[mi - 1]} ${yr}` : yr, txns, k, cats, budgets, months, bills };
}
async function makePdf(d, withTx) {
  const JsPDF = await loadPdfLib();
  const doc = new JsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48;
  const accent = [70, 80, 224], ink = [20, 20, 24], mute = [110, 110, 120], line = [226, 224, 218], soft = [247, 246, 243];
  let y = M;
  const set = (c, size, bold) => { doc.setTextColor(c[0], c[1], c[2]); doc.setFontSize(size); doc.setFont("helvetica", bold ? "bold" : "normal"); };
  const txt = (s, x, yy, o) => doc.text(pdfText(s), x, yy, o);
  const money$ = c => pdfText(fmtSigned(c));
  const fit = (s, w) => { s = pdfText(s); while (s.length > 1 && doc.getTextWidth(s) > w) s = s.slice(0, -2) + "."; return s; };
  const ensure = h => { if (y + h > H - M - 20) { doc.addPage(); y = M; return true; } return false; };
  const section = t => { ensure(48); y += 14; set(ink, 13, true); txt(t, M, y); y += 10; doc.setDrawColor(line[0], line[1], line[2]); doc.setLineWidth(0.6); doc.line(M, y, W - M, y); y += 18; };
  // header
  doc.setFillColor(accent[0], accent[1], accent[2]); doc.roundedRect(M, y - 4, 22, 22, 5, 5, "F");
  set([255, 255, 255], 12, true); txt("K", M + 11, y + 11.5, { align: "center" });
  set(ink, 12, true); txt(APP_NAME, M + 30, y + 11.5);
  set(mute, 10, false); txt(d.kind === "month" ? "Monthly Report" : "Yearly Report", W - M, y + 11.5, { align: "right" });
  y += 52; set(ink, 26, true); txt(d.title, M, y);
  y += 18; set(mute, 10, false); txt(`Prepared ${fmtDate(Date.now())}${currentUser && currentUser.email ? " for " + currentUser.email : ""}`, M, y);
  // summary tiles
  y += 22;
  const tiles = [["Income", money$(d.k.income)], ["Spending", money$(d.k.expenses)], ["Net", money$(d.k.net)], ["Savings rate", d.k.income > 0 ? (d.k.savingsRate * 100).toFixed(1) + "%" : "-"]];
  const tw = (W - 2 * M - 3 * 10) / 4;
  tiles.forEach(([l, v], i) => {
    const x = M + i * (tw + 10);
    doc.setFillColor(soft[0], soft[1], soft[2]); doc.roundedRect(x, y, tw, 58, 8, 8, "F");
    set(mute, 9, false); txt(l, x + 12, y + 20);
    set(l === "Net" && d.k.net < 0 ? [181, 83, 60] : ink, 15, true); txt(fit(v, tw - 20), x + 12, y + 42);
  });
  y += 80;
  // months (year report)
  if (d.months) {
    section("Month by Month");
    const cols = [M, M + 150, M + 270, M + 390];
    set(mute, 9, true); ["Month", "Income", "Spending", "Net"].forEach((h, i) => txt(h, i ? cols[i] + 110 : cols[i], y, i ? { align: "right" } : undefined)); y += 14;
    d.months.forEach((mo, i) => {
      ensure(18); set(ink, 10, false);
      txt(MONTHS_LONG[i], cols[0], y); txt(money$(mo.income), cols[1] + 110, y, { align: "right" }); txt(money$(mo.expenses), cols[2] + 110, y, { align: "right" });
      set(mo.net < 0 ? [181, 83, 60] : ink, 10, false); txt(money$(mo.net), cols[3] + 110, y, { align: "right" }); y += 17;
    });
  }
  // categories
  section("Spending by Category");
  if (!d.cats.length) { set(mute, 10, false); txt("No spending recorded.", M, y); y += 18; }
  else {
    const hasBud = Object.values(d.budgets).some(v => v > 0);
    set(mute, 9, true); txt("Category", M, y); if (hasBud) txt("Budget", W - M - 170, y, { align: "right" }); txt("Spent", W - M - 80, y, { align: "right" }); txt("Share", W - M, y, { align: "right" }); y += 14;
    const total = d.cats.reduce((a, c) => a + c.cents, 0), top = d.cats[0].cents;
    d.cats.forEach(c => {
      ensure(26); set(ink, 10, false);
      txt(fit(c.name + (c.type ? "  ·  " + c.type : ""), hasBud ? 230 : 300), M, y);
      if (hasBud) txt(d.budgets[c.name] ? money$(d.budgets[c.name]) : "-", W - M - 170, y, { align: "right" });
      set(hasBud && d.budgets[c.name] && c.cents > d.budgets[c.name] ? [181, 83, 60] : ink, 10, true); txt(money$(c.cents), W - M - 80, y, { align: "right" });
      set(mute, 10, false); txt(total > 0 ? (c.cents / total * 100).toFixed(1) + "%" : "-", W - M, y, { align: "right" });
      y += 6; doc.setFillColor(236, 235, 230); doc.roundedRect(M, y, 220, 3, 1.5, 1.5, "F");
      doc.setFillColor(accent[0], accent[1], accent[2]); doc.roundedRect(M, y, Math.max(2, 220 * c.cents / top), 3, 1.5, 1.5, "F"); y += 16;
    });
    set(ink, 10, true); txt("Total", M, y + 2); txt(money$(total), W - M - 80, y + 2, { align: "right" }); y += 20;
  }
  // bills (month report)
  if (d.bills.length) {
    section("Bills");
    d.bills.forEach(b => {
      ensure(18); set(ink, 10, false); txt(fit(b.name, 260), M, y); set(mute, 10, false); txt("Due " + ordinal(b.dueDay), M + 280, y);
      set(b.paid ? [46, 125, 87] : mute, 10, b.paid); txt(b.paid ? "Paid" : "Not marked paid", M + 360, y);
      set(ink, 10, false); txt(money$(b.amount), W - M, y, { align: "right" }); y += 17;
    });
  }
  // transactions
  if (withTx) {
    section(`Transactions (${d.txns.length})`);
    const head = () => { set(mute, 9, true); txt("Date", M, y); txt("Description", M + 70, y); txt("Category", M + 270, y); txt("Account", M + 380, y); txt("Amount", W - M, y, { align: "right" }); y += 14; };
    head();
    if (!d.txns.length) { set(mute, 10, false); txt("No transactions.", M, y); y += 18; }
    d.txns.forEach(t => {
      if (ensure(16)) head();
      const inc = catType(t.category, state.categories) === "Income";
      set(ink, 9.5, false); txt(t.date, M, y); txt(fit(t.description, 190), M + 70, y); set(mute, 9.5, false); txt(fit(t.category, 100), M + 270, y); txt(fit(t.account, 70), M + 380, y);
      set(inc ? [46, 125, 87] : ink, 9.5, inc); txt((inc ? "+" : "") + money$(t.amount), W - M, y, { align: "right" }); y += 15;
    });
  }
  // footers
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); set(mute, 8, false);
    txt(`${APP_NAME} · ${d.title} · generated on your device`, M, H - 28); txt(`Page ${i} of ${n}`, W - M, H - 28, { align: "right" });
  }
  return doc;
}
screens.reports = function (el) {
  if (!isPro()) return proLocked(el, "reports", "doc", "PDF reports are part of Keel Pro", "Create clean monthly and yearly statements of your budget, made on your device.");
  ui.repKind = ui.repKind || "month"; ui.repMonth = ui.repMonth || CUR_MONTH;
  if (ui.repTx === undefined) ui.repTx = true;
  const d = reportData(ui.repKind, Y, ui.repMonth);
  el.innerHTML = `<div class="seg-wrap">${segmented([["month", "Monthly"], ["year", "Yearly"]], ui.repKind, "repkind", "Report type")}</div>
    ${ui.repKind === "month" ? monthsBar(ui.repMonth, "rm") : ""}
    <div class="card report-prev"><div class="card-h"><h2>${esc(d.title)}</h2><span class="muted">${d.txns.length} transaction${d.txns.length === 1 ? "" : "s"}</span></div>
      <div class="stats"><div><span class="muted">Income</span><span class="amt">${money(d.k.income)}</span></div><div><span class="muted">Spending</span><span class="amt">${money(d.k.expenses)}</span></div>
      <div><span class="muted">Net</span><span class="amt ${negCls(d.k.net)}">${money(d.k.net, true)}</span></div></div>
      <p class="muted mt">Includes a summary, ${ui.repKind === "year" ? "month-by-month totals, " : ""}spending by category${ui.repKind === "month" ? " with budgets, bills" : ""}${ui.repTx ? " and every transaction" : ""}.</p></div>
    <div class="list"><div class="row"><span class="grow"><span class="t">Include transactions</span><span class="s">List every transaction in the period</span></span>${toggleSwitch('id="repTx"', ui.repTx, "Include transactions")}</div></div>
    <button type="button" class="btn block" id="repGo">${ic("download")}Download PDF</button>
    <p class="group-foot" style="text-align:center">Reports are created on this device. Nothing is uploaded.</p>`;
  $$("[data-repkind]", el).forEach(b => b.addEventListener("click", () => { ui.repKind = b.dataset.repkind; render(); }));
  $$("[data-rm]", el).forEach(b => b.addEventListener("click", () => { ui.repMonth = +b.dataset.rm; render(); }));
  el.querySelector("#repTx").addEventListener("change", e => { ui.repTx = e.target.checked; render(); });
  const goBtn = el.querySelector("#repGo");
  goBtn.addEventListener("click", async () => {
    setBusy(goBtn, true);
    try {
      const doc = await makePdf(d, ui.repTx);
      doc.save(`Keel-Report-${d.kind === "month" ? d.mk : d.yr}.pdf`);
      toast("Report ready.");
    } catch (e) { toast(navigator.onLine ? "Couldn't create the report. Please try again." : "Open Reports once while online so it works offline."); }
    setBusy(goBtn, false);
  });
  if (ui.repKind === "month") scrollMonthsIntoView(el);
};

/* ---------- App Lock (passcode, this device only; PBKDF2 via WebCrypto) ---------- */
const b64 = buf => btoa(String.fromCharCode.apply(null, new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const Lock = {
  shown: false, hiddenAt: 0, entry: "",
  cfg() { try { const c = JSON.parse(localStorage.getItem(LOCK_KEY) || "null"); return c && c.hash && c.salt ? c : null; } catch (e) { return null; } },
  enabled() { return !!this.cfg(); },
  saveCfg(c) { try { localStorage.setItem(LOCK_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ } },
  async derive(pin, salt, iter) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
    return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256));
  },
  async set(pin, after) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 210000;
    const prev = this.cfg();
    this.saveCfg({ v: 1, salt: b64(salt), iter, hash: await this.derive(pin, salt, iter), after: after != null ? after : prev ? prev.after : 60, fails: 0, until: 0 });
  },
  async check(pin) {
    const c = this.cfg();
    if (!c) return true;
    const h = await this.derive(pin, unb64(c.salt), c.iter || 210000);
    let diff = h.length ^ c.hash.length;
    for (let i = 0; i < Math.min(h.length, c.hash.length); i++) diff |= h.charCodeAt(i) ^ c.hash.charCodeAt(i);
    return diff === 0;
  },
  clear() { try { localStorage.removeItem(LOCK_KEY); } catch (e) { /* ignore */ } this.hide(); },
  show() {
    if (!this.enabled()) return;
    const root = $("#lock");
    if (!root) return;
    closeAllSheets();
    this.shown = true; this.entry = "";
    document.documentElement.classList.add("locked");
    root.hidden = false;
    root.innerHTML = `<div class="lock-in"><img class="lock-mark" src="apple-touch-icon.png" alt="" width="64" height="64"><h1>Enter Passcode</h1>
      <p class="lock-msg" id="lockMsg" role="status" aria-live="polite">${esc(APP_NAME)} is locked</p>
      <div class="lock-dots" id="lockDots" aria-hidden="true">${"<i></i>".repeat(6)}</div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-key="${n}" aria-label="${n}">${n}</button>`).join("")}
        <span></span><button type="button" data-key="0" aria-label="0">0</button><button type="button" class="kp-del" data-key="del" aria-label="Delete">${ic("chevL")}</button></div>
      <button type="button" class="linkbtn" id="lockForgot">Forgot Passcode?</button></div>`;
    $$("[data-key]", root).forEach(b => b.addEventListener("click", () => this.key(b.dataset.key)));
    root.querySelector("#lockForgot").addEventListener("click", () => lockForgot());
    this.paint();
    setTimeout(() => { const f = root.querySelector('[data-key="1"]'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 50);
  },
  hide() {
    this.shown = false; this.entry = "";
    document.documentElement.classList.remove("locked");
    const root = $("#lock"); if (root) { root.hidden = true; root.innerHTML = ""; }
  },
  paint(state2) {
    const dots = $("#lockDots"); if (!dots) return;
    $$("i", dots).forEach((d, i) => d.classList.toggle("on", i < this.entry.length));
    dots.classList.toggle("bad", state2 === "bad");
  },
  async key(k) {
    if (!this.shown) return;
    const c = this.cfg(), msg = $("#lockMsg");
    if (c && c.until && Date.now() < c.until) { msg.textContent = `Too many attempts. Try again in ${Math.ceil((c.until - Date.now()) / 1000)} seconds.`; return; }
    if (msg && this.entry.length === 0) msg.textContent = `${APP_NAME} is locked`;
    if (k === "del") { this.entry = this.entry.slice(0, -1); this.paint(); return; }
    if (this.entry.length >= 6) return;
    this.entry += k; this.paint();
    if (this.entry.length < 6) return;
    const ok = await this.check(this.entry);
    if (ok) { const cc = this.cfg(); if (cc) { cc.fails = 0; cc.until = 0; this.saveCfg(cc); } this.hide(); if (appShown) requestRender(); return; }
    const cc = this.cfg() || {};
    cc.fails = (cc.fails || 0) + 1;
    if (cc.fails >= 5) cc.until = Date.now() + Math.min(30000 * Math.pow(2, cc.fails - 5), 15 * 60000);
    this.saveCfg(cc);
    this.paint("bad");
    msg.textContent = cc.until && cc.until > Date.now() ? `Too many attempts. Try again in ${Math.ceil((cc.until - Date.now()) / 1000)} seconds.` : "Wrong passcode. Try again.";
    setTimeout(() => { this.entry = ""; this.paint(); }, 450);
  },
  start() {
    document.addEventListener("keydown", e => {
      if (!this.shown) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); this.key(e.key); }
      else if (e.key === "Backspace") { e.preventDefault(); this.key("del"); }
    });
    document.addEventListener("visibilitychange", () => {
      const c = this.cfg();
      if (!c) return;
      if (document.hidden) { this.hiddenAt = Date.now(); if (!c.after) this.show(); }
      else if (!this.shown && this.hiddenAt && Date.now() - this.hiddenAt >= (c.after || 0) * 1000) this.show();
    });
    if (this.enabled()) this.show();
  }
};
async function lockForgot() {
  const signedIn = !!currentUser;
  const ok = await new Promise(resolve => {
    // the lock covers the app, so this alert is shown above it
    openSheet({ alert: true, body: `<h4>Forgot Passcode?</h4><p class="msg">${signedIn ? "To reset App Lock, sign out on this device. Your budget stays safe in your account — sign back in to continue." : "To reset App Lock, the budget saved on this device will be erased."}${signedIn && meta.dirty ? " Changes that haven't synced yet will be lost." : ""}</p>
      <div class="sheet-actions"><button type="button" class="btn block destructive" data-ok>${signedIn ? "Sign Out and Reset" : "Erase and Reset"}</button><button type="button" class="btn block gray" data-close>Cancel</button></div>`,
      onMount: (sheet, close) => sheet.querySelector("[data-ok]").addEventListener("click", () => close(true)), onClose: r => resolve(r === true) });
    document.documentElement.classList.add("lock-alert");
  });
  document.documentElement.classList.remove("lock-alert");
  if (!ok) return;
  const uid = currentUser && currentUser.id;
  teardownUser();
  if (uid) { clearUserData(uid); try { await sb.auth.signOut({ scope: "local" }); } catch (e) { /* ignore */ } }
  clearGuestData();
  Lock.clear();
  startGuest({ blank: true });
  toast(uid ? "Signed out and App Lock turned off. Sign in to continue." : "App Lock turned off.");
}
function appLockSheet() {
  if (!Lock.enabled() && !needPro("lock", "App Lock isn't available.")) return;
  if (!Lock.enabled() && !currentUser) return toast("Sign in to use App Lock.");
  const c = Lock.cfg();
  const pinField = (id, label) => `<div class="f"><label for="${id}">${label}</label><input id="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" placeholder="6 digits"></div>`;
  const pinOk = v => /^\d{6}$/.test(v);
  if (!c) {
    openSheet({
      title: "App Lock",
      body: `<form id="lkForm" class="stack" novalidate><div class="big-icon">${ic("lock")}</div>
        <p class="msg" style="text-align:center;margin:0">Choose a 6-digit passcode. ${esc(APP_NAME)} asks for it when you open the app on this device.</p>
        <div class="fieldset">${pinField("lkNew", "Passcode")}${pinField("lkNew2", "Confirm")}</div>
        <div class="notice error" id="lkErr" hidden></div><button type="submit" class="btn block" id="lkGo">Turn On App Lock</button>
        <p class="note muted" style="text-align:center;font-size:13px">The passcode stays on this device and is stored only as a secure hash. If you forget it, sign out to reset it — your budget stays safe in your account.</p></form>`,
      onMount(sheet, close) {
        const err = sheet.querySelector("#lkErr"), btn = sheet.querySelector("#lkGo");
        sheet.querySelector("#lkForm").addEventListener("submit", async e => {
          e.preventDefault();
          const a = sheet.querySelector("#lkNew").value, b = sheet.querySelector("#lkNew2").value;
          const fail = m => { err.innerHTML = ic("alert") + `<div>${esc(m)}</div>`; err.hidden = false; };
          if (!pinOk(a)) return fail("Use exactly 6 digits.");
          if (a !== b) return fail("The passcodes don't match.");
          if (/^(\d)\1{5}$/.test(a) || a === "123456" || a === "654321") return fail("Choose a passcode that's harder to guess.");
          setBusy(btn, true);
          try { await Lock.set(a, 60); close(true); requestRender(); toast("App Lock is on."); }
          catch (ex) { setBusy(btn, false, "Turn On App Lock"); fail("This browser can't set a passcode."); }
        });
      }
    });
    return;
  }
  const afters = [[0, "Immediately"], [60, "1 min"], [300, "5 min"], [900, "15 min"]];
  openSheet({
    title: "App Lock",
    body: `<div class="stack"><div class="list"><div class="row has-ico"><span class="ico">${ic("lock")}</span><span class="grow"><span class="t">App Lock is on</span><span class="s">On this device</span></span></div></div>
      <div><div class="group-label" style="margin-top:0">Require passcode</div><div class="card" style="padding:12px;margin:0">${segmented(afters.map(([v, l]) => [String(v), l]), String(c.after || 0), "lkafter", "Require passcode")}</div></div>
      <form id="lkForm" class="stack" novalidate><div class="fieldset">${pinField("lkCur", "Current")}${pinField("lkNew", "New")}</div>
        <div class="notice error" id="lkErr" hidden></div>
        <button type="submit" class="btn block tinted" id="lkChange">Change Passcode</button>
        <button type="button" class="btn block destructive tinted" id="lkOff">Turn Off App Lock</button></form></div>`,
    onMount(sheet, close) {
      const err = sheet.querySelector("#lkErr");
      const fail = m => { err.innerHTML = ic("alert") + `<div>${esc(m)}</div>`; err.hidden = false; };
      $$("[data-lkafter]", sheet).forEach(b => b.addEventListener("click", () => {
        const cc = Lock.cfg(); if (!cc) return; cc.after = +b.dataset.lkafter; Lock.saveCfg(cc); setSegment(b.parentNode, b.dataset.lkafter, "lkafter");
      }));
      sheet.querySelector("#lkForm").addEventListener("submit", async e => {
        e.preventDefault(); err.hidden = true;
        const cur = sheet.querySelector("#lkCur").value, nw = sheet.querySelector("#lkNew").value;
        if (!(await Lock.check(cur))) return fail("Your current passcode is incorrect.");
        if (!pinOk(nw)) return fail("Your new passcode needs exactly 6 digits.");
        await Lock.set(nw); close(true); toast("Passcode changed.");
      });
      sheet.querySelector("#lkOff").addEventListener("click", async () => {
        err.hidden = true;
        const cur = sheet.querySelector("#lkCur").value;
        if (!cur) return fail("Enter your current passcode to turn App Lock off.");
        if (!(await Lock.check(cur))) return fail("Your current passcode is incorrect.");
        Lock.clear(); close(true); requestRender(); toast("App Lock is off.");
      });
    }
  });
}

/* ---------- Premium themes (calm private-banking palettes) ---------- */
const PALETTES = [
  ["ivory", "Ivory", false, ["#F7F6F3", "#4650E0"]],
  ["slate", "Slate", true, ["#F4F5F7", "#2F4A6D"]],
  ["evergreen", "Evergreen", true, ["#F5F5F0", "#2D5A4A"]],
  ["graphite", "Graphite", true, ["#F6F6F5", "#2B2B30"]],
  ["bordeaux", "Bordeaux", true, ["#F8F5F2", "#6E2638"]]
];
function currentPalette() {
  let p = "ivory";
  try { p = localStorage.getItem(PALETTE_KEY) || "ivory"; } catch (e) { /* ignore */ }
  const def = PALETTES.find(x => x[0] === p);
  if (!def || (def[2] && !isPro())) return "ivory"; // premium palettes need Pro (the choice is kept for when Pro returns)
  return p;
}
function palettePicker() {
  if (!proVisible()) return "";
  const cur = currentPalette();
  return `<div class="palettes" role="radiogroup" aria-label="Theme">${PALETTES.filter(p => !p[2] || proVisible()).map(([id, name, prem, [bg, ac]]) =>
    `<button type="button" role="radio" class="pal${id === cur ? " on" : ""}" aria-checked="${id === cur}" data-palette="${id}"><span class="sw" style="background:${bg}"><i style="background:${ac}"></i></span><span class="nm">${esc(name)}</span>${prem && !isPro() ? `<span class="lk">${ic("lock")}</span>` : ""}</button>`).join("")}</div>`;
}
function setPalette(id) {
  const def = PALETTES.find(x => x[0] === id);
  if (!def) return;
  if (def[2] && !needPro("themes")) return;
  try { localStorage.setItem(PALETTE_KEY, id); } catch (e) { /* ignore */ }
  applyTheme();
}

/* ================= 10. BOOT ================= */
const urlFlags = { confirmed: /(^|[#&])type=(signup|email_change|invite)(&|$)/.test(location.hash) };
(function readUrlErrors() {
  // Supabase puts auth link errors in the hash or query, e.g. #error=access_denied&error_code=otp_expired
  const h = new URLSearchParams(location.hash.replace(/^#/, "")), q = new URLSearchParams(location.search);
  const desc = h.get("error_description") || q.get("error_description");
  const code = h.get("error_code") || q.get("error_code") || "";
  if (desc || h.get("error") || q.get("error")) {
    authNotice = { type: "error", text: /expired|invalid/i.test(code + " " + desc) ? "That email link is invalid or has expired. Please request a new one." : String(desc || "That link didn't work. Please try again.").replace(/\+/g, " ") };
    recoveryMode = false;
    history.replaceState(null, "", location.pathname);
  }
})();

(function readProReturn() {
  const q = new URLSearchParams(location.search);
  if (q.get("pro") === "success") { Pro.welcomePending = true; history.replaceState(null, "", location.pathname + location.hash); }
})();

document.addEventListener("click", e => {
  const g = e.target.closest("[data-go]");
  if (g && !e.defaultPrevented) { e.preventDefault(); go(g.dataset.go); return; }
  const r = e.target.closest("[data-reveal]");
  if (r) {
    const inp = document.getElementById(r.dataset.reveal);
    if (inp) { const show = inp.type === "password"; inp.type = show ? "text" : "password"; r.innerHTML = ic(show ? "eyeOff" : "eye"); r.setAttribute("aria-label", show ? "Hide password" : "Show password"); }
    return;
  }
  const pw = e.target.closest("[data-paywall]");
  if (pw) { e.preventDefault(); openPaywall(pw.dataset.paywall); return; }
  const a = e.target.closest("[data-action]");
  if (!a) return;
  switch (a.dataset.action) {
    case "add-tx": openTxSheet(); break;
    case "clear-sample": clearSampleData(); break;
    case "signout": signOut(); break;
    case "signin": openAuthFromApp("signin"); break;
    case "auth-cancel": if (guestMode && state) showApp(); break;
    case "change-password": changePasswordSheet(); break;
    case "delete-account": deleteAccountSheet(); break;
    case "import-legacy": offerImport(true); break;
    case "sync-now": meta.dirty ? Sync.push() : Sync.pull(true); break;
    case "resend": resendConfirmation(); break;
    case "pro": isPro() ? openProSheet() : openPaywall(); break;
    case "app-lock": appLockSheet(); break;
  }
});
window.addEventListener("resize", () => layoutSegments());

const AUTH_STORAGE_KEY = "budgetApp.auth";
function init() {
  applyTheme();
  Lock.start();
  registerSW();
  window.addEventListener("focus", () => { if (currentUser) Pro.refresh(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && currentUser) Pro.refresh().then(() => setTimeout(runAutoPost, 1500)); });
  $("#addBtn").addEventListener("click", () => openTxSheet());
  // Not connected to Supabase (or the library failed to load): the app still works fully in guest mode.
  if (!IS_CONFIGURED || !window.supabase || !window.supabase.createClient) { startGuest(); return; }
  sb = window.supabase.createClient(CFG.SUPABASE_URL.replace(/\/+$/, ""), CFG.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit", storageKey: AUTH_STORAGE_KEY }
  });
  // Guest-first: with no saved session and no auth link in the URL, open the app right away.
  let hasSession = false;
  try { hasSession = !!localStorage.getItem(AUTH_STORAGE_KEY); } catch (e) { /* ignore */ }
  if (!hasSession && !/(access_token|refresh_token|type=recovery|error)=?/.test(location.hash + location.search)) startGuest();
  // Never await Supabase calls inside the callback itself (documented deadlock) — hop to a new task.
  sb.auth.onAuthStateChange((event, session) => { setTimeout(() => onAuth(event, session), 0); });
  // Safety net: if auth never reports (very slow network), don't leave the spinner up forever.
  setTimeout(() => { if (!$("#boot").hidden && !currentUser) startGuest(); }, 12000);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
