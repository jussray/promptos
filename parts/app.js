/* PromptOS — Full App Runtime
   State: stars, custom prompts, theme, last tab
   Persistence: session-only browser state with explicit Export / Import recovery
   Canonical runtime persistence authority: Founder Control Room (not connected here)
*/
(function(){
'use strict';

var PromptState = window.PromptOSState;
if (!PromptState) throw new Error('PromptOS state boundary failed to load');

/* ── 1. IN-MEMORY STATE (no localStorage — sandbox-safe) ──────────── */
var STATE = {
  stars: {},          // { [promptId]: true }
  custom: [],         // [{id,emoji,title,sub,cat,platforms,body,ts}]
  theme: 'dark',
  page: 'library',
  filter: 'all',
  search: '',
  recent: []          // session-only activity log for the home panel; never exported
};

// Saved custom prompts stay locked until a reviewed release flips this flag.
var CUSTOM_PROMPTS_UNLOCKED = false;
var personalSessionGeneration = 0;
// Preserve detached session data in memory; never expose it to another identity.
var detachedPersonalSessions = new Map();
var activePersonalSubject = null;
var libraryRevision = null;
var libraryBusy = null;
function durableLibraryEnabled(){ return window.PromptOSBilling?.durableLibrary === true; }
async function durableLibraryTransaction(subject,generation,change){
  if (generation !== personalSessionGeneration || !subject || libraryBusy) return false;
  if (activePersonalSubject && activePersonalSubject !== subject) return false;
  var task = {};
  libraryBusy = task;
  var current = function(){ return generation === personalSessionGeneration && libraryBusy === task; };
  try {
    if (libraryRevision === null) {
      var loaded = await window.PromptOSBilling.readLibrary();
      if (!current()) return false;
      activePersonalSubject = subject;
      libraryRevision = loaded.revision;
      STATE.custom = loaded.prompts;
      CUSTOM_PROMPTS_UNLOCKED = true;
      renderAll();
    }
    if (!change) return true;
    var next = change(STATE.custom.slice());
    var saved = await window.PromptOSBilling.writeLibrary(libraryRevision,next);
    if (!current()) return false;
    libraryRevision = saved.revision;
    STATE.custom = saved.prompts;
    renderAll();
    return true;
  } catch (error) {
    if (current()) {
      if (error.message === 'library revision conflict') {
        libraryRevision = null;
        CUSTOM_PROMPTS_UNLOCKED = false;
        STATE.custom = [];
        renderAll();
      }
      toast(change ? 'Prompt changes not saved. Retry after checking account storage.' : 'Account library unavailable. Try again.');
    }
    return false;
  } finally { if (libraryBusy === task) libraryBusy = null; }
}
async function hydrateDurableLibrary(){
  if (!durableLibraryEnabled() || libraryRevision !== null) return;
  var generation = personalSessionGeneration;
  var subject = await window.PromptOSBilling.admit();
  if (!subject || generation !== personalSessionGeneration) return;
  await durableLibraryTransaction(subject,generation,null);
}
function selectPersonalSubject(subject){
  if (typeof subject !== 'string' || !subject.startsWith('https://accounts.google.com#')) return false;
  if (activePersonalSubject === subject) return true;
  if (activePersonalSubject) detachedPersonalSessions.set(activePersonalSubject, STATE.custom);
  activePersonalSubject = subject;
  STATE.custom = detachedPersonalSessions.get(subject) || [];
  return true;
}

function serializeState(){
  return PromptState.serializeState({schemaVersion:PromptState.SCHEMA_VERSION,stars:STATE.stars,custom:CUSTOM_PROMPTS_UNLOCKED ? STATE.custom : [],theme:STATE.theme});
}

/* ── 2. BENCH DATA ────────────────────────────────────────────────── */
var BENCH = [
  {task:'Long-form research report',gpt:'★★★★☆',cla:'★★★★★',per:'★★★★☆',best:'Claude'},
  {task:'Code review / debug',gpt:'★★★★☆',cla:'★★★★★',per:'★★☆☆☆',best:'Claude'},
  {task:'Live web search',gpt:'★★★☆☆',cla:'★★☆☆☆',per:'★★★★★',best:'Perplexity'},
  {task:'System prompt engineering',gpt:'★★★★☆',cla:'★★★★★',per:'★★★☆☆',best:'Claude'},
  {task:'Multimodal image analysis',gpt:'★★★★★',cla:'★★★★☆',per:'★★☆☆☆',best:'ChatGPT'},
  {task:'Competitor / market research',gpt:'★★★☆☆',cla:'★★★☆☆',per:'★★★★★',best:'Perplexity'},
  {task:'Creative writing',gpt:'★★★★★',cla:'★★★★☆',per:'★★☆☆☆',best:'ChatGPT'},
  {task:'Data analysis + Python',gpt:'★★★★★',cla:'★★★★☆',per:'★★☆☆☆',best:'ChatGPT'},
  {task:'Structured XML/JSON output',gpt:'★★★★☆',cla:'★★★★★',per:'★★★☆☆',best:'Claude'},
  {task:'Real-time pricing / stock',gpt:'★★☆☆☆',cla:'★★☆☆☆',per:'★★★★★',best:'Perplexity'},
  {task:'Figma / Canva connector ops',gpt:'★★☆☆☆',cla:'★★★★★',per:'★☆☆☆☆',best:'Claude'},
  {task:'Shopify admin automation',gpt:'★★★☆☆',cla:'★★★★★',per:'★★☆☆☆',best:'Claude'}
];

/* ── 3. CATEGORY ACCENT COLOURS ──────────────────────────────────── */
var CAT_COLOR = {
  coding:   'var(--primary)',
  research: 'var(--accent-blue)',
  redteam:  'var(--accent-red)',
  system:   'var(--accent-purple)',
  design:   'var(--accent-orange)',
  ecom:     'var(--accent-green)',
  cloudflare:'var(--accent-yellow)',
  learning: 'var(--accent-blue)',
  growth:   'var(--accent-green)',
  ops:      'var(--text-muted)',
  custom:   'var(--accent-purple)'
};

/* ── 4. HELPERS ───────────────────────────────────────────────────── */
var _tid;
function toast(msg, dur){
  var el = document.getElementById('toast');
  if (!el) return;
  clearTimeout(_tid);
  el.textContent = msg;
  el.classList.add('show');
  _tid = setTimeout(function(){ el.classList.remove('show'); }, dur || 2200);
}

function copy(text){
  // Clipboard API exists only in secure contexts: on the public plain-HTTP
  // origin navigator.clipboard is undefined, and reading .writeText off it
  // throws synchronously (uncaught pageerror, no toast, proof's #mCopy step
  // starves). Same guard pattern as parts/p10-cont-ops-growth.js and
  // parts/p11-make-ui.mjs copyText: fall back to the textarea +
  // execCommand path, which works on insecure origins.
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function(){ toast('<b>Copied</b> to clipboard'); }).catch(function(){
      fallbackCopy(text);
    });
    return;
  }
  fallbackCopy(text);
}

