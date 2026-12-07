// Web del juego · versión 2
// Todo el contenido llega cifrado en data.js. Cada código descifra solo su parte.
{
const D = window.GAME_DATA;
const $app = document.getElementById('app');
const te = new TextEncoder(), td = new TextDecoder();

// ---------- utilidades ----------
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const paras = s => String(s ?? '').split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const store = {
  get(k, d) { try { const v = localStorage.getItem(D.gameId + ':' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(D.gameId + ':' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(D.gameId + ':' + k); } catch {} }
};

// ---------- cifrado (AES-GCM + PBKDF2, igual que tools/build.mjs) ----------
async function hashId(code) {
  const h = await crypto.subtle.digest('SHA-256', te.encode('id:' + code));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}
async function decrypt(blob, pass) {
  const b = Uint8Array.from(atob(blob), c => c.charCodeAt(0));
  const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: b.slice(0, 16), iterations: D.iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(16, 28) }, key, b.slice(28));
  return JSON.parse(td.decode(pt));
}
const tryDecrypt = async (blob, pass) => { try { return await decrypt(blob, pass); } catch { return null; } };

// ---------- estado ----------
const S = { code: null, acc: null, rounds: {}, tab: 'ficha', showSecret: false, showSol: false, fresh: null, urna: 'inicio', pick: [], armed: '' };
const isVictim = () => S.acc && S.acc.role === 'victima';
const isNarr = () => S.acc && (S.acc.role === 'narrador' || S.acc.role === 'victima');

// ---------- iconos ----------
const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  ficha: ic('<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M7.5 17c1-2 2.6-3 4.5-3s3.5 1 4.5 3"/>'),
  secreto: ic('<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
  hechos: ic('<path d="M12 3v18"/><circle cx="12" cy="7" r="2"/><circle cx="12" cy="13" r="2"/><circle cx="12" cy="19" r="2"/><path d="M15 7h5M15 13h5M4 19h5"/>'),
  sos: ic('<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>'),
  pistas: ic('<path d="M4 4h10l6 6v10H4z"/><path d="M14 4v6h6"/><path d="M8 14h8M8 17h5"/>'),
  notas: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>'),
  guion: ic('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  sol: ic('<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3.5"/>'),
  urna: ic('<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M9 10V6h6v4M8 15h8"/>'),
  gente: ic('<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c.8-3.5 3.2-5 6-5s5.2 1.5 6 5M15 15c2.6 0 4.6 1.2 5.5 4"/>')
};

// ---------- escena del login ----------
const SCENE = `<svg viewBox="0 0 400 210" role="img" aria-label="Una masía de noche bajo la tormenta, con una ventana encendida">
<defs>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05121a"/><stop offset="1" stop-color="#16303a"/></linearGradient>
 <radialGradient id="win" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd76a" stop-opacity=".6"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient>
 <g id="tree"><path d="M0 0 L-12 24 H-5 L-16 44 H-6 L-20 68 H20 L6 44 H16 L5 24 H12 Z" fill="#071419"/></g>
</defs>
<rect width="400" height="210" fill="url(#sky)"/>
<path d="M300 10 L286 52 L298 52 L280 96" stroke="#e9f1ff" stroke-width="2.5" fill="none" opacity=".85"/>
<g stroke="#9fb3c4" stroke-width="1" opacity=".35"><path d="M20 20 l-6 14M60 40 l-6 14M110 14 l-6 14M160 46 l-6 14M220 24 l-6 14M250 60 l-6 14M340 30 l-6 14M380 70 l-6 14M90 80 l-6 14M30 100 l-6 14M370 120 l-6 14"/></g>
<use href="#tree" x="40" y="96"/><use href="#tree" x="72" y="110"/><use href="#tree" x="362" y="100"/>
<rect y="176" width="400" height="34" fill="#0a171c"/>
<g transform="translate(130 92)">
 <path d="M-8 34 L70 0 L148 34 Z" fill="#3b2b26"/>
 <rect x="0" y="34" width="140" height="52" fill="#8a7461"/>
 <rect x="0" y="34" width="140" height="6" fill="#6e5b4b"/>
 <rect x="18" y="50" width="20" height="22" fill="#1d2a30"/>
 <rect x="62" y="56" width="18" height="30" rx="2" fill="#4a3529"/>
 <rect x="102" y="50" width="20" height="22" fill="#1d2a30"/>
 <rect x="104" y="12" width="12" height="18" fill="#6e5b4b"/>
</g>
<ellipse cx="242" cy="153" rx="30" ry="22" fill="url(#win)"/>
<rect x="232" y="142" width="20" height="22" fill="#ffd76a" opacity=".9"/>
<g transform="rotate(-8 200 186)"><rect x="-20" y="176" width="440" height="22" fill="#f2c230"/><text x="200" y="192" text-anchor="middle" font-family="Anton,Impact,sans-serif" font-size="13" letter-spacing="3" fill="#1b1b14">NO PASAR · MASIA CLOTATS · NO PASAR · EL AMIGO INVISIBLE · NO PASAR</text></g>
</svg>`;

// ---------- login ----------
function renderLogin(msg = '') {
  $app.innerHTML = `<section class="login">
    <div class="scene">${SCENE}</div>
    <div class="login-box">
      <p class="kicker">${esc(D.subtitulo)}</p>
      <h1>${esc(D.titulo)}</h1>
      <form id="f" autocomplete="off">
        <label for="code">Tu código</label>
        <input id="code" placeholder="ej. chimenea-1234" autocapitalize="none" autocorrect="off" spellcheck="false" required>
        <button class="btn" id="go">Entrar</button>
        <p class="err" role="alert">${esc(msg)}</p>
      </form>
      <p class="hint">Tu código te ha llegado por correo. Es personal: no se lo enseñes a nadie.</p>
    </div></section>`;
  document.getElementById('f').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('go');
    btn.disabled = true; btn.textContent = 'Abriendo…';
    const ok = await login(document.getElementById('code').value);
    if (!ok) renderLogin('Ese código no abre nada. Revísalo.');
  });
}

