/* Biblioteca Prampolini — app statica per GitHub Pages
   Dati: localStorage + file JSON in un repository GitHub privato (API contents).
   Ricerca ISBN: Google Books, con Open Library come riserva. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
/* Versione dell'app: aumentare a ogni aggiornamento (1.0, 1.1, 1.2…) e aggiungere una riga in VERSIONI */
const APP_VERSION = '1.1';
const VERSIONI = [
  ['1.1', '02/12/2026', 'Nella Scheda: ricerca per titolo e autore (Google Books, con Open Library come riserva) per ebook e libri senza codice a barre; pulsante «Ebook Kindle» che imposta la posizione Kindle › Ebook.'],
  ['1.0', '30/11/2026', 'Prima versione numerata e nuovo nome «Biblioteca Prampolini». Comprende: scansione dal vivo con ricerca ISBN, sincronizzazione con GitHub, catalogo a copertine ed elenco, scaffali con dorsi, copertine ed elenco, giudizio a stelle, tag, prestiti con data, prezzo, colori dei dorsi, filtri e ordinamenti, importazione dei libri Kindle.']
];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CATS = ['Narrativa', 'Saggistica', 'Ragazzi', 'Fumetti e graphic novel', 'Poesia e teatro', 'Manuali e tecnica', 'Arte e fotografia', 'Cucina', 'Viaggi', 'Consultazione', 'Religione e spiritualità', 'Altro'];
const FIELDS = ['isbn', 'titolo', 'sottotitolo', 'autori', 'editore', 'collana', 'serie', 'numero', 'categoria', 'genere', 'anno', 'lingua', 'pagine', 'copertina', 'stanza', 'mobile', 'ripiano', 'stato', 'prestito', 'dataPrestito', 'voto', 'prezzo', 'tag', 'colore', 'note'];
const PAL = ['#23305e', '#7a1f2b', '#2f5d50', '#8c5f17', '#4b3a6b', '#1f5f7a', '#8a4b2a', '#3d3f4a', '#5c6b2e', '#9b2f55'];
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const SET_ID = '__impostazioni';
const sets = () => all.find(x => x.id === SET_ID && !x.del) || {};
const colorOf = b => (/^#[0-9a-f]{6}$/i.test(b.colore || '') && b.colore) || ((sets().coloriGenere || {})[b.genere || b.categoria || ''] || '') || PAL[hash(b.genere || b.categoria || 'x') % PAL.length];
const defColor = g => PAL[hash(g || 'x') % PAL.length];
const tagsOf = b => String(b.tag || '').split(/[,;]/).map(t => t.trim()).filter(Boolean);
const stars = v => { v = Math.max(0, Math.min(5, +v || 0)); return v ? `<span class="st5" aria-label="${v} stelle su 5">${'★'.repeat(v)}<s>${'★'.repeat(5 - v)}</s></span>` : ''; };
const K = { books: 'bib.books', cfg: 'bib.cfg', dirty: 'bib.dirty', pos: 'bib.pos', view: 'bib.view' };
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

let all = ls.get(K.books, []);          // include anche i libri eliminati (del:1) per la sincronizzazione
let cfg = ls.get(K.cfg, {});
let dirty = ls.get(K.dirty, false);
let editing = null;
const live = () => all.filter(b => !b.del && !String(b.id).startsWith('__'));
const newId = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ================= archivio locale ================= */
function persist() { ls.set(K.books, all); ls.set(K.dirty, dirty); }
function upsert(b, silent) {
  b.agg = Date.now();
  const i = all.findIndex(x => x.id === b.id);
  if (i >= 0) all[i] = b; else all.push(b);
  dirty = true; persist(); if (!silent) renderAll(); scheduleSync();
}
function remove(id) {
  const b = all.find(x => x.id === id); if (!b) return null;
  const copy = { ...b };
  Object.keys(b).forEach(k => { if (!['id'].includes(k)) delete b[k]; });
  b.del = 1; b.agg = Date.now(); dirty = true; persist(); renderAll(); scheduleSync();
  return copy;
}

/* ================= GitHub ================= */
const gh = {
  ok: () => !!(cfg.owner && cfg.repo && cfg.token),
  url: () => `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/biblioteca.json`,
  head: () => ({ Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }),
  async get() {
    const r = await fetch(gh.url() + '?ref=' + encodeURIComponent(cfg.branch || 'main'), { headers: gh.head(), cache: 'no-store' });
    if (r.status === 404) return { libri: [], sha: null };
    if (!r.ok) throw new Error(await errText(r));
    const j = await r.json();
    let b64 = j.content;
    if (!b64) { // file oltre 1 MB: si legge come blob
      const rb = await fetch(`https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/git/blobs/${j.sha}`, { headers: gh.head(), cache: 'no-store' });
      if (!rb.ok) throw new Error(await errText(rb));
      b64 = (await rb.json()).content;
    }
    const data = JSON.parse(fromB64(b64) || '{}');
    return { libri: Array.isArray(data.libri) ? data.libri : [], sha: j.sha };
  },
  async put(libri, sha) {
    const body = { message: `Biblioteca: ${libri.filter(b => !b.del).length} libri`, content: toB64(JSON.stringify({ versione: 1, aggiornato: new Date().toISOString(), libri })), branch: cfg.branch || 'main' };
    if (sha) body.sha = sha;
    const r = await fetch(gh.url(), { method: 'PUT', headers: { ...gh.head(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 409 || r.status === 422) return false; // qualcun altro ha scritto nel frattempo
    if (!r.ok) throw new Error(await errText(r));
    return true;
  }
};
async function errText(r) {
  let m = ''; try { m = (await r.json()).message || ''; } catch {}
  if (r.status === 401) return 'token non valido o scaduto';
  if (r.status === 403) return 'il token non ha il permesso di scrittura sul repository (' + m + ')';
  if (r.status === 404) return 'repository non trovato: controlla utente, nome e che il token possa accedervi';
  return `errore GitHub ${r.status} ${m}`;
}
function toB64(str) { const u = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function fromB64(b64) { const s = atob(String(b64).replace(/\s/g, '')); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new TextDecoder().decode(u); }
function merge(a, b) {
  const m = new Map();
  for (const x of [...a, ...b]) { const y = m.get(x.id); if (!y || (x.agg || 0) > (y.agg || 0)) m.set(x.id, x); }
  const limit = Date.now() - 120 * 864e5; // le eliminazioni si dimenticano dopo 4 mesi
  return [...m.values()].filter(x => !(x.del && (x.agg || 0) < limit));
}
const sig = arr => arr.map(x => x.id + ':' + (x.agg || 0)).sort().join('|');
let syncing = false, again = false, syncTimer = null;
function scheduleSync(ms = 2500) { if (!gh.ok()) { setSync('', 'Solo su questo dispositivo'); return; } clearTimeout(syncTimer); syncTimer = setTimeout(sync, ms); }
function setSync(cls, txt) { const s = $('sync'); s.className = cls; s.querySelector('span').textContent = txt; }
async function sync() {
  if (!gh.ok() || !navigator.onLine) { if (gh.ok()) setSync('err', 'Offline: le modifiche verranno inviate appena torni in rete'); return; }
  if (syncing) { again = true; return; }
  syncing = true; setSync('busy', 'Sincronizzazione…');
  try {
    for (let tries = 0; tries < 4; tries++) {
      const remote = await gh.get();
      const merged = merge(all, remote.libri);
      const changedRemote = sig(merged) !== sig(remote.libri);
      if (changedRemote) { if (!(await gh.put(merged, remote.sha))) continue; }
      const changedLocal = sig(merged) !== sig(all);
      all = merged; dirty = false; persist(); if (changedLocal) renderAll();
      setSync('ok', 'Sincronizzato · ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }));
      break;
    }
  } catch (e) { setSync('err', 'Sincronizzazione non riuscita: ' + (e.message || e)); }
  syncing = false;
  if (again) { again = false; scheduleSync(500); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(200); });
window.addEventListener('online', () => scheduleSync(200));
setInterval(() => { if (document.visibilityState === 'visible') scheduleSync(0); }, 30000);

/* ================= ricerca ISBN ================= */
const LANG = { it: 'Italiano', en: 'Inglese', fr: 'Francese', de: 'Tedesco', es: 'Spagnolo', pt: 'Portoghese', la: 'Latino', ita: 'Italiano', eng: 'Inglese', fre: 'Francese', ger: 'Tedesco', spa: 'Spagnolo' };
const GEN = [[/mystery|detective/i, 'Giallo'], [/thriller|suspense/i, 'Thriller'], [/science fiction/i, 'Fantascienza'], [/fantasy/i, 'Fantasy'], [/horror/i, 'Horror'], [/romance/i, 'Rosa'], [/historical/i, 'Romanzo storico'], [/true crime/i, 'Cronaca nera'], [/biography|autobiography/i, 'Biografia'], [/history/i, 'Storia'], [/philosophy/i, 'Filosofia'], [/psychology/i, 'Psicologia'], [/political/i, 'Politica'], [/business|economics/i, 'Economia'], [/social science/i, 'Sociologia'], [/law/i, 'Diritto'], [/medical|health/i, 'Salute'], [/mathematics/i, 'Matematica'], [/science/i, 'Scienza'], [/computers/i, 'Informatica'], [/technology|engineering/i, 'Tecnica'], [/architecture/i, 'Architettura'], [/music/i, 'Musica'], [/sports/i, 'Sport'], [/nature/i, 'Natura'], [/self-help/i, 'Crescita personale'], [/education/i, 'Educazione'], [/humor/i, 'Umorismo'], [/literary criticism|literary collections/i, 'Letteratura'], [/language|linguistic/i, 'Lingue'], [/gardening/i, 'Giardinaggio'], [/travel/i, 'Viaggi'], [/cooking/i, 'Cucina'], [/art|photography/i, 'Arte'], [/religion/i, 'Religione'], [/comics|graphic/i, 'Fumetto'], [/poetry/i, 'Poesia'], [/drama/i, 'Teatro'], [/juvenile|young adult/i, 'Ragazzi'], [/fiction/i, 'Romanzo']];
const CATMAP = [[/juvenile|young adult/i, 'Ragazzi'], [/comics|graphic/i, 'Fumetti e graphic novel'], [/poetry|drama/i, 'Poesia e teatro'], [/cooking/i, 'Cucina'], [/travel/i, 'Viaggi'], [/art|photography|design/i, 'Arte e fotografia'], [/religion|spiritual/i, 'Religione e spiritualità'], [/reference|dictionar/i, 'Consultazione'], [/computers|technology|engineering|crafts|house|gardening/i, 'Manuali e tecnica'], [/fiction|romanzo|narrativa/i, 'Narrativa']];
function mapCat(c) { if (!c) return ''; for (const [r, v] of CATMAP) if (r.test(c)) return v; return 'Saggistica'; }
function mapGen(c) { if (!c) return ''; for (const [r, v] of GEN) if (r.test(c)) return v; return c.split('/')[0].trim(); }
async function getJson(u) { const r = await fetch(u); if (!r.ok) { const e = new Error('http ' + r.status); e.status = r.status; try { e.detail = (await r.json()).error.message || ''; } catch {} throw e; } return r.json(); }
/* Restituisce {d: dati | null, err: null | 'quota' | 'chiave' | 'rete'} */
async function lookup(isbn) {
  const out = {}; let err = null, detail = '';
  try {
    const key = cfg.gkey ? '&key=' + encodeURIComponent(cfg.gkey) : '';
    const j = await getJson('https://www.googleapis.com/books/v1/volumes?q=isbn:' + isbn + '&maxResults=5' + key);
    const items = j.items || [];
    const it = items.find(i => (i.volumeInfo.industryIdentifiers || []).some(x => x.identifier.replace(/-/g, '') === isbn)) || items[0];
    if (it) {
      const v = it.volumeInfo;
      Object.assign(out, { titolo: v.title, sottotitolo: v.subtitle, autori: (v.authors || []).join('; '), editore: v.publisher, anno: (v.publishedDate || '').slice(0, 4), pagine: v.pageCount || '', lingua: LANG[v.language] || '' });
      const cat = (v.categories || [])[0]; if (cat) { out.categoria = mapCat(cat); out.genere = mapGen(cat); }
      const img = v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail);
      if (img) out.copertina = img.replace(/^http:/, 'https:').replace('&edge=curl', '');
    }
  } catch (e) { detail = e.detail || ''; err = e.status === 429 ? 'quota' : (e.status === 400 || e.status === 403) ? (cfg.gkey ? 'chiave' : 'quota') : e.status ? 'http' : 'rete'; }
  const merge1 = o => { for (const k in o) if (!out[k] && o[k]) out[k] = String(o[k]); };
  if (!out.titolo || !out.editore || !out.autori || !out.pagine) {
    try {
      const j = await getJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
      const d = j['ISBN:' + isbn];
      if (d) {
        merge1({ titolo: d.title, sottotitolo: d.subtitle, autori: (d.authors || []).map(a => a.name).join('; '), editore: (d.publishers || [])[0]?.name, anno: ((d.publish_date || '').match(/\d{4}/) || [''])[0], pagine: d.number_of_pages || '', copertina: d.cover && (d.cover.medium || d.cover.large) });
        if (!out.genere && d.subjects && d.subjects[0]) { out.genere = mapGen(d.subjects[0].name); out.categoria = out.categoria || mapCat(d.subjects.map(s => s.name).join(' ')); }
      }
    } catch {}
  }
  if (!out.titolo) { // seconda ricerca su Open Library (indice di ricerca, a volte più completo)
    try {
      const j = await getJson(`https://openlibrary.org/search.json?q=isbn:${isbn}&fields=title,subtitle,author_name,publisher,first_publish_year,number_of_pages_median,language,subject,cover_i&limit=1`);
      const d = (j.docs || [])[0];
      if (d) {
        merge1({ titolo: d.title, sottotitolo: d.subtitle, autori: (d.author_name || []).join('; '), editore: (d.publisher || [])[0], anno: d.first_publish_year || '', pagine: d.number_of_pages_median || '', lingua: LANG[(d.language || [])[0]] || '', copertina: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '' });
        if (!out.genere && d.subject && d.subject[0]) { out.genere = mapGen(d.subject[0]); out.categoria = out.categoria || mapCat(d.subject.join(' ')); }
      }
    } catch {}
  }
  if (out.titolo) {
    const m = String(out.titolo).match(/^(.*)\(([^()#,]+),?\s*#?(\d+)\)\s*$/); // es. "Titolo (Saga, #2)"
    if (m) { out.titolo = m[1].trim(); out.serie = m[2].trim(); out.numero = m[3]; }
  }
  for (const k in out) { if (out[k] == null || out[k] === '') delete out[k]; else out[k] = String(out[k]).slice(0, 400); }
  return { d: out.titolo ? out : null, err: out.titolo ? null : err, detail };
}
/* ricerca per titolo e autore: elenco di candidati da Google Books (riserva: Open Library) */
function fromGoogle(it) {
  const v = it.volumeInfo || {}; const ids = v.industryIdentifiers || [];
  const isbn = (ids.find(x => x.type === 'ISBN_13') || ids.find(x => x.type === 'ISBN_10') || {}).identifier || '';
  const cat = (v.categories || [])[0] || '';
  const img = v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail);
  return { isbn: isbnClean(isbn), titolo: v.title || '', sottotitolo: v.subtitle || '', autori: (v.authors || []).join('; '), editore: v.publisher || '', anno: (v.publishedDate || '').slice(0, 4), pagine: v.pageCount ? String(v.pageCount) : '', lingua: LANG[v.language] || '', categoria: cat ? mapCat(cat) : '', genere: cat ? mapGen(cat) : '', copertina: img ? img.replace(/^http:/, 'https:').replace('&edge=curl', '') : '' };
}
async function searchBooks(q) {
  let err = null, detail = '', out = [];
  try {
    const key = cfg.gkey ? '&key=' + encodeURIComponent(cfg.gkey) : '';
    const j = await getJson('https://www.googleapis.com/books/v1/volumes?q=' + encodeURIComponent(q) + '&maxResults=15&printType=books' + key);
    out = (j.items || []).map(fromGoogle).filter(x => x.titolo);
  } catch (e) { detail = e.detail || ''; err = e.status === 429 ? 'quota' : (e.status === 400 || e.status === 403) ? (cfg.gkey ? 'chiave' : 'quota') : e.status ? 'http' : 'rete'; }
  if (!out.length) {
    try {
      const j = await getJson('https://openlibrary.org/search.json?q=' + encodeURIComponent(q) + '&limit=10&fields=title,subtitle,author_name,publisher,first_publish_year,number_of_pages_median,language,isbn,cover_i');
      out = (j.docs || []).map(d => ({ isbn: isbnClean(((d.isbn || []).find(x => x.length === 13)) || ''), titolo: d.title || '', sottotitolo: d.subtitle || '', autori: (d.author_name || []).join('; '), editore: (d.publisher || [])[0] || '', anno: d.first_publish_year ? String(d.first_publish_year) : '', pagine: d.number_of_pages_median ? String(d.number_of_pages_median) : '', lingua: LANG[(d.language || [])[0]] || '', categoria: '', genere: '', copertina: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '' })).filter(x => x.titolo);
      if (out.length) err = null;
    } catch {}
  }
  return { out, err, detail };
}
const ERRMSG = { quota: 'Google Books rifiuta le ricerche senza chiave: inserisci la tua chiave in Impostazioni › Ricerca dei libri.', chiave: 'La chiave Google Books non è valida o non è autorizzata per questo sito: controllala in Impostazioni.', rete: 'Nessuna connessione: riprova più tardi con "Cerca i dati mancanti".', http: 'Google Books non risponde: riprova più tardi.' };
let warned = false;
// coda di ricerche, una alla volta per non farsi bloccare dalle API
const queue = []; let qBusy = false;
function enqueue(id) { if (!queue.includes(id)) queue.push(id); runQueue(); }
async function runQueue() {
  if (qBusy) return; qBusy = true;
  while (queue.length) {
    const id = queue.shift(); const b = all.find(x => x.id === id && !x.del); if (!b || !b.isbn) continue;
    const { d, err } = await lookup(b.isbn);
    const cur = all.find(x => x.id === id && !x.del); if (!cur) continue;
    if (d) { if (cur.titolo === 'ISBN ' + cur.isbn) cur.titolo = ''; for (const k in d) if (!cur[k]) cur[k] = d[k]; delete cur.todo; delete cur.motivo; }
    else {
      cur.todo = 1; cur.motivo = err || 'nontrovato'; if (!cur.titolo || cur.titolo.startsWith('ISBN ')) cur.titolo = 'ISBN ' + cur.isbn;
      if (err && ERRMSG[err] && !warned) { warned = true; toast(ERRMSG[err]); setTimeout(() => warned = false, 30000); }
    }
    upsert(cur, true); renderAll(); renderSess();
    await new Promise(r => setTimeout(r, 350));
  }
  qBusy = false;
}

/* ================= utilità ================= */
const allTags = () => [...new Set(live().flatMap(tagsOf))].sort((a, b) => a.localeCompare(b, 'it'));
const uniq = (key, split) => { const s = new Set(); for (const b of live()) { const v = b[key]; if (!v) continue; (split ? String(v).split(';') : [v]).forEach(x => { x = String(x).trim(); if (x) s.add(x); }); } return [...s].sort((a, b) => a.localeCompare(b, 'it')); };
const posOf = b => [b.stanza, b.mobile, b.ripiano && ('rip. ' + b.ripiano)].filter(Boolean).join(' › ');
const firstAuthor = b => String(b.autori || '').split(';')[0].trim();
const surname = a => { const p = a.trim().split(/\s+/); return p.length > 1 ? p[p.length - 1] + ' ' + p.slice(0, -1).join(' ') : a; };
function isbnClean(v) {
  let s = String(v || '').replace(/[^0-9Xx]/g, '').toUpperCase();
  if (s.length === 10) { const b = '978' + s.slice(0, 9); let t = 0; for (let i = 0; i < 12; i++) t += +b[i] * (i % 2 ? 3 : 1); s = b + ((10 - t % 10) % 10); }
  return s;
}
function isbnValid(s) { if (!/^97[89]\d{10}$/.test(s)) return false; let t = 0; for (let i = 0; i < 12; i++) t += +s[i] * (i % 2 ? 3 : 1); return (10 - t % 10) % 10 === +s[12]; }
const safeImg = u => /^https:\/\//.test(u || '') ? u : '';
function toast(msg, undoFn) {
  $('toastMsg').textContent = msg; $('toastBtn').hidden = !undoFn; toast.undo = undoFn || null;
  $('toast').style.display = 'flex'; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').style.display = 'none', 6000);
}
$('toastBtn').addEventListener('click', () => { const f = toast.undo; toast.undo = null; $('toast').style.display = 'none'; if (f) f(); });
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

/* ================= rendering ================= */
function fillSelect(el, label, vals) { const cur = el.value; el.innerHTML = `<option value="">${esc(label)}</option>` + vals.map(v => `<option>${esc(v)}</option>`).join(''); el.value = vals.includes(cur) ? cur : ''; }
function renderAll() {
  const B = live();
  const st = [[B.length, 'libri'], [uniq('autori', true).length, 'autori'], [uniq('serie').length, 'serie'], [new Set(B.map(posOf).filter(Boolean)).size, 'ripiani'], [B.filter(b => b.todo).length, 'da completare']];
  $('stats').innerHTML = st.map(([n, l]) => `<div><b>${n}</b>${l}</div>`).join('');
  const last = [...B].sort((a, b) => (b.creato || 0) - (a.creato || 0)).slice(0, 40);
  $('topgal').innerHTML = last.length ? last.map(b => `<div data-id="${esc(b.id)}" tabindex="0" title="${esc(b.titolo + (b.autori ? ' — ' + b.autori : ''))}">${cover(b, 'bk')}</div>`).join('') : Array.from({ length: 12 }, () => '<span class="ghost"></span>').join('');
  fillSelect($('ftag'), 'Tutti i tag', allTags());
  fillSelect($('sfcat'), 'Tutte le categorie', uniq('categoria')); fillSelect($('sfgen'), 'Tutti i generi', uniq('genere'));
  fillSelect($('sfpos'), 'Tutte le stanze', uniq('stanza')); fillSelect($('sftag'), 'Tutti i tag', allTags());
  fillSelect($('fcat'), 'Tutte le categorie', uniq('categoria'));
  fillSelect($('fgen'), 'Tutti i generi', uniq('genere'));
  fillSelect($('fpos'), 'Tutte le stanze', uniq('stanza'));
  const dl = { autori: uniq('autori', true), editori: uniq('editore'), collane: uniq('collana'), serie: uniq('serie'), generi: uniq('genere'), lingue: [...new Set(['Italiano', 'Inglese', 'Francese', 'Tedesco', 'Spagnolo', ...uniq('lingua')])], stanze: uniq('stanza'), mobili: uniq('mobile'), ripiani: uniq('ripiano'), prestiti: uniq('prestito') };
  for (const k in dl) $('dl-' + k).innerHTML = dl[k].map(v => `<option value="${esc(v)}">`).join('');
  renderList(); renderRooms(); renderGenCols(); renderTagSug();
}
function bigSpine(b) { // dorso: stessa altezza per tutti, titolo dall'inizio + cognome autore
  const w = Math.max(42, Math.min(60, Math.round((+b.pagine || 250) / 11)));
  const au = firstAuthor(b); const sur = au ? au.split(/\s+/).pop() : '';
  const verso = sets().verso === 'alto' ? ' alto' : '';
  return `<div class="spine big${verso}" role="button" tabindex="0" data-id="${esc(b.id)}" title="${esc(b.titolo + (b.autori ? ' — ' + b.autori : ''))}" style="width:${w}px;background:${colorOf(b)}"><span class="st">${esc(b.titolo)}</span>${sur ? `<span class="sa">${esc(sur)}</span>` : ''}</div>`;
}
function filtered(pre = '') { // pre = '' catalogo, 's' scaffali
  const v = id => ($(pre + id) ? $(pre + id).value : '');
  const q = v('q').trim().toLowerCase(), c = v('fcat'), g = v('fgen'), p = v('fpos'), s = v('fst'), t = v('ftag');
  return live().filter(b => (!c || b.categoria === c) && (!g || b.genere === g) && (!p || b.stanza === p) && (!t || tagsOf(b).includes(t))
    && (!s || (s === 'prestito' ? !!b.prestito : s === 'todo' ? !!b.todo : (b.stato || 'Da leggere') === s))
    && (!q || FIELDS.some(f => f !== 'copertina' && f !== 'colore' && String(b[f] || '').toLowerCase().includes(q))));
}
function genCover(b, cls) { // copertina disegnata quando manca l'immagine
  const au = firstAuthor(b);
  return `<div class="${cls} gc" style="background:${colorOf(b)}"><b>${esc(b.titolo || '?')}</b>${au ? `<i>${esc(au)}</i>` : ''}</div>`;
}
function cover(b, cls = 'cov') {
  const u = safeImg(b.copertina);
  return u ? `<img class="${cls}" data-fb="${esc(cls)}" src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : genCover(b, cls);
}
function card(b) {
  const sub = b.todo ? '<span class="pill st-todo">Da completare</span>' : stars(b.voto) || (b.prestito ? '<span class="pill">Prestato</span>' : b.stato === 'Letto' ? 'Letto' : b.stato === 'In lettura' ? 'In lettura' : '');
  return `<div class="cb" data-id="${esc(b.id)}" tabindex="0">${cover(b, 'bk')}<div class="ct">${esc(b.titolo)}</div><div class="ca">${esc(b.autori || ' ')}</div><div class="cs">${sub}</div></div>`;
}
let listMode = ls.get('bib.listmode', 'copertine');
function sortBooks(L, srt) {
  const key = { titolo: b => (b.titolo || '').toLowerCase(), autore: b => (surname(firstAuthor(b)) + ' ' + (b.serie || '') + ' ' + (b.titolo || '')).toLowerCase(), serie: b => ((b.serie || '\uffff') + ' ' + String(+b.numero || 0).padStart(5, '0') + ' ' + (b.titolo || '')).toLowerCase(), anno: b => +b.anno || 0, recenti: b => -(b.creato || 0), voto: b => -(+b.voto || 0) }[srt] || (b => (b.titolo || '').toLowerCase());
  const cmp = (x, y) => typeof x === 'number' ? x - y : x.localeCompare(y, 'it', { numeric: true });
  return L.sort((a, b) => cmp(key(a), key(b)) || (+a.numero || 0) - (+b.numero || 0) || cmp((a.titolo || '').toLowerCase(), (b.titolo || '').toLowerCase()));
}
function renderList() {
  const L = filtered(), srt = $('srt').value, grp = $('grp').value, N = live().length;
  sortBooks(L, srt);
  $('count').textContent = L.length === N ? `${N} libri` : `${L.length} di ${N} libri`;
  if (!N) { $('list').innerHTML = `<div class="empty"><h2>La biblioteca è vuota</h2><p class="muted">Vai su Scansiona, scrivi stanza, libreria e ripiano, avvia la fotocamera e passa i libri uno dopo l'altro.</p><a class="btn pri" href="#scansiona">Inizia a scansionare</a></div>`; return; }
  if (!L.length) { $('list').innerHTML = `<div class="empty"><h2>Nessun libro trovato</h2><p class="muted">Prova a togliere qualche filtro.</p></div>`; return; }
  const gk = { autore: b => [firstAuthor(b) ? surname(firstAuthor(b)) : 'Autore non indicato'], genere: b => [b.genere || 'Genere non indicato'], categoria: b => [b.categoria || 'Senza categoria'], serie: b => [b.serie || 'Fuori serie'], editore: b => [b.editore || 'Editore non indicato'], pos: b => [posOf(b) || 'Senza posizione'], tag: b => tagsOf(b).length ? tagsOf(b) : ['Senza tag'], voto: b => [+b.voto ? '★'.repeat(+b.voto) : 'Senza giudizio'] }[grp];
  const grid = listMode === 'copertine';
  const head = grid ? '' : `<div class="row head"><span></span><span>Titolo e autore</span><span class="c3">Serie / collana</span><span class="c4">Editore</span><span class="c5">Posizione</span><span>Stato</span></div>`;
  const body = l => grid ? `<div class="cgrid">${l.map(card).join('')}</div>` : head + l.map(row).join('');
  if (!gk) { $('list').innerHTML = body(L); return; }
  const G = new Map(); for (const b of L) for (const k of gk(b)) { if (!G.has(k)) G.set(k, []); G.get(k).push(b); }
  const vk = k => k.startsWith('★') ? -k.length : 0;
  const keys = [...G.keys()].sort((a, b) => grp === 'voto' ? vk(a) - vk(b) : a.localeCompare(b, 'it', { numeric: true }));
  $('list').innerHTML = keys.map(k => `<div class="group"><h3>${esc(k)} <span>${G.get(k).length}</span></h3>${body(G.get(k))}</div>`).join('');
}
function row(b) {
  const ser = [b.serie && (b.serie + (b.numero ? ' #' + b.numero : '')), b.collana].filter(Boolean).join(' · ');
  const stc = b.todo ? 'st-todo' : b.stato === 'Letto' ? 'st-letto' : b.stato === 'In lettura' ? 'st-in' : '';
  const lbl = b.todo ? 'Da completare' : b.prestito ? 'Prestato' + (b.dataPrestito ? ' dal ' + new Date(b.dataPrestito).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) : '') : (b.stato || 'Da leggere');
  const tg = tagsOf(b).map(t => `<span class="chip">${esc(t)}</span>`).join(' ');
  return `<div class="row" data-id="${esc(b.id)}" tabindex="0">${cover(b)}<div class="t">${esc(b.titolo)}<small>${esc(b.autori || '—')}${b.anno ? ' · ' + esc(b.anno) : ''} ${stars(b.voto)}</small>${tg ? `<small>${tg}</small>` : ''}</div><span class="c3 muted">${esc(ser || '—')}</span><span class="c4">${esc(b.editore || '—')}</span><span class="c5 muted">${esc(posOf(b) || '—')}</span><span><span class="pill ${stc}">${esc(lbl)}</span></span></div>`;
}
function renderRooms() {
  const ALL = live(), B = filtered('s');
  $('sCount').textContent = B.length === ALL.length ? `${ALL.length} libri` : `${B.length} di ${ALL.length} libri`;
  if (ALL.length && !B.length) { $('rooms').innerHTML = `<div class="empty"><h2>Nessun libro trovato</h2><p class="muted">Prova a togliere qualche filtro.</p></div>`; return; }
  if (!B.length) { $('rooms').innerHTML = `<div class="empty"><h2>Nessuno scaffale ancora</h2><p class="muted">Quando registri un libro indica stanza, libreria e ripiano: qui comparirà la tua casa, ripiano per ripiano.</p></div>`; return; }
  const R = new Map();
  for (const b of B) {
    const r = b.stanza || 'Senza stanza', m = b.mobile || 'Senza mobile', p = b.ripiano || '—';
    if (!R.has(r)) R.set(r, new Map()); const M = R.get(r); if (!M.has(m)) M.set(m, new Map()); const P = M.get(m); if (!P.has(p)) P.set(p, []); P.get(p).push(b);
  }
  const cmp = (a, b) => String(a).localeCompare(String(b), 'it', { numeric: true });
  const asList = shelfMode === 'elenco';
  const shelf = (p, l) => shelfMode === 'copertine'
    ? `<div class="shelfwrap"><div class="shelfgal">${l.map(card).join('')}</div><div class="lbl2">Ripiano ${esc(p)} · ${l.length}</div></div>`
    : asList
    ? `<div class="shelflist"><div class="lbl2">Ripiano ${esc(p)} · ${l.length}</div>${l.map(b => `<div class="li" data-id="${esc(b.id)}" tabindex="0">${cover(b)}<b>${esc(b.titolo)}</b><span>${esc(b.autori || '')}</span></div>`).join('')}</div>`
    : `<div class="shelfwrap"><div class="shelf2">${l.map(bigSpine).join('')}</div><div class="lbl2">Ripiano ${esc(p)} · ${l.length}</div></div>`;
  $('rooms').innerHTML = [...R.keys()].sort(cmp).map(r => {
    const M = R.get(r); let n = 0; M.forEach(P => P.forEach(l => n += l.length));
    return `<div class="room"><h2>${esc(r)} <span class="muted" style="font:500 15px 'Instrument Sans'">${n} libri</span></h2>` + [...M.keys()].sort(cmp).map(m => `<div class="unit">${esc(m)}</div>` + [...M.get(m).keys()].sort(cmp).map(p => shelf(p, sortBooks(M.get(m).get(p), $('ssrt').value))).join('')).join('') + `</div>`;
  }).join('');
}
let shelfMode = ls.get('bib.shelfmode', 'dorsi');
function setShelfMode(m) { shelfMode = m; ls.set('bib.shelfmode', m); document.querySelectorAll('#shelfSeg button').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === m)); renderRooms(); }
document.querySelectorAll('#shelfSeg button').forEach(x => x.addEventListener('click', () => setShelfMode(x.dataset.m)));
setShelfMode(shelfMode);
['sq', 'sfcat', 'sfgen', 'sfpos', 'sfst', 'sftag', 'ssrt'].forEach(id => $(id).addEventListener('input', renderRooms));
{ const v = ls.get('bib.ssrt', ''); if (v) $('ssrt').value = v; }
$('ssrt').addEventListener('change', () => ls.set('bib.ssrt', $('ssrt').value));
$('sToggle').addEventListener('click', () => { const on = $('v-scaffali').classList.toggle('showf'); $('sToggle').setAttribute('aria-expanded', on); $('sToggle').textContent = on ? 'Chiudi filtri' : 'Filtri'; });
function setListMode(m) { listMode = m; ls.set('bib.listmode', m); document.querySelectorAll('#listSeg button').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === m)); renderList(); }
document.querySelectorAll('#listSeg button').forEach(x => x.addEventListener('click', () => setListMode(x.dataset.m)));
setListMode(listMode);
$('fToggle').addEventListener('click', () => { const on = $('v-catalogo').classList.toggle('showf'); $('fToggle').setAttribute('aria-expanded', on); $('fToggle').textContent = on ? 'Chiudi filtri' : 'Filtri'; });

/* ================= impostazioni condivise (colori, verso dei dorsi) ================= */
function saveSets(patch) { upsert({ ...sets(), ...patch, id: SET_ID }); }
function renderGenCols() {
  const G = [...new Set(live().map(b => b.genere || b.categoria || '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const cg = sets().coloriGenere || {};
  $('genCols').innerHTML = G.length ? G.map(g => `<label><input type="color" data-g="${esc(g)}" value="${esc(cg[g] || defColor(g))}"> ${esc(g)}</label>`).join('') : '<p class="muted">I colori compariranno quando i libri avranno un genere o una categoria.</p>';
  document.querySelectorAll('input[name=verso]').forEach(r => r.checked = r.value === (sets().verso === 'alto' ? 'alto' : 'basso'));
}
$('genCols').addEventListener('change', e => { const g = e.target.dataset.g; if (!g) return; saveSets({ coloriGenere: { ...(sets().coloriGenere || {}), [g]: e.target.value } }); });
document.querySelectorAll('input[name=verso]').forEach(r => r.addEventListener('change', () => saveSets({ verso: r.value })));
$('colReset').addEventListener('click', () => { saveSets({ coloriGenere: {} }); toast('Colori dei generi ripristinati'); });

/* ================= navigazione ================= */
const VIEWS = ['catalogo', 'scansiona', 'scheda', 'scaffali', 'impostazioni'];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'catalogo';
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  document.querySelectorAll('#nav a').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (v !== 'scansiona') stopCam();
}
window.addEventListener('hashchange', route);
document.addEventListener('click', e => { const t = e.target.closest('[data-id]'); if (t && !t.classList.contains('ghost')) { e.preventDefault(); openBook(t.dataset.id); } });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.id && e.target.getAttribute('tabindex') === '0') { e.preventDefault(); openBook(e.target.dataset.id); } });
['q', 'fcat', 'fgen', 'fpos', 'fst', 'ftag', 'grp', 'srt'].forEach(id => $(id).addEventListener('input', renderList));
{ const p = ls.get(K.view, {}); if (p.grp) $('grp').value = p.grp; if (p.srt) $('srt').value = p.srt; }
['grp', 'srt'].forEach(id => $(id).addEventListener('change', () => ls.set(K.view, { grp: $('grp').value, srt: $('srt').value })));

/* ================= scheda ================= */
$('f-categoria').innerHTML = '<option value=""></option>' + CATS.map(c => `<option>${c}</option>`).join('');
function showPrev() { const u = safeImg($('f-copertina').value); $('pv').innerHTML = u ? `<img src="${esc(u)}" alt="" referrerpolicy="no-referrer"><span class="muted">${esc($('f-isbn').value)}</span>` : ''; }
$('f-copertina').addEventListener('change', showPrev);
function fillForm(b) { FIELDS.forEach(f => $('f-' + f).value = b[f] ?? ''); $('f-prezzo').value = String(b.prezzo || '').replace('.', ','); if (!b.stato) $('f-stato').value = 'Da leggere'; showPrev(); drawStars(); showColor(b); renderTagSug(); }
function drawStars() {
  const v = +$('f-voto').value || 0;
  $('starBox').innerHTML = [1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" aria-checked="${i === v}" aria-label="${i} stell${i > 1 ? 'e' : 'a'}" data-v="${i}" class="${i <= v ? 'on' : ''}">★</button>`).join('');
}
$('starBox').addEventListener('click', e => { const v = e.target.dataset.v; if (!v) return; $('f-voto').value = $('f-voto').value === v ? '' : v; drawStars(); });
function showColor(b) {
  const own = /^#[0-9a-f]{6}$/i.test($('f-colore').value);
  const auto = (sets().coloriGenere || {})[$('f-genere').value || $('f-categoria').value] || defColor($('f-genere').value || $('f-categoria').value);
  $('colPick').value = own ? $('f-colore').value : auto;
  $('colInfo').textContent = own ? 'Colore scelto per questo libro' : 'Colore del genere';
  $('colAuto').hidden = !own;
}
$('colPick').addEventListener('input', () => { $('f-colore').value = $('colPick').value; showColor(); });
$('colAuto').addEventListener('click', () => { $('f-colore').value = ''; showColor(); });
function renderTagSug() {
  const cur = tagsOf({ tag: $('f-tag').value }); const T = allTags().filter(t => !cur.includes(t));
  $('tagSug').innerHTML = T.slice(0, 30).map(t => `<button type="button" class="chip" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('');
}
$('tagSug').addEventListener('click', e => { const t = e.target.dataset.t; if (!t) return; const cur = tagsOf({ tag: $('f-tag').value }); cur.push(t); $('f-tag').value = cur.join(', '); renderTagSug(); });
$('f-tag').addEventListener('input', renderTagSug);
['f-genere', 'f-categoria'].forEach(id => $(id).addEventListener('change', () => showColor()));
function newForm(prefill) {
  editing = null; const pos = curPos();
  fillForm({ ...pos, ...(prefill || {}) });
  $('ftitle').textContent = 'Nuovo libro'; $('btnDel').hidden = true; $('btnSave').textContent = 'Salva nel catalogo'; $('stForm').textContent = '';
}
function openBook(id) {
  const b = all.find(x => x.id === id && !x.del); if (!b) return;
  editing = b; fillForm(b);
  $('ftitle').textContent = b.titolo || 'Scheda'; $('btnDel').hidden = false; $('btnDel').textContent = 'Elimina libro'; $('btnSave').textContent = 'Salva modifiche';
  $('stForm').textContent = b.todo ? (b.motivo && ERRMSG[b.motivo] ? ERRMSG[b.motivo] : 'Dati non trovati online: completa a mano.') : '';
  location.hash = 'scheda'; window.scrollTo(0, 0);
}
$('btnNew').onclick = () => newForm();
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const o = {}; FIELDS.forEach(f => o[f] = $('f-' + f).value.trim()); o.isbn = isbnClean(o.isbn) || o.isbn;
  o.tag = tagsOf(o).join(', '); if (o.prezzo) { const n = parseFloat(o.prezzo.replace(/[^0-9,.]/g, '').replace(',', '.')); o.prezzo = isNaN(n) ? '' : n.toFixed(2); }
  if (o.prestito && !o.dataPrestito) o.dataPrestito = new Date().toISOString().slice(0, 10);
  if (!o.prestito) o.dataPrestito = '';
  if (!o.titolo) { $('f-titolo').focus(); return; }
  const was = !!editing;
  const b = { ...(editing || { id: newId(), creato: Date.now() }), ...o }; delete b.todo;
  upsert(b); toast(was ? 'Modifiche salvate' : `«${b.titolo}» aggiunto`);
  if (was) location.hash = 'catalogo'; else newForm();
});
$('btnDel').addEventListener('click', () => {
  if (!editing) return;
  const btn = $('btnDel');
  if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = 'Conferma eliminazione'; setTimeout(() => { btn.dataset.armed = ''; btn.textContent = 'Elimina libro'; }, 4000); return; }
  btn.dataset.armed = ''; const copy = remove(editing.id); editing = null; location.hash = 'catalogo';
  toast(`«${copy.titolo}» eliminato`, () => upsert(copy));
});
$('btnLookup').addEventListener('click', async () => {
  const s = isbnClean($('f-isbn').value); $('f-isbn').value = s;
  if (!isbnValid(s)) { $('stForm').textContent = 'ISBN non valido.'; return; }
  $('stForm').textContent = 'Cerco…'; const { d, err } = await lookup(s);
  if (!d) { $('stForm').textContent = err ? ERRMSG[err] : 'Nessun dato trovato online per questo ISBN: compila a mano.'; return; }
  let n = 0; for (const k in d) { const el = $('f-' + k); if (el && !el.value) { el.value = d[k]; n++; } }
  showPrev(); $('stForm').textContent = n ? `${n} campi compilati: controllali e salva.` : 'Tutti i campi erano già compilati.';
});

let tsList = [];
async function runTitleSearch() {
  const q = $('tsQ').value.trim(); if (!q) { $('tsQ').focus(); return; }
  $('tsRes').innerHTML = '<p class="muted">Cerco…</p>';
  const { out, err, detail } = await searchBooks(q); tsList = out;
  if (!out.length) { $('tsRes').innerHTML = `<p class="${err ? 'err' : 'muted'}">${esc(err ? ERRMSG[err] + (detail ? ' (' + detail + ')' : '') : 'Nessun risultato: prova con meno parole, per esempio solo titolo e cognome dell\'autore.')}</p>`; return; }
  $('tsRes').innerHTML = out.map((r, i) => `<div class="tsr">${cover({ ...r, id: 'ts' + i }, 'cov')}<div class="t">${esc(r.titolo)}${r.sottotitolo ? ' – ' + esc(r.sottotitolo) : ''}<small>${esc(r.autori || 'Autore non indicato')}</small><small>${esc([r.editore, r.anno, r.pagine && r.pagine + ' pagine', r.isbn && 'ISBN ' + r.isbn].filter(Boolean).join(' · '))}</small></div><button type="button" class="sm" data-ts="${i}">Usa questo</button></div>`).join('');
}
$('tsGo').addEventListener('click', runTitleSearch);
$('tsQ').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runTitleSearch(); } });
$('tsRes').addEventListener('click', e => {
  const i = e.target.dataset.ts; if (i == null) return; const r = tsList[+i]; if (!r) return;
  for (const k of ['isbn', 'titolo', 'sottotitolo', 'autori', 'editore', 'anno', 'pagine', 'lingua', 'categoria', 'genere', 'copertina']) if (r[k]) $('f-' + k).value = r[k];
  showPrev(); showColor(); $('tsRes').innerHTML = ''; $('tsQ').value = '';
  const dup = r.isbn ? live().filter(b => b.isbn === r.isbn && b.id !== editing?.id) : [];
  $('stForm').textContent = dup.length ? `Attenzione: questo ISBN è già in catalogo (${dup.map(b => posOf(b) || 'senza posizione').join('; ')}).` : 'Dati inseriti: controllali, completa posizione e altri campi, poi salva.';
  $('f-titolo').scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('btnKindle').addEventListener('click', () => { $('f-stanza').value = 'Kindle'; $('f-mobile').value = 'Ebook'; $('f-ripiano').value = ''; toast('Posizione impostata: Kindle › Ebook'); });

/* ================= posizione corrente ================= */
const curPos = () => ({ stanza: $('p-stanza').value.trim(), mobile: $('p-mobile').value.trim(), ripiano: $('p-ripiano').value.trim() });
{ const p = ls.get(K.pos, {}); ['stanza', 'mobile', 'ripiano'].forEach(k => $('p-' + k).value = p[k] || ''); }
['stanza', 'mobile', 'ripiano'].forEach(k => $('p-' + k).addEventListener('input', () => ls.set(K.pos, curPos())));
$('nextShelf').addEventListener('click', () => {
  const v = $('p-ripiano').value.trim(); const n = parseInt(v, 10);
  $('p-ripiano').value = isNaN(n) ? '1' : String(n + 1); ls.set(K.pos, curPos());
  toast('Ora sei sul ripiano ' + $('p-ripiano').value);
});

/* ================= scansione ================= */
const sess = []; // {id, isbn, dupOf}
let lastCode = '', lastAt = 0, audio = null;
function beep(ok) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = ok ? 1320 : 330; g.gain.value = .08;
    o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + (ok ? .09 : .22));
  } catch {}
  if (navigator.vibrate) navigator.vibrate(ok ? 40 : [60, 40, 60]);
}
function camMsg(t) { const m = $('camMsg'); m.textContent = t; m.style.display = t ? 'block' : 'none'; clearTimeout(camMsg.t); if (t) camMsg.t = setTimeout(() => m.style.display = 'none', 2500); }
let stream = null, loopT = null, mf = null, det = null;
const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
async function startCam(deviceId) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camMsg('Questo browser non permette l\'uso della fotocamera. Apri l\'app in Safari o Chrome.'); return; }
  if (!window.ZXing) { camMsg('Libreria di lettura non caricata.'); return; }
  stopCam();
  const video = { width: { ideal: 1280 }, height: { ideal: 720 } };
  if (deviceId) video.deviceId = { exact: deviceId }; else video.facingMode = { ideal: 'environment' };
  beep(true); // sblocca l'audio su iOS con il tocco dell'utente
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
    const v = $('video'); v.srcObject = stream; await v.play().catch(() => {});
  } catch (e) {
    stopCam();
    camMsg(e && e.name === 'NotAllowedError' ? 'Permesso fotocamera negato: abilitalo nelle impostazioni del browser.' : 'Impossibile avviare la fotocamera.');
    return;
  }
  const hints = new Map();
  hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13]);
  hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
  mf = new ZXing.MultiFormatReader(); mf.setHints(hints);
  det = null;
  if ('BarcodeDetector' in window) { try { if ((await BarcodeDetector.getSupportedFormats()).includes('ean_13')) det = new BarcodeDetector({ formats: ['ean_13'] }); } catch {} }
  $('idle').hidden = true; $('guide').hidden = false; $('camStop').hidden = false;
  setupCamExtras(); tick();
}
async function tick() {
  if (!stream) return;
  const v = $('video');
  if (v.readyState >= 2 && v.videoWidth) {
    // si legge la fascia centrale dell'inquadratura, dove sta il riquadro guida
    const W = v.videoWidth, H = v.videoHeight, sh = Math.round(H * 0.6), sy = Math.round((H - sh) / 2), sc = Math.min(1, 1000 / W);
    cv.width = Math.round(W * sc); cv.height = Math.round(sh * sc);
    cx.drawImage(v, 0, sy, W, sh, 0, 0, cv.width, cv.height);
    let txt = null;
    if (det) { try { const r = await det.detect(cv); if (r[0]) txt = r[0].rawValue; } catch { det = null; } }
    else { try { txt = mf.decodeWithState(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(cv)))).getText(); } catch {} }
    if (txt) { try { onCode(txt); } catch (err) { console.error('scan', err); } }
  }
  if (stream) loopT = setTimeout(tick, 110);
}
function stopCam() {
  clearTimeout(loopT); loopT = null;
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  $('video').srcObject = null;
  $('idle').hidden = false; $('guide').hidden = true; $('camStop').hidden = true; $('torch').hidden = true;
}
async function setupCamExtras() {
  const tr = stream && stream.getVideoTracks()[0]; if (!tr) return;
  const caps = tr.getCapabilities ? tr.getCapabilities() : {};
  if (caps.torch) { let on = false; $('torch').hidden = false; $('torch').onclick = async () => { on = !on; try { await tr.applyConstraints({ advanced: [{ torch: on }] }); } catch {} }; }
  if (caps.focusMode && caps.focusMode.includes('continuous')) { try { await tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch {} }
  try {
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    if (devs.length > 1) {
      const sel = $('camSel'); const cur = tr.getSettings().deviceId;
      sel.innerHTML = devs.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Fotocamera ' + (i + 1))}</option>`).join(''); sel.value = cur; sel.hidden = false;
      sel.onchange = () => startCam(sel.value);
    }
  } catch {}
}
$('camStart').addEventListener('click', () => startCam());
$('camStop').addEventListener('click', stopCam);
function onCode(raw) {
  const s = isbnClean(raw); const now = Date.now();
  if (s === lastCode && now - lastAt < 2500) { lastAt = now; return; } // stesso libro ancora inquadrato
  lastCode = s; lastAt = now;
  if (!isbnValid(s)) { beep(false); camMsg('Codice ' + s + ': non è un ISBN'); return; }
  $('cam').classList.add('hit'); setTimeout(() => $('cam').classList.remove('hit'), 400);
  addIsbn(s, true);
}
async function addIsbn(s, fromCam) {
  const mode = document.querySelector('input[name=mode]:checked').value;
  const dup = live().filter(b => b.isbn === s);
  if (mode === 'scheda') {
    if (fromCam) { beep(true); stopCam(); }
    newForm({ isbn: s }); location.hash = 'scheda';
    if (dup.length) $('stForm').textContent = `Attenzione: già in catalogo (${dup.map(b => posOf(b) || 'senza posizione').join('; ')}).`;
    $('btnLookup').click(); return;
  }
  if (dup.length) {
    beep(false); camMsg('Già in catalogo: ' + (dup[0].titolo || s));
    sess.unshift({ isbn: s, dupOf: dup[0].id }); renderSess(); return;
  }
  beep(true);
  const b = { id: newId(), creato: Date.now(), isbn: s, titolo: 'ISBN ' + s, stato: 'Da leggere', ...curPos() };
  upsert(b, true); sess.unshift({ id: b.id, isbn: s }); renderAll(); renderSess(); enqueue(b.id);
  camMsg('Letto ' + s);
}
function renderSess() {
  $('sessN').textContent = sess.length ? '· ' + sess.filter(x => x.id).length + ' aggiunti' : '';
  if (!sess.length) return;
  $('sess').innerHTML = sess.slice(0, 60).map((x, i) => {
    if (x.dupOf) { const d = all.find(b => b.id === x.dupOf) || { titolo: x.isbn }; return `<div class="it dup">${cover(d)}<div class="t">${esc(d.titolo)}<small>Già in catalogo${posOf(d) ? ' — ' + esc(posOf(d)) : ''}</small></div><button class="sm" data-copy="${i}">Altra copia</button></div>`; }
    const b = all.find(y => y.id === x.id);
    if (!b || b.del) return `<div class="it"><div class="cov"></div><div class="t muted">Rimosso<small>${esc(x.isbn)}</small></div><span></span></div>`;
    const st = queue.includes(b.id) || (qBusy && b.titolo === 'ISBN ' + b.isbn && !b.todo) ? 'Cerco i dati…' : b.todo ? (b.motivo && b.motivo !== 'nontrovato' ? 'Ricerca non riuscita: vedi Impostazioni' : 'Non trovato online: completa a mano') : esc(b.autori || '');
    return `<div class="it">${cover(b)}<div class="t" data-id="${esc(b.id)}" style="cursor:pointer">${esc(b.titolo)}<small>${st}</small></div><button class="sm" data-undo="${esc(b.id)}">Annulla</button></div>`;
  }).join('');
}
$('sess').addEventListener('click', e => {
  const u = e.target.closest('[data-undo]'); if (u) { e.stopPropagation(); remove(u.dataset.undo); renderSess(); return; }
  const c = e.target.closest('[data-copy]'); if (c) {
    e.stopPropagation(); const x = sess[+c.dataset.copy]; const src = all.find(b => b.id === x.dupOf) || {};
    const b = { ...src, id: newId(), creato: Date.now(), ...curPos(), prestito: '', note: '' }; delete b.del;
    upsert(b, true); sess[+c.dataset.copy] = { id: b.id, isbn: x.isbn }; renderAll(); renderSess();
  }
}, true);
function manual() { const s = isbnClean($('manIsbn').value); if (!isbnValid(s)) { toast('ISBN non valido'); return; } $('manIsbn').value = ''; addIsbn(s, false); }
$('manGo').addEventListener('click', manual);
$('manIsbn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); manual(); } });

/* ================= impostazioni ================= */
function showCfg() { $('g-key').value = cfg.gkey || ''; $('c-owner').value = cfg.owner || ''; $('c-repo').value = cfg.repo || ''; $('c-branch').value = cfg.branch || ''; $('c-token').value = cfg.token || ''; }
async function testAndSync() {
  const st = $('cStatus'); st.className = 'muted'; st.textContent = 'Controllo il collegamento…';
  try {
    const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`, { headers: gh.head(), cache: 'no-store' });
    if (!r.ok) throw new Error(await errText(r));
    const j = await r.json();
    if (j.permissions && !j.permissions.push) throw new Error('il token può leggere ma non scrivere nel repository');
    st.className = 'ok'; st.textContent = 'Collegato a ' + j.full_name + (j.private ? ' (privato)' : ' — attenzione: il repository è pubblico, il tuo catalogo sarebbe visibile a tutti');
    if (!cfg.branch) { cfg.branch = j.default_branch || 'main'; ls.set(K.cfg, cfg); showCfg(); }
    await sync();
  } catch (e) { st.className = 'err'; st.textContent = 'Collegamento non riuscito: ' + (e.message || e); setSync('err', 'Non collegato'); }
}
$('cSave').addEventListener('click', () => {
  cfg = { owner: $('c-owner').value.trim(), repo: $('c-repo').value.trim(), branch: $('c-branch').value.trim(), token: $('c-token').value.trim(), gkey: cfg.gkey || '' };
  ls.set(K.cfg, cfg); $('qr').innerHTML = '';
  if (!gh.ok()) { $('cStatus').textContent = 'Compila utente, repository e token.'; return; }
  testAndSync();
});
$('cSync').addEventListener('click', () => gh.ok() ? sync() : toast('Prima collega il repository'));
$('cForget').addEventListener('click', () => { cfg = { gkey: cfg.gkey || '' }; ls.set(K.cfg, cfg); showCfg(); $('qr').innerHTML = ''; setSync('', 'Solo su questo dispositivo'); $('cStatus').textContent = 'Questo dispositivo non è più collegato. I libri restano qui e nel repository.'; });
$('cQr').addEventListener('click', () => {
  if (!gh.ok()) { toast('Prima collega il repository'); return; }
  const link = location.origin + location.pathname + '#setup=' + toB64(JSON.stringify(cfg));
  try { const qr = qrcode(0, 'M'); qr.addData(link); qr.make(); $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) + '<p class="muted">Inquadralo con la Fotocamera dell\'iPhone e apri il link: il collegamento si configura da solo. Il QR contiene il token: non condividerlo e chiudilo quando hai finito.</p><button class="sm" id="qrHide">Nascondi QR</button>'; $('qrHide').onclick = () => $('qr').innerHTML = ''; }
  catch { $('qr').textContent = 'Impossibile creare il QR.'; }
});
function readSetupHash() {
  const m = location.hash.match(/^#setup=(.+)$/); if (!m) return false;
  history.replaceState(null, '', location.pathname + '#impostazioni');
  try { const c = JSON.parse(fromB64(decodeURIComponent(m[1]))); if (c.owner && c.repo && c.token) { cfg = { ...c, gkey: c.gkey || cfg.gkey || '' }; ls.set(K.cfg, cfg); return true; } } catch {}
  return false;
}

$('gSave').addEventListener('click', async () => {
  cfg.gkey = $('g-key').value.trim(); ls.set(K.cfg, cfg);
  const st = $('gStatus'); st.className = 'muted'; st.textContent = 'Provo una ricerca…';
  const { d, err, detail } = await lookup('9788845292613');
  if (d) { st.className = 'ok'; st.textContent = 'Ricerca funzionante: trovato «' + d.titolo + '». Ora puoi premere "Cerca i dati mancanti" qui sotto per completare i libri già scansionati.'; }
  else { st.className = 'err'; st.textContent = (err ? ERRMSG[err] : 'Il libro di prova non è stato trovato: riprova tra qualche minuto.') + (detail ? ' Risposta di Google: «' + detail + '»' : ''); }
});

/* ================= import / export ================= */
$('impGo').addEventListener('click', () => {
  const lines = $('impIsbn').value.split(/[\s,;]+/).map(isbnClean).filter(Boolean);
  let ok = 0, bad = 0, dup = 0;
  for (const s of lines) {
    if (!isbnValid(s)) { bad++; continue; }
    if (live().some(b => b.isbn === s)) { dup++; continue; }
    const b = { id: newId(), creato: Date.now(), isbn: s, titolo: 'ISBN ' + s, stato: 'Da leggere', ...curPos() };
    upsert(b, true); enqueue(b.id); ok++;
  }
  renderAll(); $('impIsbn').value = '';
  $('impSt').textContent = `${ok} aggiunti, ${dup} già presenti, ${bad} non validi. I dati arrivano in pochi secondi per libro.`;
});
$('expCsv').addEventListener('click', () => {
  const cols = FIELDS.filter(f => f !== 'copertina' && f !== 'colore'); const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  download('biblioteca-prampolini.csv', '﻿' + cols.join(';') + '\n' + live().map(b => cols.map(c => q(b[c])).join(';')).join('\n'), 'text/csv;charset=utf-8');
});
$('expJson').addEventListener('click', () => download('biblioteca-prampolini-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ versione: 1, libri: all }, null, 1), 'application/json'));
$('impJson').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const d = JSON.parse(await f.text()); const L = Array.isArray(d) ? d : d.libri; if (!Array.isArray(L)) throw 0; all = merge(all, L.filter(x => x && x.id)); dirty = true; persist(); renderAll(); scheduleSync(); $('bkSt').textContent = `Ripristinati ${L.length} record.`; }
  catch { $('bkSt').textContent = 'File non valido.'; }
});
$('fillAll').addEventListener('click', () => { const L = live().filter(b => b.isbn && (b.todo || !b.editore || !b.copertina)); L.forEach(b => enqueue(b.id)); $('bkSt').textContent = L.length ? `Cerco i dati per ${L.length} libri…` : 'Nessun libro da completare.'; });

/* copertina che non si carica: si usa la copertina disegnata */
document.addEventListener('error', e => {
  const im = e.target; if (!(im instanceof HTMLImageElement) || !im.dataset.fb) return;
  const id = im.closest('[data-id]')?.dataset.id; const b = all.find(x => x.id === id) || {};
  im.outerHTML = genCover(b, im.dataset.fb);
}, true);

/* ================= versione ================= */
$('verTag').textContent = 'v' + APP_VERSION;
$('verInfo').textContent = 'versione ' + APP_VERSION + ' del ' + VERSIONI[0][1];
$('verHist').innerHTML = '<ul class="vlist">' + VERSIONI.map(([v, d, t]) => `<li><b>${esc(v)}</b> (${esc(d)}): ${esc(t)}</li>`).join('') + '</ul>';
{ const seen = ls.get('bib.ver', ''); if (seen && seen !== APP_VERSION) setTimeout(() => toast('Aggiornata alla versione ' + APP_VERSION + ': le novità sono in Impostazioni › Informazioni'), 800); ls.set('bib.ver', APP_VERSION); }

/* ================= avvio ================= */
const fromSetup = readSetupHash();
showCfg(); route(); renderAll();
if (gh.ok()) { if (fromSetup) { location.hash = 'impostazioni'; testAndSync(); } else scheduleSync(100); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