function fallbackCopy(text){
  var ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select(); document.execCommand('copy');
  document.body.removeChild(ta); toast('<b>Copied</b>');
}

function applyTheme(t){
  document.documentElement.setAttribute('data-theme', t);
  var btn = document.getElementById('themeBtn');
  if (btn) btn.innerHTML = t === 'dark'
    ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>'
    : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>';
}

/* ── 4b. HOME PANELS (recent activity + truthful status; session-only) ── */
var RECENT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.4 3 7.6 7.5 9.5 4.5-1.9 7.5-5.1 7.5-9.5V6Z"/><path d="M9 11.5h6M9 14.5h4"/></svg>';
function recordRecent(id, action){
  id = String(id); if (!allPrompts().some(function(p){ return String(p.id) === id; })) return;
  STATE.recent = STATE.recent.filter(function(r){ return r.id !== id; });
  STATE.recent.unshift({ id: id, action: action, ts: Date.now() });
  if (STATE.recent.length > 4) STATE.recent.length = 4;
  renderHome();
}
function agoText(ts){
  var m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  return Math.floor(m / 60) + ' h ago';
}
function renderHome(){
  var list = qs('#homeRecent'); if (!list) return;
  var all = allPrompts();
  list.textContent = '';
  var shown = 0;
  STATE.recent.forEach(function(r){
    var p = all.find(function(x){ return String(x.id) === String(r.id); });
    if (!p) return;
    shown++;
    var li = document.createElement('li');
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'recent-row';
    var ic = document.createElement('span'); ic.className = 'recent-ic'; ic.innerHTML = RECENT_ICON;
    var tx = document.createElement('span'); tx.className = 'recent-text';
    var t = document.createElement('span'); t.className = 'recent-title'; t.textContent = p.title;
    var w = document.createElement('span'); w.className = 'recent-when'; w.textContent = agoText(r.ts);
    tx.appendChild(t); tx.appendChild(w);
    var a = document.createElement('span'); a.className = 'recent-tag t-' + r.action.toLowerCase(); a.textContent = r.action;
    b.appendChild(ic); b.appendChild(tx); b.appendChild(a);
    b.addEventListener('click', function(){ openModal(r.id); });
    li.appendChild(b); list.appendChild(li);
  });
  var empty = qs('#homeRecentEmpty'); if (empty) empty.hidden = shown > 0;
  var starred = Object.keys(STATE.stars).filter(function(k){ return STATE.stars[k]; }).length;
  var plats = new Set(); all.forEach(function(p){ (p.platforms||[]).forEach(function(x){ plats.add(x); }); });
  var set = function(sel, v){ var el = qs(sel); if (el) el.textContent = v; };
  set('#hsPrompts', all.length); set('#hsStarred', starred);
  set('#hsCustom', STATE.custom.length); set('#hsPlatforms', plats.size);
}

/* ── Mockup pieces: established prompts + status strip. Rollback: delete through wireEstablished's end + its boot() call. ── */
function goTo(page){
  var tab = document.querySelector('.mobile-nav [data-page="'+page+'"], .sidebar [data-page="'+page+'"]');
  if (tab) { tab.click(); return true; }
  if (qs('#page-'+page)) { switchPage(page); return true; }
  return false;
}
function wireEstablished(){
  var all = allPrompts();
  document.querySelectorAll('.est-row[data-est]').forEach(function(btn){
    var id = parseInt(btn.dataset.est, 10);
    var p = all.find(function(x){ return x.id === id; });
    if (!p) {
      // the card names a prompt this build doesn't ship: say so instead of opening nothing
      btn.disabled = true;
      var miss = document.createElement('span'); miss.className = 'est-missing'; miss.textContent = 'Not in this build';
      var tx = btn.querySelector('.est-text'); if (tx) tx.appendChild(miss);
      return;
    }
    var sub = btn.querySelector('.est-text small'); if (sub && p.sub) sub.textContent = p.sub;
    var label = btn.querySelector('.est-text b');
    btn.setAttribute('aria-label', (label ? label.textContent : p.title) + ': opens ' + p.title);
    btn.title = 'Opens ' + p.title;
    btn.addEventListener('click', function(){ openModal(id); });
  });
  document.querySelectorAll('[data-go]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var page = btn.dataset.go;
      if (!goTo(page)) { toast('That view is not available in this build'); return; }
      if (btn.dataset.q) { var s = qs('#search'); if (s) { s.value = btn.dataset.q; s.dispatchEvent(new Event('input')); } }
      if (page === 'library') setTimeout(function(){ var g = qs('#grid'); if (g && g.scrollIntoView) g.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    });
  });
  // catalog count mirrors the canonical count pill written by src/catalog-ui.js
  var pill = qs('#countPill'), ssCat = qs('#ssCatalog');
  function syncCatalog(){
    var m = pill && /([\d,]+)\s*recipes/i.exec(pill.textContent || '');
    if (m && ssCat) { ssCat.textContent = m[1] + ' recipes'; return true; }
    return false;
  }
  if (pill && ssCat && !syncCatalog()) {
    var mo = new MutationObserver(function(){ if (syncCatalog()) mo.disconnect(); });
    mo.observe(pill, { childList: true, characterData: true, subtree: true });
    setTimeout(function(){ if (!syncCatalog()) { mo.disconnect(); ssCat.textContent = 'Catalog unavailable'; } }, 10000);
  }
}

function allPrompts(){
  var base = (typeof PROMPTS !== 'undefined') ? PROMPTS : [];
  var custom = (CUSTOM_PROMPTS_UNLOCKED ? STATE.custom : []).map(function(p){
    return { id: p.id, emoji: p.emoji||'✨', title: p.title, sub: p.sub||'', cat: 'custom',
      platforms: Array.isArray(p.platforms) ? p.platforms : String(p.platforms||'chatgpt').split(',').map(function(x){ return x.trim(); }),
      notes: '', versions: { chatgpt: p.body||'' }, _custom: true };
  });
  return base.concat(custom);
}