async function login(raw) {
  const code = norm(raw); if (!code) return false;
  const blob = D.accounts[await hashId(code)]; if (!blob) return false;
  const acc = await tryDecrypt(blob, code); if (!acc) return false;
  Object.assign(S, { code, acc, rounds: {}, showSecret: false, showSol: false, tab: acc.role === 'narrador' ? 'guion' : 'ficha' });
  store.set('session', code);
  if (acc.role === 'jugador') for (const rc of store.get('rc:' + acc.id, [])) await unlock(rc);
  render();
  return true;
}

async function unlock(raw) {
  const rc = norm(raw); if (!rc) return null;
  for (const r of D.rounds) {
    const pub = await tryDecrypt(r.blob, rc);
    if (!pub) continue;
    const mine = (S.acc.rondas || []).find(x => x.n === pub.n);
    const priv = mine ? await tryDecrypt(mine.blob, S.code + '|' + rc) : null;
    S.rounds[pub.n] = { pub, priv };
    const list = store.get('rc:' + S.acc.id, []);
    if (!list.includes(rc)) { list.push(rc); store.set('rc:' + S.acc.id, list); }
    return pub.n;
  }
  return null;
}

// ---------- piezas comunes ----------
const MARK = { '': 'Sin marcar', sos: 'Sospechoso', desc: 'Descartado' };
const NEXT = { '': 'sos', sos: 'desc', desc: '' };
const TAG = {
  cuenta: ['Cuéntalo en esta ronda', 'tag-cuenta'],
  pregunta: ['Solo si te preguntan', 'tag-pregunta'],
  guarda: ['Guárdatelo', 'tag-guarda']
};
const privItems = items => (Array.isArray(items) ? items : [{ tipo: 'pregunta', texto: items }]).map(it => {
  const [label, cls] = TAG[it.tipo] || TAG.pregunta;
  return `<div class="pitem"><span class="tag ${cls}">${label}</span>${paras(it.texto)}</div>`;
}).join('');

