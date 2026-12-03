'use strict';
/* BuffoTracker — spese ed entrate con categorie illimitate.
   Nessuna dipendenza: i dati restano nel dispositivo (localStorage). */

const STORE_KEY = 'tasche.data.v1';
const UI_KEY = 'tasche.ui.v1';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let uidN = 0;
const uid = () => Date.now().toString(36) + (uidN++).toString(36) + Math.random().toString(36).slice(2, 6);

const PALETTE = ['#00e0bf', '#2f6bff', '#8b5cff', '#ff2e93', '#ff3b4e', '#ff7a1a', '#ffc21a', '#1ed760', '#00c8f0', '#5b5bff', '#b44dff', '#7c8ba6'];
const EMOJIS = ['🏠', '💡', '🔥', '💧', '🌐', '🛒', '🍽️', '☕', '🍺', '🚗', '⛽', '🚌', '🚲', '🔧', '💊', '🏥', '🦷', '🎬', '🎮', '📚', '🎵', '👕', '👟', '💇', '🎁', '✈️', '🏖️', '🐶', '👶', '🎓', '🏋️', '📱', '💻', '🧾', '🏦', '💳', '💼', '💰', '↩️', '📈', '❤️', '🌿', '🧸', '🛠️', '📦'];
const CURRENCIES = [['EUR', 'Euro (€)'], ['USD', 'Dollaro USA ($)'], ['GBP', 'Sterlina (£)'], ['CHF', 'Franco svizzero (CHF)']];
const TYPE_LABEL = { expense: 'Spesa', income: 'Entrata' };

/* ---------------- Dati ---------------- */

function seedData() {
  const categories = [];
  const add = (type, name, icon, color, parentId = null) => {
    const c = { id: uid(), type, name, icon, color, parentId, budget: null };
    categories.push(c);
    return c.id;
  };
  const casa = add('expense', 'Casa', '🏠', '#2f6bff');
  add('expense', 'Affitto / Mutuo', '🔑', '#2f6bff', casa);
  const boll = add('expense', 'Bollette', '💡', '#2f6bff', casa);
  add('expense', 'Luce', '💡', '#ffc21a', boll);
  add('expense', 'Gas', '🔥', '#ff7a1a', boll);
  add('expense', 'Acqua', '💧', '#00c8f0', boll);
  add('expense', 'Internet', '🌐', '#5b5bff', boll);
  add('expense', 'Spesa alimentare', '🛒', '#1ed760');
  add('expense', 'Ristoranti e bar', '🍽️', '#ff7a1a');
  const tr = add('expense', 'Trasporti', '🚗', '#7c8ba6');
  add('expense', 'Carburante', '⛽', '#7c8ba6', tr);
  add('expense', 'Mezzi pubblici', '🚌', '#7c8ba6', tr);
  add('expense', 'Manutenzione', '🔧', '#7c8ba6', tr);
  add('expense', 'Salute', '💊', '#ff3b4e');
  add('expense', 'Svago', '🎬', '#8b5cff');
  add('expense', 'Abbigliamento', '👕', '#ff2e93');
  add('expense', 'Regali', '🎁', '#b44dff');
  add('income', 'Stipendio', '💼', '#19f07a');
  add('income', 'Extra', '💰', '#00e0bf');
  add('income', 'Rimborsi', '↩️', '#00c8f0');
  return { version: 1, currency: 'EUR', categories, transactions: [] };
}

const COLOR_UPGRADE = {"#0f766e": "#00e0bf", "#2563eb": "#2f6bff", "#7c3aed": "#8b5cff", "#db2777": "#ff2e93", "#dc2626": "#ff3b4e", "#ea580c": "#ff7a1a", "#ca8a04": "#ffc21a", "#16a34a": "#1ed760", "#0891b2": "#00c8f0", "#4f46e5": "#5b5bff", "#9333ea": "#b44dff", "#64748b": "#7c8ba6", "#15803d": "#19f07a", "#e11d48": "#ff2e63", "#0d9488": "#00d1b2", "#b45309": "#ff9500", "#78716c": "#a39b94"};
// Porta i colori delle categorie salvate alla palette fluo (stessa tinta, più satura)
function upgradeColors(d) {
  for (const c of d.categories || []) { const n = COLOR_UPGRADE[(c.color || '').toLowerCase()]; if (n) c.color = n; }
  return d;
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (validData(d)) return upgradeColors(d);
    }
  } catch (e) { /* storage non disponibile */ }
  return seedData();
}
function validData(d) {
  return d && Array.isArray(d.categories) && Array.isArray(d.transactions);
}
let data = loadData();

function persist() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    toast('Impossibile salvare: archiviazione piena o bloccata dal browser.', 'error');
    return false;
  }
}