/* ── 5. RENDER LIBRARY ────────────────────────────────────────────── */
function renderAll(){
  renderStats(); renderChips(); renderGrid();
  renderCustomList(); renderBench();
  updateCounts(); renderHome();
}

function renderStats(){
  var all = allPrompts();
  var starred = Object.keys(STATE.stars).filter(function(k){ return STATE.stars[k]; }).length;
  var plats = new Set();
  all.forEach(function(p){ (p.platforms||[]).forEach(function(pl){ plats.add(pl); }); });
  qs('#statTotal').textContent  = all.length;
  qs('#statStar').textContent   = starred;
  qs('#statCustom').textContent = STATE.custom.length;
  qs('#statPlatforms').textContent = plats.size;
  qs('#countPill').textContent  = all.length + ' prompts';
}

function renderChips(){
  var all = allPrompts();
  var cats = {};
  all.forEach(function(p){ cats[p.cat] = (cats[p.cat]||0)+1; });
  var order = ['all','⭐ starred','coding','research','redteam','system','design','ecom','cloudflare','learning','growth','ops','custom'];
  var el = qs('#chips'); if (!el) return;
  el.innerHTML = '';
  order.forEach(function(c){
    if (c === 'all') { var n = all.length; }
    else if (c === '⭐ starred') { var n = Object.keys(STATE.stars).filter(function(k){return STATE.stars[k];}).length; if (!n) return; }
    else { var n = cats[c]; if (!n) return; }
    var b = document.createElement('button');
    b.className = 'chip' + (STATE.filter === c ? ' active' : '') + (c==='⭐ starred'?' c-star':'');
    b.textContent = c + ' ' + n;
    b.addEventListener('click', function(){
      STATE.filter = c; STATE.search = ''; qs('#search').value = '';
      renderChips(); renderGrid();
    });
    el.appendChild(b);
  });
}

function filteredPrompts(){
  var all = allPrompts();
  var q = STATE.search.toLowerCase();
  return all.filter(function(p){
    if (STATE.filter === '⭐ starred') { if (!STATE.stars[p.id]) return false; }
    else if (STATE.filter !== 'all') { if (p.cat !== STATE.filter) return false; }
    if (!q) return true;
    return (p.title+' '+p.sub+' '+(p.notes||'')+(p.cat||'')).toLowerCase().indexOf(q) > -1;
  });
}

function renderGrid(){
  var el = qs('#grid'); if (!el) return;
  var list = filteredPrompts();
  if (!list.length) { el.innerHTML = '<div class="empty">No prompts match — try a different filter or search.</div>'; return; }
  el.innerHTML = '';
  list.forEach(function(p){
    var accent = CAT_COLOR[p.cat] || 'var(--primary)';
    var starred = STATE.stars[p.id];
    var plats = (p.platforms||[]).slice(0,3);
    var preview = firstVersion(p);
    var card = document.createElement('div');
    card.className = 'pcard'; card.style.setProperty('--pa', accent);
    card.innerHTML =
      '<div class="top"><span class="emoji">'+esc(p.emoji||'📝')+'</span>'+
      '<div style="min-width:0"><h3>'+esc(p.title)+'</h3><div class="sub">'+esc(p.sub||'')+'</div></div>'+
      '<button class="star-btn'+(starred?' on':'')+'" data-id="'+esc(p.id)+'" title="Star">'+(starred?'★':'☆')+'</button></div>'+
      '<div class="badges">'+
        '<span class="badge cat">'+esc(p.cat)+'</span>'+
        plats.map(function(pl){ return '<span class="badge">'+esc(pl)+'</span>'; }).join('')+
      '</div>'+
      (preview ? '<div class="snippet">'+esc(preview.slice(0,300))+'</div>' : '')+
      '<div class="foot"><span class="kind">'+(p._custom?'custom':'library')+'</span>'+
      '<button class="mini-btn push" data-open="'+esc(p.id)+'">Open →</button></div>';
    el.appendChild(card);
  });
  el.querySelectorAll('.star-btn').forEach(function(btn){
    btn.addEventListener('click', function(e){ e.stopPropagation(); toggleStar(btn.dataset.id); });
  });
  el.querySelectorAll('[data-open]').forEach(function(btn){
    btn.addEventListener('click', function(e){ e.stopPropagation(); openModal(btn.dataset.open); });
  });
  el.querySelectorAll('.pcard').forEach(function(card){
    card.addEventListener('click', function(){
      var btn = card.querySelector('[data-open]');
      if (btn) openModal(btn.dataset.open);
    });
  });
}

function firstVersion(p){
  if (!p.versions) return '';
  var keys = Object.keys(p.versions);
  return keys.length ? (p.versions[keys[0]]||'') : '';
}