function fichaHTML(a) {
  const p = a.personaje || {}, done = store.get('obj:' + a.id, {});
  const ch = a.chuleta;
  return `
    ${ch ? `<section class="card chuleta"><h2>En tres líneas</h2>
      <dl><dt>Lo que dices</dt><dd>${esc(ch.dices)}</dd><dt>Lo que escondes</dt><dd>${esc(ch.escondes)}</dd><dt>Lo que sabes</dt><dd>${esc(ch.sabes)}</dd></dl></section>` : ''}
    <section class="card paper"><h2>Lo que sabe todo el mundo</h2>${paras(a.historia)}</section>
    <section class="card"><h2>Quién eres</h2><p class="lead">${esc(a.nombre)} · ${esc(p.titulo)}</p>${paras(p.descripcion)}</section>
    ${a.acto0 ? `<section class="card"><h2>Durante la cena</h2>${paras(a.acto0)}</section>` : ''}
    ${(a.relaciones || []).length ? `<section class="card"><h2>Tu relación con los demás</h2><ul class="rel">${a.relaciones.map(r => `<li><b>${esc(r.con)}</b>${esc(r.texto)}</li>`).join('')}</ul></section>` : ''}
    ${(a.objetivos || []).length ? `<section class="card"><h2>Tus objetivos</h2><p class="muted" style="font-size:14px">Márcalos cuando los cumplas.</p>
      <ul class="objs">${a.objetivos.map((o, i) => `<li><label><input type="checkbox" class="obj" data-i="${i}" ${done[i] ? 'checked' : ''}><span>${esc(o)}</span></label></li>`).join('')}</ul></section>` : ''}
    ${a.vestuario ? `<section class="card"><h2>Qué llevar</h2>${paras(a.vestuario)}</section>` : ''}`;
}
function secretoHTML(a) {
  return `<section class="card secret ${S.showSecret ? 'open' : ''}">
      <h2>Tu secreto</h2>
      <div class="veil" aria-hidden="${!S.showSecret}">
        ${a.asesino ? '<p class="killer">Eres uno de los asesinos</p>' : ''}
        ${a.role === 'victima' ? '<p class="killer">Eres la víctima</p>' : ''}
        ${paras(a.secreto)}
      </div>
      <button class="btn" id="tSecret">${S.showSecret ? 'Ocultar' : 'Mostrar mi secreto'}</button>
      <p class="hint" style="margin-top:12px">Mira antes quién tienes al lado.</p>
    </section>`;
}