const today = () => iso(new Date());
const ui = Object.assign(
  { tab: 'overview', period: 'month', ovType: 'expense', catType: 'expense' },
  (() => { try { return JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch (e) { return {}; } })(),
  // privacy: true → a ogni apertura gli importi partono oscurati
  { anchor: today(), drill: null, search: '', catFilter: null, typeFilter: 'all', privacy: true }
);
function saveUI() {
  try { localStorage.setItem(UI_KEY, JSON.stringify({ tab: ui.tab, period: ui.period, ovType: ui.ovType, catType: ui.catType })); } catch (e) { /* ok */ }
}

/* ---------------- Categorie: indici e alberi ---------------- */

let catMap = new Map();
let kids = new Map();
function reindex() {
  catMap = new Map(data.categories.map(c => [c.id, c]));
  kids = new Map();
  for (const c of data.categories) {
    const k = c.parentId && catMap.has(c.parentId) ? c.parentId : 'root:' + c.type;
    if (!kids.has(k)) kids.set(k, []);
    kids.get(k).push(c);
  }
  for (const arr of kids.values()) arr.sort((a, b) => a.name.localeCompare(b.name, 'it'));
}
const childrenOf = (parentId, type) => kids.get(parentId || 'root:' + type) || [];
const hasChildren = id => (kids.get(id) || []).length > 0;
function ancestors(id) { // dalla radice fino a id incluso
  const out = [];
  let c = catMap.get(id);
  const seen = new Set();
  while (c && !seen.has(c.id)) { out.unshift(c); seen.add(c.id); c = catMap.get(c.parentId); }
  return out;
}
const pathName = (id, sep = ' › ') => ancestors(id).map(c => c.name).join(sep) || 'Senza categoria';
function subtreeIds(id) {
  const out = new Set([id]);
  const stack = [id];
  while (stack.length) for (const k of kids.get(stack.pop()) || []) if (!out.has(k.id)) { out.add(k.id); stack.push(k.id); }
  return out;
}
function directChildUnder(ancestorId, catId) {
  const chain = ancestors(catId);
  if (!chain.length) return '__none';
  if (!ancestorId) return chain[0].id;
  const i = chain.findIndex(c => c.id === ancestorId);
  if (i === -1) return '__none';
  return chain[i + 1] ? chain[i + 1].id : ancestorId;
}
function flatTree(type, exclude = new Set()) { // [{cat, depth}] in ordine
  const out = [];
  const walk = (pid, depth) => {
    for (const c of childrenOf(pid, type)) {
      if (exclude.has(c.id)) continue;
      out.push({ cat: c, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/* ---------------- Date, periodi, importi ---------------- */

function pad(n) { return String(n).padStart(2, '0'); }
function iso(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

function periodRange(period, anchor) {
  const a = parseISO(anchor);
  let s, e, label;
  switch (period) {
    case 'day':
      s = e = a;
      label = cap(a.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
      break;
    case 'week': {
      s = new Date(a); s.setDate(a.getDate() - (a.getDay() + 6) % 7);
      e = new Date(s); e.setDate(s.getDate() + 6);
      const f = d => d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
      label = `${f(s)} – ${f(e)} ${e.getFullYear()}`;
      break;
    }
    case 'year':
      s = new Date(a.getFullYear(), 0, 1); e = new Date(a.getFullYear(), 11, 31);
      label = String(a.getFullYear());
      break;
    case 'all':
      return { start: '0000-01-01', end: '9999-12-31', label: 'Tutto il periodo' };
    default:
      s = new Date(a.getFullYear(), a.getMonth(), 1); e = new Date(a.getFullYear(), a.getMonth() + 1, 0);
      label = cap(a.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }));
  }
  return { start: iso(s), end: iso(e), label };
}
function shiftAnchor(dir) {
  const a = parseISO(ui.anchor);
  if (ui.period === 'day') a.setDate(a.getDate() + dir);
  else if (ui.period === 'week') a.setDate(a.getDate() + 7 * dir);
  else if (ui.period === 'month') { a.setDate(1); a.setMonth(a.getMonth() + dir); }
  else if (ui.period === 'year') a.setFullYear(a.getFullYear() + dir);
  ui.anchor = iso(a);
}

const fmtCache = {};
function money(cents) {
  const cur = data.currency || 'EUR';
  fmtCache[cur] ||= new Intl.NumberFormat('it-IT', { style: 'currency', currency: cur });
  // Modalità privacy: nasconde le cifre ma lascia il simbolo della valuta
  if (ui.privacy) return '•••• ' + (fmtCache[cur].formatToParts(0).find(p => p.type === 'currency')?.value || '');
  return fmtCache[cur].format(cents / 100);
}
function parseAmount(str) {
  let s = String(str ?? '').trim().replace(/[^\d.,-]/g, '');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) {
    // il separatore più a destra è quello decimale
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}
const centsToInput = c => (c / 100).toFixed(2).replace('.', ',');
const sum = txs => txs.reduce((a, t) => a + t.amount, 0);
const txInRange = r => data.transactions.filter(t => t.date >= r.start && t.date <= r.end);

function spentInMonth(catId, month) {
  const ids = subtreeIds(catId);
  return sum(data.transactions.filter(t => t.type === 'expense' && t.date.startsWith(month) && ids.has(t.categoryId)));
}
function budgetState(spent, budget) {
  const pct = budget ? spent / budget : 0;
  return { pct, cls: pct > 1 ? 'over' : pct >= 0.8 ? 'warn' : '' };
}

/* ---------------- Render principale ---------------- */

const TABS = [
  ['overview', '◔', 'Panoramica'],
  ['transactions', '☰', 'Movimenti'],
  ['stats', '📊', 'Statistiche'],
  ['categories', '🗂️', 'Categorie'],
  ['settings', '⚙️', 'Opzioni'],
];

function render() {
  reindex();
  renderTopbar();
  renderTabbar();
  renderActionbar();
  const v = $('#view');
  v.innerHTML = '';
  ({ overview: renderOverview, transactions: renderTransactions, stats: renderStats, categories: renderCategories, settings: renderSettings })[ui.tab](v);
  saveUI();
}

function renderTopbar() {
  const title = TABS.find(t => t[0] === ui.tab)[2];
  const withPeriod = ['overview', 'transactions', 'stats'].includes(ui.tab);
  if (!withPeriod) {
    $('#topbar').innerHTML = `<div class="topbar-row"><h1>${title}</h1><div class="topbar-actions">${privacyBtn()}</div></div>`;
    return;
  }
  const r = periodRange(ui.period, ui.anchor);
  const nav = ui.period !== 'all';
  $('#topbar').innerHTML = `
    <div class="topbar-row"><h1>${title}</h1><div class="topbar-actions">${nav ? '<button class="chip" data-act="today">Oggi</button>' : ''}${privacyBtn()}</div></div>
    <div class="period-tabs" role="tablist">
      ${[['day', 'Giorno'], ['week', 'Sett.'], ['month', 'Mese'], ['year', 'Anno'], ['all', 'Tutto']]
        .map(([k, l]) => `<button role="tab" aria-selected="${ui.period === k}" data-act="period" data-v="${k}">${l}</button>`).join('')}
    </div>
    <div class="period-nav">
      ${nav ? '<button class="icon-btn" data-act="prev" aria-label="Periodo precedente">‹</button>' : '<span></span>'}
      <span class="period-label">${esc(r.label)}</span>
      ${nav ? '<button class="icon-btn" data-act="next" aria-label="Periodo successivo">›</button>' : '<span></span>'}
    </div>`;
}

function privacyBtn() {
  const label = ui.privacy ? 'Mostra importi' : 'Nascondi importi';
  const icon = ui.privacy
    ? '<path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6 0 9.5 7 9.5 7a16.6 16.6 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2.5 12 2.5 12s3.5 7 9.5 7c1.8 0 3.4-.6 4.7-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'
    : '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>';
  return `<button class="icon-btn privacy-btn" data-act="privacy" aria-pressed="${!!ui.privacy}" aria-label="${label}" title="${label}">
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg></button>`;
}

function renderTabbar() {
  $('#tabbar').innerHTML = TABS.map(([k, ico, l]) =>
    `<button data-act="tab" data-v="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}><span class="ico" aria-hidden="true">${ico}</span>${l}</button>`).join('');
}

function renderActionbar() {
  $('#actionbar').innerHTML = ['overview', 'transactions'].includes(ui.tab)
    ? `<button class="btn exp" data-act="add" data-v="expense">− Spesa</button><button class="btn inc" data-act="add" data-v="income">+ Entrata</button>`
    : '';
}

/* ---------------- Panoramica ---------------- */

function renderOverview(v) {
  const r = periodRange(ui.period, ui.anchor);
  const all = txInRange(r);
  const exp = sum(all.filter(t => t.type === 'expense'));
  const inc = sum(all.filter(t => t.type === 'income'));
  if (ui.drill && catMap.get(ui.drill)?.type !== ui.ovType) ui.drill = null;

  let txs = all.filter(t => t.type === ui.ovType);
  if (ui.drill) { const ids = subtreeIds(ui.drill); txs = txs.filter(t => ids.has(t.categoryId)); }
  const total = sum(txs);
  const groups = new Map();
  for (const t of txs) {
    const k = directChildUnder(ui.drill, t.categoryId);
    groups.set(k, (groups.get(k) || 0) + t.amount);
  }
  const items = [...groups].map(([id, amt]) => {
    const cat = catMap.get(id);
    return { id, amt, cat, color: cat?.color || '#94a3b8' };
  }).sort((a, b) => b.amt - a.amt);
  // Le sottocategorie spesso ereditano il colore del genitore: nel dettaglio le rendiamo distinguibili
  const usedColors = new Set();
  items.forEach((it, i) => {
    if (usedColors.has(it.color)) it.color = PALETTE.find(c => !usedColors.has(c)) || PALETTE[i % PALETTE.length];
    usedColors.add(it.color);
  });

  const month = ui.period === 'month' ? ui.anchor.slice(0, 7) : null;
  const typeWord = ui.ovType === 'expense' ? 'Uscite' : 'Entrate';
  const crumbs = ui.drill ? `<nav class="crumbs" aria-label="Percorso categoria">
      <button data-act="drill" data-v="">Tutte</button>
      ${ancestors(ui.drill).map((c, i, a) => `<span class="sep">›</span>${i === a.length - 1
        ? `<span class="current">${esc(c.icon)} ${esc(c.name)}</span>`
        : `<button data-act="drill" data-v="${c.id}">${esc(c.name)}</button>`}`).join('')}
    </nav>` : '';

  const rows = items.map(it => {
    const c = it.cat;
    const self = it.id === ui.drill;
    const name = c ? (self ? `${c.name} (diretto)` : c.name) : 'Senza categoria';
    const drillable = c && !self && hasChildren(c.id);
    let budgetHtml = '';
    if (month && c && c.budget && !self && ui.ovType === 'expense') {
      const spent = spentInMonth(c.id, month);
      const b = budgetState(spent, c.budget);
      budgetHtml = `<div class="bar ${b.cls}"><i style="width:${Math.min(100, b.pct * 100).toFixed(1)}%"></i></div>
        <div class="budget-note ${b.cls}">${b.pct > 1 ? 'Superato di ' + money(spent - c.budget) : 'Restano ' + money(c.budget - spent)} · budget ${money(c.budget)}</div>`;
    }
    return `<li><button class="row" data-act="${drillable ? 'drill' : 'filter-cat'}" data-v="${c ? c.id : ''}">
      <span class="bubble" style="--c:${it.color}">${esc(c?.icon || '❔')}</span>
      <span style="min-width:0"><span class="name"><span class="txt">${esc(name)}</span></span>
        <span class="sub">${total ? Math.round(it.amt / total * 100) : 0}%${drillable ? ` · ${childrenOf(c.id).length} sottocategori${childrenOf(c.id).length === 1 ? 'a' : 'e'}` : ''}</span>${budgetHtml}</span>
      <span class="amt num">${money(it.amt)}${drillable ? ' <span class="chev">›</span>' : ''}</span>
    </button></li>`;
  }).join('');

  v.innerHTML = `
    <section class="card">
      <div class="balance">
        <button data-act="ov-type" data-v="expense" aria-pressed="${ui.ovType === 'expense'}" class="b-exp"><span class="lbl">Uscite</span><span class="val num">${money(exp)}</span></button>
        <button data-act="ov-type" data-v="income" aria-pressed="${ui.ovType === 'income'}" class="b-inc"><span class="lbl">Entrate</span><span class="val num">${money(inc)}</span></button>
        <button class="b-net" tabindex="-1"><span class="lbl">Saldo</span><span class="val num" style="color:var(${inc - exp >= 0 ? '--inc-ink' : '--exp-ink'})">${money(inc - exp)}</span></button>
      </div>
    </section>
    <section class="card">
      ${crumbs}
      <div class="donut-wrap">${donutSVG(items, total)}
        <div class="donut-center"><span class="t num">${money(total)}</span><span class="s">${typeWord}${ui.drill ? ' · ' + esc(catMap.get(ui.drill).name) : ''}</span></div>
      </div>
      ${items.length ? `<ul class="rows">${rows}</ul>` : `<div class="empty"><span class="big">${ui.ovType === 'expense' ? '🧾' : '💰'}</span>Nessun movimento in questo periodo.<br>Tocca «${ui.ovType === 'expense' ? '− Spesa' : '+ Entrata'}» per aggiungerne uno.</div>`}
    </section>`;
}

function donutSVG(items, total) {
  const R = 74, C = 2 * Math.PI * R, SW = 24;
  let off = 0;
  const segs = total ? items.map(it => {
    const len = it.amt / total * C;
    const gap = items.length > 1 && len > 4 ? 2 : 0;
    const s = `<circle r="${R}" cx="100" cy="100" fill="none" stroke="${it.color}" stroke-width="${SW}"
      stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"/>`;
    off += len;
    return s;
  }).join('') : '';
  return `<svg viewBox="0 0 200 200" role="img" aria-label="Grafico ad anello per categoria">
    <circle r="${R}" cx="100" cy="100" fill="none" stroke="var(--surface-2)" stroke-width="${SW}"/>${segs}</svg>`;
}

/* ---------------- Movimenti ---------------- */

function renderTransactions(v) {
  const chip = ui.catFilter && catMap.has(ui.catFilter)
    ? `<button class="chip active" data-act="clear-cat">${esc(catMap.get(ui.catFilter).icon)} ${esc(pathName(ui.catFilter))} ✕</button>` : '';
  v.innerHTML = `
    <div class="search"><input type="search" id="q" placeholder="Cerca note, categorie, importi…" value="${esc(ui.search)}" aria-label="Cerca movimenti"></div>
    <div class="filters">
      ${[['all', 'Tutti'], ['expense', 'Spese'], ['income', 'Entrate']].map(([k, l]) =>
        `<button class="chip ${ui.typeFilter === k ? 'active' : ''}" data-act="type-filter" data-v="${k}">${l}</button>`).join('')}
      ${chip}
    </div>
    <div id="txList"></div>`;
  $('#q').addEventListener('input', e => { ui.search = e.target.value; renderTxList(); });
  renderTxList();
}

function renderTxList() {
  const box = $('#txList');
  if (!box) return;
  const q = ui.search.trim().toLowerCase();
  let txs = q ? data.transactions.slice() : txInRange(periodRange(ui.period, ui.anchor));
  if (ui.typeFilter !== 'all') txs = txs.filter(t => t.type === ui.typeFilter);
  if (ui.catFilter && catMap.has(ui.catFilter)) { const ids = subtreeIds(ui.catFilter); txs = txs.filter(t => ids.has(t.categoryId)); }
  if (q) {
    const qNum = /^[\d.,]+$/.test(q) ? q.replace(/\./g, ',') : null;
    txs = txs.filter(t => (t.note || '').toLowerCase().includes(q) || pathName(t.categoryId).toLowerCase().includes(q)
      || (qNum && centsToInput(t.amount).startsWith(qNum)));
  }
  txs.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  if (!txs.length) {
    box.innerHTML = `<div class="empty"><span class="big">🔎</span>${q ? 'Nessun risultato per questa ricerca.' : 'Nessun movimento in questo periodo.'}</div>`;
    return;
  }
  const byDay = new Map();
  for (const t of txs) { if (!byDay.has(t.date)) byDay.set(t.date, []); byDay.get(t.date).push(t); }
  const shown = [...byDay].slice(0, 400);
  box.innerHTML = (q ? `<p class="muted small">${txs.length} risultat${txs.length === 1 ? 'o' : 'i'} in tutto lo storico</p>` : '') + shown.map(([day, list]) => {
    const net = list.reduce((a, t) => a + (t.type === 'income' ? t.amount : -t.amount), 0);
    return `<div class="day-head"><span>${parseISO(day).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span><span class="num">${money(net)}</span></div>
      <div class="card" style="padding:4px 12px"><ul class="rows">${list.map(txRow).join('')}</ul></div>`;
  }).join('');
}

function txRow(t) {
  const c = catMap.get(t.categoryId);
  return `<li><button class="row" data-act="edit-tx" data-v="${t.id}">
    <span class="bubble" style="--c:${c?.color || '#94a3b8'}">${esc(c?.icon || '❔')}</span>
    <span style="min-width:0"><span class="name"><span class="txt">${esc(c?.name || 'Senza categoria')}</span></span>
      <span class="sub">${esc([ancestors(t.categoryId).slice(0, -1).map(a => a.name).join(' › '), t.note].filter(Boolean).join(' · ') || '—')}</span></span>
    <span class="amt num ${t.type === 'expense' ? 'exp' : 'inc'}">${t.type === 'expense' ? '−' : '+'}${money(t.amount)}</span>
  </button></li>`;
}

/* ---------------- Statistiche ---------------- */

function renderStats(v) {
  const r = periodRange(ui.period, ui.anchor);
  const txs = txInRange(r);
  const exp = sum(txs.filter(t => t.type === 'expense'));
  const inc = sum(txs.filter(t => t.type === 'income'));
  let days;
  if (ui.period === 'all') {
    const first = data.transactions.reduce((m, t) => (t.date < m ? t.date : m), today());
    days = Math.max(1, Math.round((parseISO(today()) - parseISO(first)) / 864e5) + 1);
  } else {
    const end = r.end > today() && r.start <= today() ? today() : r.end; // periodo in corso: conta fino a oggi
    days = Math.max(1, Math.round((parseISO(end) - parseISO(r.start)) / 864e5) + 1);
  }
  const nExp = txs.filter(t => t.type === 'expense').length;

  // Andamento 12 mesi
  const a = parseISO(ui.anchor);
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(a.getFullYear(), a.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    const mt = data.transactions.filter(t => t.date.startsWith(key));
    months.push({ key, label: d.toLocaleDateString('it-IT', { month: 'narrow' }), full: d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }),
      exp: sum(mt.filter(t => t.type === 'expense')), inc: sum(mt.filter(t => t.type === 'income')) });
  }

  // Budget del mese di riferimento
  const month = ui.anchor.slice(0, 7);
  const budgets = flatTree('expense').filter(x => x.cat.budget).map(({ cat }) => {
    const spent = spentInMonth(cat.id, month);
    return { cat, spent, ...budgetState(spent, cat.budget) };
  });

  // Top categorie (livello effettivo del movimento)
  const byCat = new Map();
  for (const t of txs.filter(t => t.type === 'expense')) byCat.set(t.categoryId, (byCat.get(t.categoryId) || 0) + t.amount);
  const top = [...byCat].sort((x, y) => y[1] - x[1]).slice(0, 10);
  const topMax = top.length ? top[0][1] : 1;

  v.innerHTML = `
    <div class="stat-grid">
      <div class="stat"><div class="l">Uscite</div><div class="v num" style="color:var(--exp-ink)">${money(exp)}</div></div>
      <div class="stat"><div class="l">Entrate</div><div class="v num" style="color:var(--inc-ink)">${money(inc)}</div></div>
      <div class="stat"><div class="l">Media giornaliera</div><div class="v num">${money(Math.round(exp / days))}</div></div>
      <div class="stat"><div class="l">Tasso di risparmio</div><div class="v num">${inc ? Math.round((inc - exp) / inc * 100) + '%' : '—'}</div></div>
    </div>
    <section class="card">
      <h2>Ultimi 12 mesi</h2>
      ${barChartSVG(months)}
      <div class="legend"><span><i style="background:var(--exp)"></i>Uscite</span><span><i style="background:var(--inc)"></i>Entrate</span></div>
    </section>
    <section class="card">
      <h2>Budget · ${esc(cap(a.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })))}</h2>
      ${budgets.length ? `<ul class="rows">${budgets.map(b => `<li><button class="row" data-act="edit-cat" data-v="${b.cat.id}">
        <span class="bubble" style="--c:${b.cat.color}">${esc(b.cat.icon)}</span>
        <span style="min-width:0"><span class="name"><span class="txt">${esc(pathName(b.cat.id))}</span></span>
          <div class="bar ${b.cls}"><i style="width:${Math.min(100, b.pct * 100).toFixed(1)}%"></i></div>
          <div class="budget-note ${b.cls}">${Math.round(b.pct * 100)}% · ${b.pct > 1 ? 'superato di ' + money(b.spent - b.cat.budget) : 'restano ' + money(b.cat.budget - b.spent)}</div></span>
        <span class="amt num">${money(b.spent)}<small>di ${money(b.cat.budget)}</small></span>
      </button></li>`).join('')}</ul>`
        : `<div class="empty">Nessun budget impostato.<br><span class="small">Apri una categoria in «Categorie» e imposta un budget mensile.</span></div>`}
    </section>
    <section class="card">
      <h2>Dove spendi di più</h2>
      ${top.length ? `<ul class="rows">${top.map(([id, amt]) => { const c = catMap.get(id); return `<li><button class="row" data-act="filter-cat" data-v="${c ? id : ''}">
        <span class="bubble" style="--c:${c?.color || '#94a3b8'}">${esc(c?.icon || '❔')}</span>
        <span style="min-width:0"><span class="name"><span class="txt">${esc(pathName(id))}</span></span>
          <div class="bar"><i style="width:${(amt / topMax * 100).toFixed(1)}%;background:${c?.color || '#94a3b8'}"></i></div></span>
        <span class="amt num">${money(amt)}<small>${exp ? Math.round(amt / exp * 100) : 0}%</small></span></button></li>`; }).join('')}</ul>`
        : '<div class="empty">Nessuna spesa in questo periodo.</div>'}
      <p class="muted small">${nExp} spese in ${days} ${days === 1 ? 'giorno' : 'giorni'}.</p>
    </section>`;
}

function barChartSVG(months) {
  const W = 340, H = 170, top = 14, bottom = 20, h = H - top - bottom;
  const max = Math.max(1, ...months.flatMap(m => [m.exp, m.inc]));
  const gw = W / months.length, bw = Math.max(3, gw * 0.3);
  const y = v => top + h - (v / max) * h;
  const grid = [0, 0.5, 1].map(f => `<line class="grid" x1="0" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}"/>`).join('');
  const bars = months.map((m, i) => {
    const x = i * gw + gw / 2;
    return `<g><title>${esc(m.full)}: uscite ${money(m.exp)}, entrate ${money(m.inc)}</title>
      <rect x="${x - bw - 1}" y="${y(m.exp)}" width="${bw}" height="${top + h - y(m.exp)}" rx="2" fill="var(--exp)"/>
      <rect x="${x + 1}" y="${y(m.inc)}" width="${bw}" height="${top + h - y(m.inc)}" rx="2" fill="var(--inc)"/>
      <text x="${x}" y="${H - 5}" text-anchor="middle">${esc(m.label.toUpperCase())}</text></g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Uscite ed entrate negli ultimi 12 mesi">
    ${grid}<text x="${W}" y="${top - 4}" text-anchor="end">${esc(money(max))}</text>${bars}</svg>`;
}

/* ---------------- Categorie ---------------- */

function renderCategories(v) {
  const tree = flatTree(ui.catType);
  const month = today().slice(0, 7);
  const counts = new Map();
  for (const t of data.transactions) counts.set(t.categoryId, (counts.get(t.categoryId) || 0) + 1);
  v.innerHTML = `
    <div class="seg" role="group" aria-label="Tipo di categoria">
      <button class="e" data-act="cat-type" data-v="expense" aria-pressed="${ui.catType === 'expense'}">Spese</button>
      <button class="i" data-act="cat-type" data-v="income" aria-pressed="${ui.catType === 'income'}">Entrate</button>
    </div>
    <button class="btn primary block" data-act="new-cat" data-v="">+ Nuova categoria principale</button>
    <p class="muted small">${tree.length} categorie. Tocca una categoria per modificarla, «+» per aggiungere una sottocategoria (senza limiti di profondità).</p>
    <section class="card" style="padding:4px 12px">
      ${tree.length ? `<ul class="rows tree">${tree.map(({ cat: c, depth }) => {
        const n = counts.get(c.id) || 0;
        let budget = '';
        if (c.budget) { const b = budgetState(spentInMonth(c.id, month), c.budget); budget = `<span class="tag" style="${b.cls === 'over' ? 'background:var(--exp-soft);color:var(--exp-ink)' : ''}">${money(c.budget)}/mese</span>`; }
        return `<li style="padding-left:${Math.min(depth, 6) * 18}px"><div class="row">
          <span class="bubble" style="--c:${c.color}">${esc(c.icon)}</span>
          <button class="name" style="border:0;background:none;padding:0;text-align:left;min-width:0;display:block" data-act="edit-cat" data-v="${c.id}">
            <span class="txt" style="display:block">${esc(c.name)}</span><span class="sub" style="display:block">${n} moviment${n === 1 ? 'o' : 'i'}</span></button>
          ${budget || '<span></span>'}
          <button class="add-sub" data-act="new-cat" data-v="${c.id}" aria-label="Aggiungi sottocategoria a ${esc(c.name)}">+</button>
        </div></li>`;
      }).join('')}</ul>` : '<div class="empty">Nessuna categoria.</div>'}
    </section>`;
}

/* ---------------- Impostazioni ---------------- */

function renderSettings(v) {
  v.innerHTML = `
    <section class="card">
      <h2>Generale</h2>
      <label class="field"><span>Valuta</span>
        <select id="currency">${CURRENCIES.map(([k, l]) => `<option value="${k}" ${data.currency === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </label>
      <p class="muted small">${data.transactions.length} movimenti · ${data.categories.length} categorie. I dati sono salvati solo su questo dispositivo: esporta un backup ogni tanto.</p>
    </section>
    <section class="card settings-list">
      <h2>Esporta</h2>
      <button class="btn block" data-act="export-csv"><span>Esporta movimenti in CSV<small>Apribile con Excel, Numbers, Google Fogli</small></span>⬇️</button>
      <button class="btn block" data-act="export-json"><span>Backup completo (JSON)<small>Categorie, budget e movimenti</small></span>💾</button>
    </section>
    <section class="card settings-list">
      <h2>Importa</h2>
      <button class="btn block" data-act="import-csv"><span>Importa movimenti da CSV<small>Colonne: Data; Tipo; Importo; Categoria; Note</small></span>⬆️</button>
      <button class="btn block" data-act="import-json"><span>Ripristina backup (JSON)<small>Sostituisce tutti i dati attuali</small></span>♻️</button>
    </section>
    <section class="card settings-list">
      <h2>Altro</h2>
      <button class="btn block" data-act="demo"><span>Aggiungi dati di esempio<small>6 mesi di movimenti casuali per provare grafici e budget</small></span>🧪</button>
      <button class="btn block danger" data-act="reset"><span>Cancella tutti i dati<small>Riparte dalle categorie predefinite</small></span>🗑️</button>
    </section>
    <p class="muted small" style="text-align:center">BuffoTracker · web app installabile (PWA)</p>`;
  $('#currency').addEventListener('change', e => { data.currency = e.target.value; persist(); toast('Valuta aggiornata'); });
}

/* ---------------- Sheet (pannello modale) ---------------- */

let sheetOnClose = null;
function openSheet(html, mount) {
  const b = $('#sheetBackdrop'), s = $('#sheet');
  s.innerHTML = `<div class="grab"></div>${html}`;
  b.hidden = false;
  requestAnimationFrame(() => b.classList.add('open'));
  mount && mount(s);
}
function closeSheet() {
  const b = $('#sheetBackdrop');
  b.classList.remove('open');
  setTimeout(() => { if (!b.classList.contains('open')) { b.hidden = true; $('#sheet').innerHTML = ''; } }, 220);
  sheetOnClose && sheetOnClose();
  sheetOnClose = null;
}
$('#sheetBackdrop').addEventListener('click', e => { if (e.target.id === 'sheetBackdrop') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheetBackdrop').hidden) closeSheet(); });

/* ---------------- Form movimento ---------------- */

function defaultDate() {
  const r = periodRange(ui.period, ui.anchor), t = today();
  return t >= r.start && t <= r.end ? t : ui.period === 'all' ? t : r.start;
}

function openTxForm(tx, opts = {}) {
  const isNew = !tx;
  const f = {
    type: tx?.type || opts.type || 'expense',
    amount: tx ? centsToInput(tx.amount) : '',
    categoryId: tx?.categoryId || opts.categoryId || null,
    date: tx?.date || defaultDate(),
    note: tx?.note || '',
  };
  if (f.categoryId && catMap.get(f.categoryId)?.type !== f.type) f.categoryId = null;
  let pickParent = f.categoryId ? (hasChildren(f.categoryId) ? f.categoryId : catMap.get(f.categoryId).parentId) : null;
  let query = '';
  let creating = false;

  openSheet(`
    <div class="sheet-head"><h3>${isNew ? 'Nuovo movimento' : 'Modifica movimento'}</h3><button class="icon-btn" data-close aria-label="Chiudi">✕</button></div>
    <form id="txForm" autocomplete="off">
      <div class="seg" role="group" aria-label="Tipo">
        <button type="button" class="e" data-type="expense">Spesa</button>
        <button type="button" class="i" data-type="income">Entrata</button>
      </div>
      <input class="amount-input num" id="txAmount" inputmode="decimal" placeholder="0,00" value="${esc(f.amount)}" aria-label="Importo">
      <div class="picker" id="picker"></div>
      <div class="field-row" style="margin-top:12px">
        <label class="field"><span>Data</span><input type="date" id="txDate" value="${f.date}" required></label>
        <label class="field"><span>Nota</span><input id="txNote" value="${esc(f.note)}" placeholder="Facoltativa" maxlength="200"></label>
      </div>
      <div class="btn-row" style="margin-top:16px">
        ${isNew ? '' : '<button type="button" class="btn danger" id="txDelete">Elimina</button>'}
        <button type="submit" class="btn primary">Salva</button>
      </div>
    </form>`, s => {
    const amountEl = $('#txAmount', s);
    const paintType = () => {
      $$('[data-type]', s).forEach(b => b.setAttribute('aria-pressed', b.dataset.type === f.type));
      amountEl.className = `amount-input num ${f.type === 'expense' ? 'exp' : 'inc'}`;
    };
    const paintPicker = () => {
      const p = $('#picker', s);
      const sel = f.categoryId && catMap.get(f.categoryId);
      let body;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const res = flatTree(f.type).filter(x => x.cat.name.toLowerCase().includes(q)).slice(0, 30);
        body = res.length ? `<ul class="rows flat-list">${res.map(({ cat: c }) => `<li><button type="button" class="row" data-pick="${c.id}">
          <span class="bubble" style="--c:${c.color}">${esc(c.icon)}</span><span class="name"><span class="txt">${esc(pathName(c.id))}</span></span><span></span></button></li>`).join('')}</ul>`
          : `<div class="empty small">Nessuna categoria trovata. <button type="button" class="chip" data-new-from-query>Crea «${esc(query.trim())}»</button></div>`;
      } else {
        const list = childrenOf(pickParent, f.type);
        const crumbs = pickParent ? `<div class="crumbs"><button type="button" data-up>‹ Indietro</button><span class="sep">·</span>${ancestors(pickParent).map(c => `<span>${esc(c.name)}</span>`).join('<span class="sep">›</span>')}</div>` : '';
        body = `${crumbs}<div class="tiles">${list.map(c => `<button type="button" class="tile ${f.categoryId === c.id ? 'sel' : ''}" data-pick="${c.id}">
            ${hasChildren(c.id) ? `<span class="more">${childrenOf(c.id).length} ›</span>` : ''}
            <span class="bubble" style="--c:${c.color}">${esc(c.icon)}</span><span class="tn">${esc(c.name)}</span></button>`).join('')}
            <button type="button" class="tile new" data-new><span class="bubble" style="--c:var(--accent)">＋</span><span class="tn">${pickParent ? 'Sotto&shy;categoria' : 'Nuova'}</span></button>
          </div>
          ${creating ? `<div class="picker-top" style="margin-top:10px"><input id="newCatName" placeholder="Nome ${pickParent ? 'sottocategoria di ' + esc(catMap.get(pickParent).name) : 'nuova categoria'}" maxlength="60"><button type="button" class="chip active" data-create>Crea</button></div>` : ''}`;
      }
      p.innerHTML = `
        <div class="picker-top"><input type="search" id="catQuery" placeholder="Cerca categoria…" value="${esc(query)}" aria-label="Cerca categoria"></div>
        <div class="picked">Categoria: ${sel ? `<b>${esc(sel.icon)} ${esc(pathName(sel.id))}</b>` : '<span class="muted">scegline una</span>'}</div>
        ${body}`;
      const qEl = $('#catQuery', p);
      qEl.addEventListener('input', e => { query = e.target.value; const pos = e.target.selectionStart; paintPicker(); const n = $('#catQuery', s); n.focus(); n.setSelectionRange(pos, pos); });
      if (creating) { const n = $('#newCatName', p); n.focus(); n.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); createFromPicker(n.value); } }); }
    };
    const createFromPicker = name => {
      name = String(name || '').trim();
      if (!name) return;
      const parent = catMap.get(pickParent);
      const c = { id: uid(), type: f.type, name, icon: parent?.icon || '📦', color: parent?.color || PALETTE[data.categories.length % PALETTE.length], parentId: parent?.id || null, budget: null };
      data.categories.push(c);
      persist(); reindex();
      f.categoryId = c.id; creating = false; query = '';
      paintPicker();
      toast(`Categoria «${name}» creata`);
    };

    s.addEventListener('click', e => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-close')) return closeSheet();
      if (t.dataset.type) {
        if (f.type !== t.dataset.type) { f.type = t.dataset.type; f.categoryId = null; pickParent = null; query = ''; creating = false; }
        paintType(); paintPicker(); return;
      }
      if (t.dataset.pick) {
        f.categoryId = t.dataset.pick;
        if (hasChildren(f.categoryId)) pickParent = f.categoryId;
        else pickParent = catMap.get(f.categoryId).parentId;
        query = ''; creating = false;
        return paintPicker();
      }
      if (t.hasAttribute('data-up')) { pickParent = catMap.get(pickParent)?.parentId || null; creating = false; return paintPicker(); }
      if (t.hasAttribute('data-new')) { creating = !creating; return paintPicker(); }
      if (t.hasAttribute('data-create')) return createFromPicker($('#newCatName', s).value);
      if (t.hasAttribute('data-new-from-query')) { pickParent = null; return createFromPicker(query); }
      if (t.id === 'txDelete') {
        if (confirm('Eliminare questo movimento?')) {
          data.transactions = data.transactions.filter(x => x.id !== tx.id);
          persist(); closeSheet(); render(); toast('Movimento eliminato');
        }
      }
    });

    $('#txForm', s).addEventListener('submit', e => {
      e.preventDefault();
      const amount = parseAmount(amountEl.value);
      if (!Number.isFinite(amount) || amount <= 0) { amountEl.focus(); return toast('Inserisci un importo maggiore di zero', 'warn'); }
      if (!f.categoryId || !catMap.has(f.categoryId)) return toast('Scegli una categoria', 'warn');
      const date = $('#txDate', s).value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return toast('Data non valida', 'warn');
      const rec = { type: f.type, amount: Math.abs(amount), categoryId: f.categoryId, date, note: $('#txNote', s).value.trim() };
      if (isNew) data.transactions.push({ id: uid(), createdAt: Date.now(), ...rec });
      else Object.assign(data.transactions.find(x => x.id === tx.id), rec);
      if (!persist()) return;
      closeSheet();
      render();
      toast(isNew ? `${TYPE_LABEL[rec.type]} di ${money(rec.amount)} salvata` : 'Movimento aggiornato');
      if (rec.type === 'expense') budgetAlerts(rec.categoryId, rec.date);
    });

    paintType();
    paintPicker();
    if (isNew) setTimeout(() => amountEl.focus(), 250);
  });
}

function budgetAlerts(catId, date) {
  const month = date.slice(0, 7);
  for (const c of ancestors(catId).reverse()) {
    if (!c.budget) continue;
    const spent = spentInMonth(c.id, month);
    const b = budgetState(spent, c.budget);
    if (b.cls === 'over') toast(`⚠️ Budget superato per ${c.name}: ${money(spent)} su ${money(c.budget)}`, 'error', 6000);
    else if (b.cls === 'warn') toast(`${c.name}: hai usato il ${Math.round(b.pct * 100)}% del budget mensile`, 'warn', 5000);
  }
}

/* ---------------- Form categoria ---------------- */

function openCatForm(cat, opts = {}) {
  const isNew = !cat;
  const parentCat = catMap.get(cat ? cat.parentId : opts.parentId);
  const f = {
    name: cat?.name || '',
    icon: cat?.icon || parentCat?.icon || '📦',
    color: cat?.color || parentCat?.color || PALETTE[data.categories.length % PALETTE.length],
    parentId: cat ? cat.parentId : (opts.parentId || null),
    type: cat?.type || parentCat?.type || opts.type || 'expense',
    budget: cat?.budget ? centsToInput(cat.budget) : '',
  };
  const exclude = cat ? subtreeIds(cat.id) : new Set();
  const parents = flatTree(f.type, exclude);
  const txCount = cat ? data.transactions.filter(t => t.categoryId === cat.id).length : 0;
  const childCount = cat ? childrenOf(cat.id).length : 0;

  openSheet(`
    <div class="sheet-head"><h3>${isNew ? (parentCat ? 'Nuova sottocategoria' : 'Nuova categoria') : 'Modifica categoria'}</h3><button class="icon-btn" data-close aria-label="Chiudi">✕</button></div>
    <form id="catForm" autocomplete="off">
      <div style="display:flex;gap:12px;align-items:center">
        <span class="bubble" id="catPreview" style="--c:${f.color};width:56px;height:56px;font-size:28px;flex:none">${esc(f.icon)}</span>
        <label class="field" style="flex:1;margin:0"><span>Nome</span><input id="catName" value="${esc(f.name)}" maxlength="60" required placeholder="Es. Bollette"></label>
      </div>
      <label class="field"><span>Dentro a</span>
        <select id="catParent"><option value="">— Nessuna (categoria principale) —</option>
          ${parents.map(({ cat: c, depth }) => `<option value="${c.id}" ${f.parentId === c.id ? 'selected' : ''}>${' '.repeat(depth)}${esc(c.icon)} ${esc(c.name)}</option>`).join('')}
        </select></label>
      ${f.type === 'expense' ? `<label class="field"><span>Budget mensile (facoltativo)</span><input id="catBudget" inputmode="decimal" value="${esc(f.budget)}" placeholder="Es. 300,00"></label>
        <p class="muted small" style="margin-top:-6px">Il budget comprende anche le spese delle sottocategorie. Ricevi un avviso all'80% e al superamento.</p>` : ''}
      <div class="field"><span>Colore</span><div class="swatches">${PALETTE.map(c => `<button type="button" class="swatch" style="--c:${c}" data-color="${c}" aria-label="Colore ${c}" aria-pressed="${c === f.color}"></button>`).join('')}
        <input type="color" id="catColor" value="${f.color}" aria-label="Colore personalizzato" style="width:40px;height:32px;padding:0;border:0;background:none"></div></div>
      <div class="field"><span>Icona — scegli o scrivi un'emoji</span>
        <input id="catIcon" value="${esc(f.icon)}" maxlength="8" style="width:90px;text-align:center;font-size:20px">
        <div class="emojis">${EMOJIS.map(e => `<button type="button" data-emoji="${e}" aria-pressed="${e === f.icon}">${e}</button>`).join('')}</div></div>
      <div id="delPanel"></div>
      <div class="btn-row" style="margin-top:16px">
        ${isNew ? '' : '<button type="button" class="btn danger" id="catDelete">Elimina</button>'}
        <button type="submit" class="btn primary">Salva</button>
      </div>
    </form>`, s => {
    const preview = () => { const p = $('#catPreview', s); p.textContent = f.icon; p.style.setProperty('--c', f.color); };
    $('#catIcon', s).addEventListener('input', e => { f.icon = e.target.value.trim() || '📦'; $$('[data-emoji]', s).forEach(b => b.setAttribute('aria-pressed', b.dataset.emoji === f.icon)); preview(); });
    $('#catColor', s).addEventListener('input', e => { f.color = e.target.value; $$('[data-color]', s).forEach(b => b.setAttribute('aria-pressed', 'false')); preview(); });

    s.addEventListener('click', e => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-close')) return closeSheet();
      if (t.dataset.emoji) { f.icon = t.dataset.emoji; $('#catIcon', s).value = f.icon; $$('[data-emoji]', s).forEach(b => b.setAttribute('aria-pressed', b === t)); preview(); }
      if (t.dataset.color) { f.color = t.dataset.color; $('#catColor', s).value = f.color; $$('[data-color]', s).forEach(b => b.setAttribute('aria-pressed', b === t)); preview(); }
      if (t.id === 'catDelete') showDelete();
      if (t.id === 'delMove') {
        const target = $('#delTarget', s).value;
        if (!target) return toast('Scegli dove spostare i movimenti', 'warn');
        for (const tr of data.transactions) if (tr.categoryId === cat.id) tr.categoryId = target;
        for (const c of data.categories) if (c.parentId === cat.id) c.parentId = target;
        data.categories = data.categories.filter(c => c.id !== cat.id);
        persist(); closeSheet(); render(); toast(`«${cat.name}» eliminata, contenuto spostato in «${catMap.get(target)?.name || ''}»`);
      }
      if (t.id === 'delAll') {
        const ids = subtreeIds(cat.id);
        const n = data.transactions.filter(x => ids.has(x.categoryId)).length;
        if (!confirm(`Eliminare «${cat.name}», ${ids.size - 1} sottocategorie e ${n} movimenti? L'operazione non si può annullare.`)) return;
        data.transactions = data.transactions.filter(x => !ids.has(x.categoryId));
        data.categories = data.categories.filter(c => !ids.has(c.id));
        persist(); closeSheet(); render(); toast('Categoria eliminata');
      }
    });

    function showDelete() {
      if (!txCount && !childCount) {
        if (confirm(`Eliminare la categoria «${cat.name}»?`)) {
          data.categories = data.categories.filter(c => c.id !== cat.id);
          persist(); closeSheet(); render(); toast('Categoria eliminata');
        }
        return;
      }
      const targets = flatTree(cat.type, subtreeIds(cat.id));
      $('#delPanel', s).innerHTML = `<div class="notice">
        «${esc(cat.name)}» contiene ${txCount} moviment${txCount === 1 ? 'o' : 'i'} e ${childCount} sottocategori${childCount === 1 ? 'a' : 'e'}.
        ${targets.length ? `<label class="field"><span>Sposta tutto in</span><select id="delTarget">
          ${targets.map(({ cat: c, depth }) => `<option value="${c.id}" ${c.id === cat.parentId ? 'selected' : ''}>${' '.repeat(depth)}${esc(c.icon)} ${esc(c.name)}</option>`).join('')}</select></label>
          <button type="button" class="btn primary block" id="delMove">Sposta ed elimina</button>` : ''}
        <button type="button" class="btn danger block" id="delAll" style="margin-top:8px">Elimina tutto (anche i movimenti)</button></div>`;
      $('#delPanel', s).scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    $('#catForm', s).addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#catName', s).value.trim();
      if (!name) return toast('Dai un nome alla categoria', 'warn');
      let budget = null;
      const bEl = $('#catBudget', s);
      if (bEl && bEl.value.trim()) {
        budget = parseAmount(bEl.value);
        if (!Number.isFinite(budget) || budget <= 0) return toast('Budget non valido', 'warn');
      }
      const rec = { name, icon: f.icon || '📦', color: f.color, parentId: $('#catParent', s).value || null, budget };
      if (isNew) data.categories.push({ id: uid(), type: f.type, ...rec });
      else Object.assign(cat, rec);
      persist(); closeSheet(); render();
      toast(isNew ? `Categoria «${name}» creata` : 'Categoria aggiornata');
    });
    if (isNew) setTimeout(() => $('#catName', s).focus(), 250);
  });
}

/* ---------------- Import / export ---------------- */

function download(name, content, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const csvCell = v => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

function exportCSV() {
  const rows = [['Data', 'Tipo', 'Importo', 'Categoria', 'Note']];
  for (const t of [...data.transactions].sort((a, b) => a.date.localeCompare(b.date)))
    rows.push([t.date, TYPE_LABEL[t.type], centsToInput(t.amount), pathName(t.categoryId, ' > '), t.note || '']);
  download(`buffotracker-movimenti-${today()}.csv`, '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  toast(`Esportati ${rows.length - 1} movimenti`);
}
function exportJSON() {
  download(`buffotracker-backup-${today()}.json`, JSON.stringify(data, null, 2), 'application/json');
  toast('Backup scaricato');
}

function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : (firstLine.includes('\t') ? '\t' : ',');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
function parseDateLoose(s) {
  s = s.trim();
  let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${pad(+m[2])}-${pad(+m[1])}`; }
  return null;
}
function ensureCategoryPath(path, type) {
  const parts = path.split(/\s*[>›/]\s*/).map(s => s.trim()).filter(Boolean);
  if (!parts.length) parts.push('Altro');
  let parentId = null;
  for (const name of parts) {
    let c = childrenOf(parentId, type).find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!c) {
      const parent = catMap.get(parentId);
      c = { id: uid(), type, name, icon: parent?.icon || '📦', color: parent?.color || PALETTE[data.categories.length % PALETTE.length], parentId, budget: null };
      data.categories.push(c);
      reindex();
    }
    parentId = c.id;
  }
  return parentId;
}
function importCSV(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) return toast('Il file CSV è vuoto', 'warn');
  const head = rows[0].map(h => h.trim().toLowerCase());
  const col = (...names) => head.findIndex(h => names.some(n => h.startsWith(n)));
  const ci = { date: col('data', 'date'), type: col('tipo', 'type'), amount: col('importo', 'amount', 'valore'), cat: col('categoria', 'category'), note: col('note', 'nota', 'descr', 'memo') };
  if (ci.date < 0 || ci.amount < 0) return toast('Servono almeno le colonne «Data» e «Importo»', 'error', 6000);
  let ok = 0, skipped = 0;
  // Senza colonna «Tipo»: se ci sono importi negativi (tipico degli estratti conto) il segno decide, altrimenti sono tutte spese
  const signBased = ci.type < 0 && rows.slice(1).some(r => parseAmount(r[ci.amount]) < 0);
  for (const r of rows.slice(1)) {
    const date = parseDateLoose(r[ci.date] || '');
    const raw = parseAmount(r[ci.amount]);
    if (!date || !Number.isFinite(raw) || raw === 0) { skipped++; continue; }
    const tStr = ci.type >= 0 ? (r[ci.type] || '').trim().toLowerCase() : '';
    let type = 'expense';
    if (tStr) type = /^(entr|inc|ricav|guad|\+)/.test(tStr) ? 'income' : 'expense';
    else if (signBased) type = raw > 0 ? 'income' : 'expense';
    const categoryId = ensureCategoryPath(ci.cat >= 0 ? (r[ci.cat] || '') : '', type);
    data.transactions.push({ id: uid(), createdAt: Date.now(), type, amount: Math.abs(raw), categoryId, date, note: ci.note >= 0 ? (r[ci.note] || '').trim() : '' });
    ok++;
  }
  persist(); render();
  toast(`Importati ${ok} movimenti${skipped ? `, ${skipped} righe ignorate` : ''}`, skipped ? 'warn' : '', 5000);
}
function importJSON(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { return toast('File JSON non valido', 'error'); }
  if (!validData(d)) return toast('Questo file non è un backup di BuffoTracker', 'error');
  if (!confirm(`Ripristinare il backup (${d.transactions.length} movimenti, ${d.categories.length} categorie)? I dati attuali verranno sostituiti.`)) return;
  data = upgradeColors(d);
  persist(); ui.drill = null; ui.catFilter = null; render(); toast('Backup ripristinato');
}
function pickFile(accept, cb) {
  const inp = $('#fileInput');
  inp.accept = accept;
  inp.value = '';
  inp.onchange = () => {
    const file = inp.files[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => cb(String(rd.result));
    rd.onerror = () => toast('Impossibile leggere il file', 'error');
    rd.readAsText(file);
  };
  inp.click();
}

function addDemoData() {
  const leaves = data.categories.filter(c => c.type === 'expense' && !hasChildren(c.id));
  if (!leaves.length) return toast('Crea prima qualche categoria di spesa', 'warn');
  const incomeCats = data.categories.filter(c => c.type === 'income');
  const notes = ['', '', 'Supermercato', 'Con amici', 'Online', 'Mensile', ''];
  const now = new Date();
  let n = 0;
  for (let m = 5; m >= 0; m--) {
    const daysIn = m === 0 ? now.getDate() : new Date(now.getFullYear(), now.getMonth() - m + 1, 0).getDate();
    for (let i = 0; i < 28; i++) {
      const c = leaves[Math.floor(Math.random() * leaves.length)];
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1 + Math.floor(Math.random() * daysIn));
      data.transactions.push({ id: uid(), createdAt: Date.now(), type: 'expense', amount: Math.round((3 + Math.random() * Math.random() * 180) * 100), categoryId: c.id, date: iso(d), note: notes[i % notes.length] });
      n++;
    }
    if (incomeCats.length) {
      data.transactions.push({ id: uid(), createdAt: Date.now(), type: 'income', amount: 185000 + Math.round(Math.random() * 20000), categoryId: incomeCats.find(c => c.name === 'Stipendio')?.id || incomeCats[0].id, date: iso(new Date(now.getFullYear(), now.getMonth() - m, 1)), note: '' });
      n++;
    }
  }
  persist(); render(); toast(`Aggiunti ${n} movimenti di esempio`);
}

/* ---------------- Toast ---------------- */

function toast(msg, kind = '', ms = 3000) {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/* ---------------- Eventi globali ---------------- */

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  if (!t || t.closest('#sheet')) return;
  const v = t.dataset.v;
  switch (t.dataset.act) {
    case 'tab': ui.tab = v; if (v !== 'transactions') ui.catFilter = null; window.scrollTo(0, 0); break;
    case 'period': ui.period = v; break;
    case 'prev': shiftAnchor(-1); break;
    case 'next': shiftAnchor(1); break;
    case 'today': ui.anchor = today(); break;
    case 'privacy': ui.privacy = !ui.privacy; break;
    case 'ov-type': ui.ovType = v; ui.drill = null; break;
    case 'drill': ui.drill = v || null; break;
    case 'filter-cat': if (!v) return; ui.catFilter = v; ui.search = ''; ui.typeFilter = 'all'; ui.tab = 'transactions'; window.scrollTo(0, 0); break;
    case 'clear-cat': ui.catFilter = null; break;
    case 'type-filter': ui.typeFilter = v; break;
    case 'cat-type': ui.catType = v; break;
    case 'add': return openTxForm(null, { type: v, categoryId: ui.tab === 'overview' && v === ui.ovType ? ui.drill : ui.catFilter });
    case 'edit-tx': return openTxForm(data.transactions.find(x => x.id === v));
    case 'edit-cat': return openCatForm(catMap.get(v));
    case 'new-cat': return openCatForm(null, { parentId: v || null, type: ui.catType });
    case 'export-csv': return exportCSV();
    case 'export-json': return exportJSON();
    case 'import-csv': return pickFile('.csv,text/csv,text/plain', importCSV);
    case 'import-json': return pickFile('.json,application/json', importJSON);
    case 'demo': if (confirm('Aggiungere circa 170 movimenti di esempio negli ultimi 6 mesi?')) addDemoData(); return;
    case 'reset':
      if (confirm('Cancellare TUTTI i movimenti e le categorie? Ti consigliamo di esportare prima un backup.')) {
        data = seedData(); persist(); ui.drill = null; ui.catFilter = null; render(); toast('Dati cancellati');
      }
      return;
    default: return;
  }
  render();
});

/* ---------------- Avvio ---------------- */

// Sul telefono l'app resta spesso aperta in background: quando torna in primo piano riparte oscurata
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !ui.privacy) { ui.privacy = true; render(); }
});
try { if (!localStorage.getItem(STORE_KEY)) persist(); } catch (e) { /* storage bloccato */ }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
const IS_DEV = ['localhost', '127.0.0.1'].includes(location.hostname);
if (IS_DEV) {
  // Anteprima sul computer: niente cache offline e ricarica automatica quando cambia un file
  navigator.serviceWorker?.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
  const FILES = ['index.html', 'app.js', 'styles.css', 'manifest.webmanifest', 'icons/icon.svg'];
  let last = null;
  setInterval(async () => {
    try {
      const stamps = await Promise.all(FILES.map(f => fetch(f, { method: 'HEAD', cache: 'no-store' }).then(r => r.headers.get('Last-Modified'))));
      const sig = stamps.join('|');
      if (last && sig !== last) {
        await Promise.all(FILES.map(f => fetch(f, { cache: 'reload' })));
        location.reload();
      }
      last = sig;
    } catch (e) { /* server fermo: riprova al giro dopo */ }
  }, 1500);
} else if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
render();