function esc(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function qs(sel){ return document.querySelector(sel); }

/* ── 6. STARS ─────────────────────────────────────────────────────── */
function toggleStar(id){
  id = String(id);
  if (!allPrompts().some(function(p){ return String(p.id) === id; })) return;
  STATE.stars[id] = !STATE.stars[id];
  if (!STATE.stars[id]) delete STATE.stars[id]; else recordRecent(id, 'Saved');
  renderStats(); renderChips(); renderGrid();
  var mStar = qs('#mStar');
  if (mStar && mStar.dataset.id == id) {
    mStar.classList.toggle('on', !!STATE.stars[id]);
    mStar.textContent = STATE.stars[id] ? '★' : '☆';
    mStar.setAttribute('aria-pressed', STATE.stars[id] ? 'true' : 'false');
    mStar.setAttribute('aria-label', STATE.stars[id] ? 'Remove prompt from starred' : 'Add prompt to starred');
  }
}

/* ── 7. MODAL ─────────────────────────────────────────────────────── */
var _openId = null;
var _openTab = null;

function openModal(id){
  var all = allPrompts();
  var p = all.find(function(x){ return String(x.id) === String(id); });
  if (!p) return;
  _openId = id;
  var versions = p.versions || {};
  var tabs = Object.keys(versions);
  _openTab = tabs[0] || null;

  qs('#mTitle').textContent = (p.emoji||'') + ' ' + p.title;
  qs('#mSub').textContent = p.sub||'';
  var noteEl = qs('#mNote'); var noteTxt = qs('#mNoteText');
  if (p.notes) { noteTxt.textContent = p.notes; noteEl.hidden = false; } else { noteEl.hidden = true; }

  var mStar = qs('#mStar');
  mStar.dataset.id = id;
  mStar.classList.toggle('on', !!STATE.stars[id]);
  mStar.textContent = STATE.stars[id] ? '★' : '☆';

  renderModalTabs(tabs, versions);
  qs('#modalWrap').classList.add('open');
  document.body.style.overflow = 'hidden';
  recordRecent(id, 'Opened');
}

function renderModalTabs(tabs, versions){
  var tabEl = qs('#mTabs'); var bodyEl = qs('#mBody');
  tabEl.innerHTML = '';
  tabs.forEach(function(tab){
    var btn = document.createElement('button');
    btn.className = 'ptab' + (tab === _openTab ? ' active' : '');
    btn.textContent = tab;
    btn.addEventListener('click', function(){
      _openTab = tab;
      tabEl.querySelectorAll('.ptab').forEach(function(b){ b.classList.remove('active'); });
      btn.classList.add('active');
      bodyEl.textContent = versions[tab]||'';
    });
    tabEl.appendChild(btn);
  });
  bodyEl.textContent = _openTab ? (versions[_openTab]||'') : '';
}

function closeModal(){
  qs('#modalWrap').classList.remove('open');
  document.body.style.overflow = '';
  _openId = null;
}

/* ── 8. BUILDER ───────────────────────────────────────────────────── */
var BUILDER_TEMPLATES = {
  coding: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a senior software engineer working in '+r+'\n\nTask: '+task+'\n\nConstraints: '+constraints+'\n\nReturn: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nSenior engineer in '+r+'\n</role>\n\n<objective>'+task+'</objective>\n\n<constraints>\n'+constraints+'\n</constraints>\n\n<output_format>\n'+fmt+'\n</output_format>'; }
  },
  research: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a founder-grade research analyst.\n\nScope: '+r+'\nResearch goal: '+task+'\nConstraints: '+constraints+'\nReturn: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nFounder-grade research analyst\n</role>\n\n<objective>'+task+'</objective>\n\n<context>\nScope: '+r+'\n</context>\n\n<constraints>'+constraints+'</constraints>\n\n<output_format>'+fmt+'</output_format>'; }
  },
  redteam: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a red-team security auditor.\n\nTarget system: '+r+'\nTask: '+task+'\nConstraints: '+constraints+'\nOutput: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nRed-team security auditor\n</role>\n\n<objective>'+task+'</objective>\n\n<context>\nTarget: '+r+'\n</context>\n\n<constraints>'+constraints+'</constraints>\n\n<output_format>'+fmt+'</output_format>'; }
  },
  system: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a platform architect.\n\nSystem: '+r+'\nTask: '+task+'\nConstraints: '+constraints+'\nOutput: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nPlatform architect\n</role>\n\n<objective>'+task+'</objective>\n\n<context>\nSystem: '+r+'\n</context>\n\n<constraints>'+constraints+'</constraints>\n\n<output_format>'+fmt+'</output_format>'; }
  },
  design: {
    chatgpt: function(r,task,constraints,fmt){ return 'You are a product designer.\n\nProject: '+r+'\nTask: '+task+'\nConstraints: '+constraints+'\nOutput: '+fmt; },
    claude: function(r,task,constraints,fmt){ return '<role>\nProduct designer\n</role>\n\n<objective>'+task+'</objective>\n\n<context>\nProject: '+r+'\n</context>\n\n<constraints>'+constraints+'</constraints>\n\n<output_format>'+fmt+'</output_format>'; }
  }
};

/* Council + tool platforms. Each entry shapes the same four builder fields
   (context, task, constraints, output) the way that surface reads best.
   Granola and Obsidian are context surfaces, not general chat models: Granola
   only knows what was said in a meeting, Obsidian only knows the vault. */
var PACK_ROLES = { coding:['senior software engineer','Repo'], research:['founder-grade research analyst','Scope'], redteam:['red-team security auditor','Target'], system:['platform architect','System'], design:['product designer','Project'] };
var PLATFORM_FORMATS = {
  gemini: function(role,label,r,task,con,fmt){ return '## Role\n'+role+'\n\n## '+label+'\n'+r+'\n\n## Task\n'+task+'\n\n## Constraints\n'+con+'\n\n## Output format\n'+fmt; },
  muse: function(role,label,r,task,con,fmt){ return 'You are a '+role+'. Work in short, checkable steps.\n\n'+label+': '+r+'\nTask: '+task+'\nConstraints: '+con+'\n\nReturn: '+fmt+'\nFlag anything you could not verify.'; },
  meta: function(role,label,r,task,con,fmt){ return 'Act as a '+role+'.\n\n'+label+': '+r+'\nWhat I need: '+task+'\nKeep to: '+con+'\nAnswer as: '+fmt; },
  deepseek: function(role,label,r,task,con,fmt){ return 'Role: '+role+'.\n'+label+': '+r+'\nTask: '+task+'\nConstraints: '+con+'\nShow the key reasoning steps, then give the final answer as: '+fmt; },
  granola: function(role,label,r,task,con,fmt){ return 'Using only what was said in this meeting (notes and transcript), act as a '+role+'.\n\n'+label+': '+r+'\nTask: '+task+'\nConstraints: '+con+'\nIf something was not discussed, write "not discussed" rather than guessing. Quote the speaker where it matters.\nReturn: '+fmt; },
  obsidian: function(role,label,r,task,con,fmt){ return 'Act as a '+role+' and return one ready-to-save Obsidian note.\n\n'+label+': '+r+'\nTask: '+task+'\nConstraints: '+con+'\n\nNote requirements:\n- YAML frontmatter with title, date, tags and status\n- [[wikilinks]] to related notes, only where the vault would plausibly have them\n- Body in markdown, sections as: '+fmt+'\n- Put open questions in a final "## Open" list'; }
};

function buildPrompt(){
  var pack = qs('#bPack').value;
  var plat = qs('#bPlatform').value.toLowerCase();
  var repo = qs('#bRepo').value.trim();
  var task = qs('#bTask').value.trim();
  var con  = qs('#bConstraints').value.trim();
  var fmt  = qs('#bFormat').value;
  var tpls = BUILDER_TEMPLATES[pack];
  if (!tpls) return 'No template for pack: ' + pack;
  var fmtFn = PLATFORM_FORMATS[plat];
  if (fmtFn && PACK_ROLES[pack]) return fmtFn(PACK_ROLES[pack][0], PACK_ROLES[pack][1], repo, task, con, fmt);
  var fn = tpls[plat] || tpls['chatgpt'];
  return fn(repo, task, con, fmt);
}