// ---------- vistas del jugador ----------
const PV = {
  ficha() { return fichaHTML(S.acc); },
  secreto() { return secretoHTML(S.acc); },
  hechos() {
    const all = Object.values(S.rounds).flatMap(r => (r.pub.hechos || []).map(h => ({ ...h, n: r.pub.n })));
    all.sort((x, y) => x.orden - y.orden);
    if (!all.length) return '<p class="empty">Aquí se irán apuntando, en orden, los hechos confirmados de cada ronda.</p>';
    return `<p class="hint">Lo que se sabe seguro, ordenado de antes a después.</p>
      <ol class="timeline">${all.map(h => `<li class="${S.fresh === h.n ? 'new' : ''}"><span class="when">${esc(h.cuando)}</span><div>${paras(h.texto)}</div>${h.n > 1 ? `<span class="rtag">Ronda ${h.n}</span>` : ''}</li>`).join('')}</ol>`;
  },
  pistas() {
    const ns = Object.keys(S.rounds).map(Number).sort((a, b) => b - a);
    return `<form id="rf" class="card"><h2>Desbloquear ronda</h2>
      <p class="muted">El narrador dará un código al empezar cada ronda.</p>
      <div class="row"><input id="rc" placeholder="Código de ronda" autocapitalize="none" autocorrect="off" spellcheck="false" aria-label="Código de ronda"><button class="btn" id="rgo">Abrir</button></div>
      <p class="err" id="rerr" role="alert"></p></form>
    ${ns.length ? ns.map(n => {
      const { pub, priv } = S.rounds[n];
      return `<section class="card ${S.fresh === n ? 'new' : ''}"><p class="kicker">Ronda ${n}</p><h2>${esc(pub.titulo)}</h2>${paras(pub.intro)}
        ${(pub.pistas || []).map(p => `<div class="clue"><h3>${esc(p.titulo)}</h3>${paras(p.texto)}</div>`).join('')}
        ${priv ? `<div class="private"><h3>Solo para ti</h3>${privItems(priv.items)}</div>` : ''}</section>`;
    }).join('') : '<p class="empty">Aún no hay pistas. Espera a que el narrador abra la primera ronda.</p>'}`;
  },
  sos() {
    const a = S.acc, m = store.get('marks:' + a.id, {});
    return `<p class="hint">Toca la etiqueta de cada uno para marcarlo: sin marcar, sospechoso o descartado.</p>
    <div class="sus">${a.sospechosos.filter(s => s.id !== a.id).map(s => {
      const st = m[s.id] || '';
      return `<article class="card s ${st}"><header><div><h3>${esc(s.nombre)}</h3><p class="muted">${esc(s.rol)}</p></div>
        <button class="mark" data-s="${esc(s.id)}" aria-label="Marca de ${esc(s.nombre)}: ${MARK[st]}">${MARK[st]}</button></header>${paras(s.publico)}</article>`;
    }).join('')}</div>`;
  },
  notas() {
    return `<section class="card"><h2>Tus notas</h2>
      <label class="muted" for="nt" style="font-weight:400">Se guardan solas en este móvil.</label>
      <textarea id="nt" placeholder="Quién mintió, qué no cuadra, a quién vigilar…">${esc(store.get('notes:' + S.acc.id, ''))}</textarea></section>`;
  }
};
const PTABS = [['ficha', 'Ficha', I.ficha], ['secreto', 'Secreto', I.secreto], ['hechos', 'Hechos', I.hechos], ['pistas', 'Pistas', I.pistas], ['sos', 'Sospechosos', I.sos], ['notas', 'Notas', I.notas]];