function renderBuilder(){
  var out = qs('#builderOut');
  if (out) out.textContent = buildPrompt();
}

/* ── 9. FREESTYLE (rule-based generator) ─────────────────────────── */
var FS_CATS = {
  debug:    ['debug','fix','error','crash','broken','bug','exception','fail'],
  security: ['auth','security','token','permission','role','trust','vuln','xss','injection'],
  review:   ['review','audit','check','inspect','assess','evaluate'],
  plan:     ['plan','architect','design','structure','roadmap','strategy','migrate'],
  research: ['research','market','competitor','analyse','analyze','investigate','compare'],
  copy:     ['write','copy','landing','email','headline','content','post','message'],
  data:     ['data','sql','query','schema','database','analytics'],
  ops:      ['ops','deploy','ci','pipeline','monitor','infra','cost','spend'],
  growth:   ['growth','funnel','conversion','retention','onboard','acquisition','experiment']
};

function inferCat(q){
  q = q.toLowerCase();
  var scores = {};
  Object.keys(FS_CATS).forEach(function(cat){
    FS_CATS[cat].forEach(function(kw){ if (q.indexOf(kw)>-1) scores[cat]=(scores[cat]||0)+1; });
  });
  var best = Object.keys(scores).sort(function(a,b){ return scores[b]-scores[a]; })[0];
  return best || 'coding';
}

var FS_EMOJIS = { debug:'🐛', security:'🔐', review:'🔍', plan:'🗺️', research:'🔬', copy:'✏️', data:'📊', ops:'⚙️', growth:'📈', coding:'💻' };

function generateFreestyle(ask, plats){
  var cat = inferCat(ask);
  var emoji = FS_EMOJIS[cat] || '✨';
  var title = ask.length > 55 ? ask.slice(0,52)+'…' : ask;
  var sub = cat + ' · freestyle';
  var notes = 'Generated from: "' + ask + '"';
  var versions = {};
  var catLabel = cat.charAt(0).toUpperCase()+cat.slice(1);

  if (plats.indexOf('chatgpt')>-1 || plats.indexOf('claude')>-1 || plats.indexOf('perplexity')>-1) {
    var base = 'Task: ' + ask + '\n\nInstructions:\n1. Understand the full scope before acting.\n2. Ask one clarifying question if the task is ambiguous.\n3. Provide diagnosis before any fix or output.\n4. Be specific — no generic advice.\n5. Flag risks or assumptions clearly.';
    if (plats.indexOf('chatgpt')>-1) versions.chatgpt = base;
    if (plats.indexOf('claude')>-1)  versions.claude  = '<role>\nExpert '+catLabel+' advisor\n</role>\n\n<objective>\n'+ask+'\n</objective>\n\n<instructions>\n1. Understand full scope before acting.\n2. Ask one clarifying question if ambiguous.\n3. Diagnose before fixing.\n4. Be specific — no generic advice.\n5. Flag risks and assumptions.\n</instructions>';
    if (plats.indexOf('perplexity')>-1) versions.perplexity = 'Research this and return current, sourced answers:\n\n' + ask + '\n\nRequirements:\n- Cite sources\n- Prioritise 2024-2026 data\n- Flag any conflicting findings';
  }
  if (plats.indexOf('gemini')>-1)   versions.gemini   = '## Role\nExpert '+catLabel+' advisor\n\n## Task\n'+ask+'\n\n## Instructions\n1. Understand the full scope before acting.\n2. Diagnose before fixing.\n3. Be specific; no generic advice.\n4. Separate verified facts from assumptions.\n\n## Output format\nDiagnosis, then the smallest correct action, then risks.';
  if (plats.indexOf('muse')>-1)     versions.muse     = 'You are an expert '+catLabel+' advisor. Work in short, checkable steps.\n\nTask: '+ask+'\n\n1. State what you understand the task to be.\n2. Diagnose before any fix.\n3. Give the smallest correct action.\n4. Flag anything you could not verify.';
  if (plats.indexOf('meta')>-1)     versions.meta     = 'Act as an expert '+catLabel+' advisor.\n\nWhat I need: '+ask+'\n\nGive me the diagnosis first, then the smallest fix, then what could still go wrong. Keep it specific.';
  if (plats.indexOf('deepseek')>-1) versions.deepseek = 'Task: '+ask+'\n\nWork through the problem step by step, showing the key reasoning. Then give a final answer with: the diagnosis, the smallest correct action, and the main risk. State any assumption you had to make.';
  if (plats.indexOf('granola')>-1)  versions.granola  = 'Using only what was said in this meeting (notes and transcript):\n\n'+ask+'\n\nQuote the speaker where it matters. If something was not discussed, write "not discussed" instead of guessing. End with decisions made, open questions and owners.';
  if (plats.indexOf('obsidian')>-1) versions.obsidian = 'Return one ready-to-save Obsidian note for this:\n\n'+ask+'\n\nRequirements:\n- YAML frontmatter: title, date, tags, status\n- [[wikilinks]] to related notes only where the vault would plausibly have them\n- Sections: Context, Findings, Next actions\n- A final "## Open" list of unanswered questions';
  if (plats.indexOf('figma')>-1)   versions.figma   = '<role>\nFigma design assistant\n</role>\n\n<connector>Requires Figma connector in Claude.</connector>\n\n<objective>\n'+ask+'\n</objective>\n\n<instructions>\n1. Read the relevant frames first.\n2. Diagnose the issue.\n3. Propose changes with layer names.\n</instructions>';
  if (plats.indexOf('canva')>-1)   versions.canva   = '<role>\nCanva brand designer\n</role>\n\n<connector>Requires Canva connector in Claude.</connector>\n\n<objective>\n'+ask+'\n</objective>\n\n<instructions>\n1. Confirm brand kit.\n2. Draft the asset.\n3. Describe before creating.\n</instructions>';
  if (plats.indexOf('shopify')>-1) versions.shopify = '<role>\nShopify commerce assistant\n</role>\n\n<connector>Requires Shopify connector in Claude.</connector>\n\n<objective>\n'+ask+'\n</objective>\n\n<instructions>\n1. Check current store state first.\n2. Propose change.\n3. Confirm before applying.\n</instructions>';

  return { emoji: emoji, title: title, sub: sub, cat: cat, notes: notes, platforms: plats, versions: versions };
}

/* ── 10. CUSTOM PROMPTS ───────────────────────────────────────────── */
async function saveCustomPrompt(title, sub, cat, platforms, body){
  var generation = personalSessionGeneration;
  // One server-side paid subscription check for every personal-prompt write.
  // Do not rely on a client-side flag or Google profile alone.
  var subject = window.PromptOSBilling && await window.PromptOSBilling.admit();
  if (!subject) {
    toast('Paid account required. Sign in / Upgrade in My Prompts.');
    return false;
  }
  if (generation !== personalSessionGeneration) return false;
  var record={id:'c_'+crypto.randomUUID(),emoji:'✨',title:title,sub:sub,cat:cat,platforms:platforms,body:body,ts:Date.now()};
  var validation=PromptState.validateState({custom:[record],theme:STATE.theme});
  if(!validation.ok||validation.findings.length){toast('Prompt rejected by safety validation');return false;}
  record=validation.value.custom[0];
  if(durableLibraryEnabled())return durableLibraryTransaction(subject,generation,function(prompts){return prompts.concat(record);});
  if(!selectPersonalSubject(subject))return false;
  CUSTOM_PROMPTS_UNLOCKED = true;
  STATE.custom.push(record);
  renderAll();
  return true;
}

async function deleteCustom(id){
  if (durableLibraryEnabled()) {
    var generation = personalSessionGeneration;
    var subject = await window.PromptOSBilling.admit();
    if (subject && generation === personalSessionGeneration)
      await durableLibraryTransaction(subject,generation,function(prompts){return prompts.filter(function(p){return p.id!==id;});});
    return;
  }
  STATE.custom = STATE.custom.filter(function(p){ return p.id !== id; });
  renderAll();
}

function renderCustomList(){
  var el = qs('#customList'); if (!el) return;
  el.dataset.libraryState = durableLibraryEnabled() ? (CUSTOM_PROMPTS_UNLOCKED && libraryRevision !== null ? 'ready' : 'unavailable') : 'session-only';
  var status = qs('#personalLibraryStatus');
  if (status && durableLibraryEnabled()) status.textContent = el.dataset.libraryState === 'ready'
    ? 'Account library loaded. Save and import changes require an acknowledged server write.'
    : 'Account library not loaded. Sign in again or retry once storage is available.';
  if (!CUSTOM_PROMPTS_UNLOCKED) { el.innerHTML = '<div style="color:var(--text-faint);font-family:var(--mono);font-size:12px;padding:10px">Saved prompts are locked in this build.</div>'; return; }
  if (!STATE.custom.length) { el.innerHTML = '<div style="color:var(--text-faint);font-family:var(--mono);font-size:12px;padding:10px">No saved prompts yet.</div>'; return; }
  el.innerHTML = '';
  STATE.custom.forEach(function(p){
    var item = document.createElement('div'); item.className = 'citem';
    item.innerHTML = '<div class="row"><strong>'+esc(p.title)+'</strong>'+
      '<button class="mini-btn" data-open-custom>Open</button>'+
      '<button class="mini-btn push" data-del="'+esc(p.id)+'">Delete</button></div>'+
      '<div style="font-size:11px;color:var(--text-faint);margin-top:4px;font-family:var(--mono)">'+esc(p.cat)+' · '+esc((p.platforms||[]).join(', '))+'</div>';
    el.appendChild(item);
    item.querySelector('[data-open-custom]').addEventListener('click', function(){ openModal(p.id); });
    item.querySelector('[data-del]').addEventListener('click', function(){
      if (confirm('Delete "'+p.title+'"?')) deleteCustom(p.id);
    });
  });
}

/* ── 11. BENCH ────────────────────────────────────────────────────── */
function renderBench(){
  var el = qs('#benchBody'); if (!el) return;
  el.innerHTML = '';
  BENCH.forEach(function(row){
    var tr = document.createElement('tr');
    tr.innerHTML = '<td>'+esc(row.task)+'</td>'+
      '<td class="stars col-gpt">'+row.gpt+'</td>'+
      '<td class="stars col-claude">'+row.cla+'</td>'+
      '<td class="stars col-perp">'+row.per+'</td>'+
      '<td><span class="best">'+row.best+'</span></td>';
    el.appendChild(tr);
  });
}

/* ── 12. EXPORT / IMPORT ──────────────────────────────────────────── */
function exportState(){
  if (!CUSTOM_PROMPTS_UNLOCKED || !confirm('Export your current prompts and starred state? The file contains your prompt content.')) return false;
  try{
    var blob=new Blob([serializeState()],{type:'application/json'});
    var a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='promptos-state.json';a.click();
    setTimeout(function(){URL.revokeObjectURL(url);},1000);toast('State exported');return true;
  }catch(e){toast('Export blocked by state validation');return false;}
}
async function importState(json){
  var generation=personalSessionGeneration;
  try{
    if(typeof json!=='string'||json.length>512*1024)throw Error('Import too large');
    var data=JSON.parse(json);
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid JSON');
    var subject=window.PromptOSBilling && await window.PromptOSBilling.admit();
    if(!subject){toast('Paid account required to import personal prompts');return false;}
    if (generation !== personalSessionGeneration) return false;
    var validation=PromptState.validateState(data);
    if(!validation.ok||validation.findings.length)throw Error('State validation rejected import');
    var incoming=validation.value.custom.map(function(p){return {...p,ts:Number.isSafeInteger(p.ts)&&p.ts>=0?p.ts:Date.now()};});
    function mergedPrompts(prompts){
      var review=PromptState.summarizeImport({custom:incoming},{custom:prompts});
      if(!confirm('Import review: '+review.additions+' new prompts; existing IDs remain unchanged. Continue?'))throw Error('Import cancelled');
      var ids=new Set(prompts.map(function(p){return p.id;}));
      return prompts.concat(incoming.filter(function(p){return !ids.has(p.id);}));
    }
    if(durableLibraryEnabled()){
      if(!incoming.length){toast('No personal prompts to import');return false;}
      if(!await durableLibraryTransaction(subject,generation,mergedPrompts))return false;
      if (generation !== personalSessionGeneration) return false;
      toast('State imported');return true;
    }
    if(!incoming.length&&!data.stars&&!data.theme){toast('No state changes to import');return false;}
    if(!selectPersonalSubject(subject))return false;
    if (generation !== personalSessionGeneration) return false;
    var next=incoming.length?mergedPrompts(STATE.custom):STATE.custom;
    CUSTOM_PROMPTS_UNLOCKED = true;
    if(data.stars)STATE.stars=validation.value.stars;
    if(data.theme){STATE.theme=validation.value.theme;applyTheme(STATE.theme);}
    if (CUSTOM_PROMPTS_UNLOCKED && incoming.length) STATE.custom = next;
    renderAll();toast('State imported');return true;
  }catch(e){toast('Import blocked or cancelled; existing records preserved');return false;}
}