// ---------- vistas del narrador ----------
const NV = {
  guion() {
    const a = S.acc;
    return `<section class="card paper"><h2>Resumen en 5 minutos</h2>${paras(a.resumen)}</section>
    <section class="card"><h2>Códigos de ronda</h2><ul class="codes">${a.rondas.map(r => `<li><span>Ronda ${r.n} · ${esc(r.titulo)}</span><span class="code">${esc(r.codigo)}</span></li>`).join('')}</ul></section>
    ${(a.guion0 ? `<section class="card"><p class="kicker">Antes de empezar</p><h2>${esc(a.guion0.titulo)}</h2>${paras(a.guion0.texto)}</section>` : '')}
    ${a.rondas.map(r => `<section class="card"><p class="kicker">Ronda ${r.n} · código <span class="code">${esc(r.codigo)}</span></p><h2>${esc(r.titulo)}</h2>
      <p class="sub">Lee en voz alta</p><div class="read">${paras(r.leer)}</div>
      <p class="sub">Qué hacer</p>${paras(r.instrucciones)}
      ${(r.pistas || []).length ? `<p class="sub">Pistas públicas que se desbloquean</p><ul>${r.pistas.map(p => `<li>${esc(p.titulo)}</li>`).join('')}</ul>` : ''}</section>`).join('')}`;
  },
  sol() {
    return `<section class="card secret ${S.showSol ? 'open' : ''}"><h2>La solución</h2>
      <div class="veil" aria-hidden="${!S.showSol}">${paras(S.acc.solucion)}</div>
      <button class="btn" id="tSol">${S.showSol ? 'Ocultar' : 'Mostrar solución'}</button></section>`;
  },
  gente() {
    return `<section class="card"><h2>Chuleta de jugadores</h2>${S.acc.fichas.map(f => `<details><summary>${esc(f.nombre)} · ${esc(f.titulo)}</summary>
      ${f.asesino ? '<p class="killer">Asesino</p>' : ''}
      <p class="sub">Secreto</p>${paras(f.secreto)}
      ${(f.rondas || []).map(r => `<p class="sub">Ronda ${r.n}</p>${privItems(r.items)}`).join('')}</details>`).join('')}</section>`;
  }
};
NV.urna = function () {
  const names = S.acc.fichas.map(f => f.nombre), total = names.length;
  const votes = store.get('urna', []);
  if (S.urna === 'votar') {
    return `<section class="card"><h2>Tu voto</h2><p class="muted">Elige a una o dos personas. Nadie más verá lo que votas.</p>
      <div class="ballot">${names.map(n => `<button class="bopt ${S.pick.includes(n) ? 'on' : ''}" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <button class="btn" id="uConf" ${S.pick.length ? '' : 'disabled'} style="width:100%;margin-top:14px">Confirmar voto${S.pick.length ? ` (${S.pick.length})` : ''}</button>
      <button class="ghost" id="uBack" style="width:100%;margin-top:8px">Volver</button></section>`;
  }
  if (S.urna === 'hecho') {
    return `<section class="card urna-ok"><h2>Voto guardado</h2><p>Devuelve el móvil al narrador o pásalo al siguiente.</p>
      <button class="btn" id="uNext" style="width:100%">Siguiente votante</button></section>`;
  }
  if (S.urna === 'resultados') {
    const c = {}; votes.flat().forEach(n => c[n] = (c[n] || 0) + 1);
    const rows = names.map(n => [n, c[n] || 0]).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...rows.map(r => r[1]));
    return `<section class="card"><h2>Resultados</h2><p class="muted">${votes.length} votos. Cada uno podía señalar a una o dos personas.</p>
      <div class="bars">${rows.map(([n, v]) => `<div class="bar"><span class="bn">${esc(n)}</span><span class="bt"><i style="width:${v / max * 100}%"></i></span><b>${v}</b></div>`).join('')}</div>
      <button class="ghost" id="uHide" style="width:100%;margin-top:14px">Ocultar resultados</button></section>
      <section class="card"><h2>Nueva votación</h2><p class="muted">Borra todos los votos de este móvil.</p>
      <button class="ghost danger" id="uReset" style="width:100%">${S.armed === 'reset' ? 'Toca otra vez para borrar' : 'Borrar votos'}</button></section>`;
  }
  const done = votes.length >= total;
  return `<section class="card"><h2>Votación secreta</h2>
    <p>Pasa el móvil: cada jugador vota a solas a una o dos personas y lo devuelve. Nadie ve los votos de los demás.</p>
    <p class="big">${votes.length} <span>de ${total} votos</span></p>
    <button class="btn" id="uVote" style="width:100%">Votar</button>
    <button class="ghost" id="uRes" style="width:100%;margin-top:8px">${done ? 'Ver resultados' : (S.armed === 'res' ? 'Faltan votos: toca otra vez para verlos igualmente' : 'Ver resultados')}</button></section>`;
};
const NTABS = [['guion', 'Guion', I.guion], ['urna', 'Urna', I.urna], ['sol', 'Solución', I.sol], ['gente', 'Jugadores', I.gente]];
const VTABS = [['ficha', 'Ficha', I.ficha], ['secreto', 'Secreto', I.secreto], ['guion', 'Guion', I.guion], ['urna', 'Urna', I.urna], ['sol', 'Solución', I.sol], ['gente', 'Jugadores', I.gente]];

// ---------- pintar ----------
function render() {
  const a = S.acc;
  const tabs = a.role === 'narrador' ? NTABS : a.role === 'victima' ? VTABS : PTABS;
  const views = { ...PV, ...NV };
  if (!tabs.some(t => t[0] === S.tab)) S.tab = tabs[0][0];
  const title = a.role === 'narrador' ? 'El narrador' : a.personaje.titulo;
  $app.innerHTML = `<header class="top"><div><p class="kicker">${a.role === 'narrador' ? 'Narrador' : esc(a.nombre)}</p><h1>${esc(title)}</h1></div>
    <button class="ghost" id="out">Salir</button></header>
    <div class="view">${views[S.tab]()}</div>
    <nav class="tabs" aria-label="Secciones">${tabs.map(([id, label, icon]) => `<button data-tab="${id}" class="${S.tab === id ? 'on' : ''}" aria-current="${S.tab === id}">${icon}<span>${label}</span></button>`).join('')}</nav>`;
  S.fresh = null;
  bind();
}

function bind() {
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    S.tab = b.dataset.tab; S.showSecret = false; S.showSol = false; S.urna = 'inicio'; S.pick = []; S.armed = ''; render(); window.scrollTo(0, 0);
  }));
  on('out', 'click', () => { store.del('session'); S.acc = null; S.code = null; renderLogin(); });
  on('tSecret', 'click', () => { S.showSecret = !S.showSecret; render(); });
  on('tSol', 'click', () => { S.showSol = !S.showSol; render(); });
  document.querySelectorAll('.mark').forEach(b => b.addEventListener('click', () => {
    const k = 'marks:' + S.acc.id, m = store.get(k, {});
    m[b.dataset.s] = NEXT[m[b.dataset.s] || '']; store.set(k, m); render();
  }));
  document.querySelectorAll('.obj').forEach(c => c.addEventListener('change', () => {
    const k = 'obj:' + S.acc.id, m = store.get(k, {});
    m[c.dataset.i] = c.checked; store.set(k, m);
  }));
  const total = () => S.acc.fichas.length;
  on('uVote', 'click', () => { S.urna = 'votar'; S.pick = []; S.armed = ''; render(); window.scrollTo(0, 0); });
  on('uBack', 'click', () => { S.urna = 'inicio'; S.pick = []; render(); });
  document.querySelectorAll('.bopt').forEach(b => b.addEventListener('click', () => {
    const n = b.dataset.n;
    if (S.pick.includes(n)) S.pick = S.pick.filter(x => x !== n);
    else if (S.pick.length < 2) S.pick.push(n);
    render();
  }));
  on('uConf', 'click', () => { const v = store.get('urna', []); v.push(S.pick.slice()); store.set('urna', v); S.pick = []; S.urna = 'hecho'; render(); });
  on('uNext', 'click', () => { S.urna = 'inicio'; render(); });
  on('uRes', 'click', () => {
    const done = store.get('urna', []).length >= total();
    if (done || S.armed === 'res') { S.urna = 'resultados'; S.armed = ''; } else S.armed = 'res';
    render();
  });
  on('uHide', 'click', () => { S.urna = 'inicio'; render(); });
  on('uReset', 'click', () => {
    if (S.armed === 'reset') { store.set('urna', []); S.armed = ''; S.urna = 'inicio'; } else S.armed = 'reset';
    render();
  });
  on('nt', 'input', e => store.set('notes:' + S.acc.id, e.target.value));
  on('rf', 'submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('rgo'), err = document.getElementById('rerr');
    btn.disabled = true; btn.textContent = '…';
    const n = await unlock(document.getElementById('rc').value);
    if (n) { S.fresh = n; render(); }
    else { btn.disabled = false; btn.textContent = 'Abrir'; err.textContent = 'Ese código no es de ninguna ronda.'; }
  });
}

// ---------- sin cobertura: guarda la web en el móvil ----------
try {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
} catch {}

// ---------- arranque ----------
(async () => {
  if (!D || !window.crypto || !crypto.subtle) {
    $app.innerHTML = '<p class="boot">Este navegador no puede abrir el juego. Ábrelo desde el enlace (https) con Chrome o Safari actualizados.</p>';
    return;
  }
  const saved = store.get('session', null);
  if (!(saved && await login(saved))) renderLogin();
})();
}