/* ── 13. NAV / PAGE SWITCHING ─────────────────────────────────────── */
function updateCounts(){
  var navCount = qs('#navCount');
  var navCustom = qs('#navCustom');
  if (navCount) navCount.textContent = allPrompts().length;
  if (navCustom) navCustom.textContent = STATE.custom.length;
}

function switchPage(name){
  STATE.page = name;
  var main = qs('.main'); if (main) main.setAttribute('data-view', name === 'catalog' ? 'explore' : 'home');
  document.querySelectorAll('.page').forEach(function(p){ p.classList.remove('on'); });
  var pg = qs('#page-'+name); if (pg) pg.classList.add('on');
  document.querySelectorAll('.nav-item[data-page]').forEach(function(b){ b.classList.toggle('active', b.dataset.page === name); });
}

/* ── 14. BOOT ─────────────────────────────────────────────────────── */
function boot(){
  applyTheme(STATE.theme);
  renderAll();
  switchPage('library');

  var themeBtn = qs('#themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', function(){
    STATE.theme = STATE.theme === 'dark' ? 'light' : 'dark';
    applyTheme(STATE.theme);
  });

  document.querySelectorAll('[data-page]').forEach(function(btn){
    btn.addEventListener('click', function(){
      // Discover tile: already on Library, so bring the prompt grid into view and focus the search box.
      if (btn.classList.contains('tile') && btn.dataset.page === 'library') {
        switchPage('library');
        var grid = qs('#grid'); if (grid) grid.scrollIntoView({ block: 'start' });
        var search = qs('#search'); if (search) search.focus({ preventScroll: true });
        return;
      }
      // Organize tile: its job is starring and saving, and stars live in Library, so open the Starred view there.
      if (btn.classList.contains('tile') && btn.dataset.page === 'custom') {
        var hasStars = Object.keys(STATE.stars).some(function(k){ return STATE.stars[k]; });
        if (hasStars) { STATE.filter = '⭐ starred'; STATE.search = ''; var s2 = qs('#search'); if (s2) s2.value = ''; renderAll(); }
        else { toast('Star a prompt in Library to organize it here'); }
        switchPage('library');
        return;
      }
      switchPage(btn.dataset.page);
    });
  });

  var searchEl = qs('#search');
  if (searchEl) searchEl.addEventListener('input', function(){
    STATE.search = searchEl.value;
    STATE.filter = 'all';
    renderChips(); renderGrid();
  });

  var ask = qs('#search');
  function toGrid(){
    if (!qs('#page-library.on')) switchPage('library');
    setTimeout(function(){ var g = qs('#grid'); if (g && g.scrollIntoView) g.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  }
  function toFreestyle(){
    var fs = qs('#fsAsk'); if (fs && ask) fs.value = ask.value.trim();
    switchPage('freestyle'); if (fs) fs.focus();
  }
  if (ask) {
    ask.addEventListener('input', function(){ if (!qs('#page-library.on')) switchPage('library'); });
    ask.addEventListener('keydown', function(e){
      if (e.key === 'Enter' && document.documentElement.getAttribute('data-theme') === 'dark') { e.preventDefault(); toFreestyle(); }
    });
    var on = function(id, fn){ var el = qs(id); if (el) el.addEventListener('click', fn); };
    on('#askSend', toFreestyle);
    on('#askLib', toGrid);
    on('#viewAll', toGrid);
    on('#askPlus', function(){ switchPage('custom'); });
    on('#askGlobe', function(){ switchPage('bench'); });
    on('#askFlow', function(){ switchPage(qs('#page-mission') ? 'mission' : 'builder'); });
  }
  wireEstablished();

  qs('#mClose').addEventListener('click', closeModal);
  qs('#mClose2').addEventListener('click', closeModal);
  qs('#modalWrap').addEventListener('click', function(e){ if (e.target === qs('#modalWrap')) closeModal(); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeModal(); });

  qs('#mStar').addEventListener('click', function(){
    if (_openId !== null) toggleStar(_openId);
  });

  qs('#mCopy').addEventListener('click', function(){
    var body = qs('#mBody'); if (body) { copy(body.textContent); if (_openId !== null) recordRecent(_openId, 'Used'); }
  });

  ['#bPack','#bPlatform','#bRepo','#bTask','#bConstraints','#bFormat'].forEach(function(sel){
    var el = qs(sel); if (el) el.addEventListener('input', renderBuilder);
  });
  renderBuilder();

  qs('#copyBuilder').addEventListener('click', function(){
    copy(buildPrompt());
  });
  qs('#saveBuilder').addEventListener('click', async function(){
    var title = qs('#bTask').value.slice(0,60) || 'Builder prompt';
    if (await saveCustomPrompt(title, 'from builder', qs('#bPack').value, [qs('#bPlatform').value.toLowerCase()], buildPrompt())) {
      toast('Saved to My Prompts');
    }
  });

  var fsState = null;
  function getSelectedPlats(){
    return Array.from(document.querySelectorAll('.pcheck input:checked')).map(function(c){ return c.value; });
  }
  function runFreestyle(){
    var ask = qs('#fsAsk').value.trim();
    if (!ask) { toast('Describe what you need first'); return; }
    var plats = getSelectedPlats();
    if (!plats.length) { toast('Select at least one platform'); return; }
    fsState = generateFreestyle(ask, plats);
    var tabs = Object.keys(fsState.versions);
    var activeTab = tabs[0];

    qs('#fsPlaceholder').style.display = 'none';
    var prev = qs('#fsPreview'); prev.classList.add('on');
    qs('#fsEmoji').textContent = fsState.emoji;
    qs('#fsTitle').textContent = fsState.title;
    qs('#fsSub').textContent = fsState.sub;
    qs('#fsBadges').innerHTML = [fsState.cat].concat(fsState.platforms).map(function(b){ return '<span class="badge">'+esc(b)+'</span>'; }).join('');
    var noteEl = qs('#fsNote'); var noteTxt = qs('#fsNoteText');
    if (fsState.notes) { noteTxt.textContent = fsState.notes; noteEl.hidden = false; } else { noteEl.hidden = true; }

    var tabEl = qs('#fsTabs'); tabEl.innerHTML = '';
    tabs.forEach(function(tab){
      var btn = document.createElement('button'); btn.className = 'ptab'+(tab===activeTab?' active':''); btn.textContent = tab;
      btn.addEventListener('click', function(){
        activeTab = tab;
        tabEl.querySelectorAll('.ptab').forEach(function(b){ b.classList.remove('active'); });
        btn.classList.add('active');
        qs('#fsBody').textContent = fsState.versions[tab]||'';
      });
      tabEl.appendChild(btn);
    });
    qs('#fsBody').textContent = fsState.versions[activeTab]||'';
  }

  qs('#fsGenerate').addEventListener('click', runFreestyle);
  qs('#fsClear').addEventListener('click', function(){
    qs('#fsAsk').value = ''; qs('#fsPlaceholder').style.display = ''; qs('#fsPreview').classList.remove('on'); fsState = null;
  });
  qs('#fsRegenerate').addEventListener('click', runFreestyle);
  qs('#fsCopy').addEventListener('click', function(){
    var body = qs('#fsBody'); if (body) copy(body.textContent);
  });
  qs('#fsSave').addEventListener('click', async function(){
    if (!fsState) return;
    var firstBody = fsState.versions[Object.keys(fsState.versions)[0]]||'';
    if (await saveCustomPrompt(fsState.title, fsState.sub, fsState.cat, fsState.platforms, firstBody)) {
      toast('Saved to My Prompts');
    }
  });
  qs('#fsAsk').addEventListener('keydown', function(e){
    if ((e.metaKey||e.ctrlKey) && e.key==='Enter') runFreestyle();
  });

  qs('#saveCustom').addEventListener('click', async function(){
    var title = qs('#cTitle').value.trim();
    if (!title) { toast('Add a title'); return; }
    var sub   = qs('#cSub').value.trim();
    var cat   = qs('#cCat').value;
    var plats = qs('#cPlatforms').value.split(',').map(function(x){ return x.trim(); }).filter(Boolean);
    var body  = qs('#cBody').value.trim();
    if (!body) { toast('Add a prompt body'); return; }
    if (await saveCustomPrompt(title, sub, cat, plats.length ? plats : ['chatgpt'], body)) {
      qs('#cTitle').value=''; qs('#cSub').value=''; qs('#cPlatforms').value=''; qs('#cBody').value='';
      toast('Prompt saved');
    }
  });

  qs('#exportBtn').addEventListener('click', exportState);
  qs('#importBtn').addEventListener('click', function(){ qs('#importFile').click(); });
  qs('#importFile').addEventListener('change', function(e){
    var file = e.target.files[0]; if (!file) return;
    var r = new FileReader();
    r.onload = function(ev){ importState(ev.target.result); };
    r.readAsText(file);
    e.target.value = '';
  });
  qs('#resetBtn').addEventListener('click', async function(){
    if (!confirm('Reset all stars, custom prompts, and theme? This cannot be undone.')) return;
    if (durableLibraryEnabled()) {
      if (libraryRevision === null) { toast('Load your account library before resetting it.'); return; }
      var generation = personalSessionGeneration;
      var subject = await window.PromptOSBilling.admit();
      if (!subject || generation !== personalSessionGeneration ||
          !await durableLibraryTransaction(subject,generation,function(){return [];})) return;
    }
    STATE.stars = {}; STATE.custom = []; STATE.theme = 'dark';
    applyTheme('dark'); renderAll(); toast('State reset');
  });
}

function lockPersonalSession(){
  personalSessionGeneration++;
  libraryRevision = null;
  libraryBusy = null;
  CUSTOM_PROMPTS_UNLOCKED = false;
  // Detach, not delete, session-only personal data. It cannot be used by the next account.
  if (activePersonalSubject && !durableLibraryEnabled()) detachedPersonalSessions.set(activePersonalSubject, STATE.custom);
  activePersonalSubject = null;
  STATE.custom = [];
  STATE.stars = {};
  STATE.recent = [];
  if (_openId !== null) closeModal();
  _openTab = null;
  ['#mTitle', '#mSub', '#mNoteText', '#mBody', '#mTabs'].forEach(function(selector){
    var el = qs(selector); if (el) el.textContent = '';
  });
  renderAll();
}
window.addEventListener('promptos:access-revoked', lockPersonalSession);
['promptos:authed', 'promptos:guest', 'promptos:signedout'].forEach(function(event){
  window.addEventListener(event, lockPersonalSession);
});
window.addEventListener('promptos:paid-workspace', hydrateDurableLibrary);
// Route only the first already-authorized workspace entry. Refreshing access
// cannot drag a user away from the Library, settings, or a linked view.
var paidComposerEntryHandled = false;
function openPaidEntryComposer(){
  var shell = qs('#appShell');
  if (paidComposerEntryHandled || !shell || shell.inert !== false) return;
  paidComposerEntryHandled = true;
  if (window.location.hash || window.location.search || STATE.page !== 'library' ||
      !qs('#page-freestyle #fsAsk') || !qs('#page-freestyle #fsGenerate')) return;
  goTo('freestyle');
}
window.addEventListener('promptos:paid-workspace', openPaidEntryComposer);
window.addEventListener('promptos:authed', async function(){
  if (durableLibraryEnabled()) return;
  if (!detachedPersonalSessions.size || !window.PromptOSBilling) return;
  var generation = personalSessionGeneration;
  var subject = await window.PromptOSBilling.admit();
  if (generation !== personalSessionGeneration || !subject || !selectPersonalSubject(subject)) return;
  CUSTOM_PROMPTS_UNLOCKED = true;
  renderAll();
});

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

})();

import('../src/catalog-ui.js').catch(function(error){
  console.error('[PromptOS catalog] failed to load', error);
});

import('./ai-mastery-v6-ui.js').catch(function(error){
  console.error('[PromptOS AI Mastery V6] UI module failed to load', error);
});
