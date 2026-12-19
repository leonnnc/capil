/* ============================================================
   Capil · Lógica de la aplicación
   Local-first, sin dependencias. Estado en localStorage.
   ============================================================ */
'use strict';

const STORE_KEY = 'capil.state.v1';
const DAY = 86400000;

const ICONS = {
  wash: '<svg viewBox="0 0 24 24"><path d="M12 3.5s5.2 5.6 5.2 9.1a5.2 5.2 0 0 1-10.4 0C6.8 9.1 12 3.5 12 3.5Z"/><path d="M9.6 13.2a2.4 2.4 0 0 0 2.4 2.4"/></svg>',
  treat: '<svg viewBox="0 0 24 24"><path d="M12 3.5v4M12 16.5v4M4.9 7.4l2.8 2.8M16.3 13.8l2.8 2.8M3.5 12h4M16.5 12h4M4.9 16.6l2.8-2.8M16.3 10.2l2.8-2.8"/></svg>',
  empty: '<svg viewBox="0 0 24 24"><path d="M12 3.5s5.2 5.6 5.2 9.1a5.2 5.2 0 0 1-10.4 0C6.8 9.1 12 3.5 12 3.5Z"/><path d="M8.6 16.4h6.8"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M15.2 4.8 19.2 8.8 8 20H4v-4Z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.9 12.2h9.2L17.5 7"/></svg>'
};

/* ---------------- Estado ---------------- */
const DEFAULT_STATE = {
  version: 1,
  profile: {
    name: '',
    intervalDays: 3,
    treatment: '',
    startDate: '',
    weeks: 8,
    sessionsPerWeek: 1
  },
  entries: []
};

const clone = obj => (typeof structuredClone === 'function'
  ? structuredClone(obj)
  : JSON.parse(JSON.stringify(obj)));

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return clone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      profile: Object.assign({}, DEFAULT_STATE.profile, parsed.profile || {}),
      entries: Array.isArray(parsed.entries) ? parsed.entries.filter(isValidEntry) : []
    };
  } catch (err) {
    console.warn('Capil: no se pudo leer el estado guardado.', err);
    return clone(DEFAULT_STATE);
  }
}

function isValidEntry(e) {
  return e && typeof e === 'object' && e.id && e.at && (e.kind === 'lavado' || e.kind === 'tratamiento');
}

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.warn('Capil: no se pudo guardar.', err);
    toast('No se pudo guardar. Revisa el espacio del navegador.');
    return false;
  }
}

/* ---------------- Utilidades ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const pad = n => String(n).padStart(2, '0');
const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dayDiff = (a, b) => Math.round((startOfDay(a) - startOfDay(b)) / DAY);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const fmtDate = d => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(d);
const fmtDateFull = d => new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
const fmtTime = d => new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
const capitalize = s => s.charAt(0).toUpperCase() + s.slice(1);

function relDays(n) {
  if (n === 0) return 'hoy';
  if (n === 1) return 'ayer';
  if (n === -1) return 'mañana';
  if (n > 1) return `hace ${n} días`;
  return `en ${Math.abs(n)} días`;
}

function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function localInputValue(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const uid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------------- Derivados ---------------- */
function sortedEntries() {
  return state.entries.slice().sort((a, b) => new Date(b.at) - new Date(a.at));
}
function washes() {
  return sortedEntries().filter(e => e.kind === 'lavado');
}
function treatments() {
  return sortedEntries().filter(e => e.kind === 'tratamiento');
}
function gaps() {
  const list = washes().slice().reverse(); // ascendente
  const out = [];
  for (let i = 1; i < list.length; i++) {
    out.push({
      days: Math.max(0, dayDiff(list[i].at, list[i - 1].at)),
      from: new Date(list[i - 1].at),
      to: new Date(list[i].at)
    });
  }
  return out.reverse(); // más reciente primero
}

function metrics() {
  const target = clamp(Number(state.profile.intervalDays) || 3, 1, 60);
  const last = washes()[0] || null;
  const g = gaps();
  const recentGaps = g.slice(0, 10);
  const avg = recentGaps.length
    ? recentGaps.reduce((s, x) => s + x.days, 0) / recentGaps.length
    : null;

  const inTarget = g.filter(x => x.days <= target);
  const adherence = g.length ? Math.round((inTarget.length / g.length) * 100) : null;

  let streak = 0;
  for (const item of g) {
    if (item.days <= target) streak++;
    else break;
  }

  const daysSince = last ? Math.max(0, dayDiff(new Date(), last.at)) : null;
  const nextDate = last ? addDays(startOfDay(last.at), target) : null;
  const daysToNext = nextDate ? dayDiff(nextDate, new Date()) : null;

  const ratio = last ? daysSince / target : 0;
  let status = 'sin-datos';
  if (last) {
    if (ratio > 1) status = 'atrasado';
    else if (ratio >= 0.8) status = 'cerca';
    else status = 'en-rango';
  }

  const monthCount = washes().filter(w => dayDiff(new Date(), w.at) < 30 && dayDiff(new Date(), w.at) >= 0).length;

  const scalpList = washes().filter(w => w.scalp).slice(0, 8).map(w => Number(w.scalp));
  const scalpAvg = scalpList.length ? scalpList.reduce((a, b) => a + b, 0) / scalpList.length : null;

  const shedList = washes().filter(w => w.shedding).slice(0, 8).map(w => Number(w.shedding));
  const shedAvg = shedList.length ? shedList.reduce((a, b) => a + b, 0) / shedList.length : null;

  return {
    target, last, gaps: g, avg, adherence, streak, daysSince, nextDate, daysToNext,
    status, monthCount, scalpAvg, shedAvg,
    totalWashes: washes().length,
    totalTreatments: treatments().length
  };
}

function treatmentPlan() {
  const p = state.profile;
  const start = p.startDate ? startOfDay(p.startDate) : null;
  const weeks = Number(p.weeks) || 0;
  if (!start || !weeks) return null;
  const totalDays = weeks * 7;
  const elapsed = clamp(dayDiff(new Date(), start), 0, totalDays);
  const pct = Math.round((elapsed / totalDays) * 100);
  const currentWeek = clamp(Math.floor(elapsed / 7) + 1, 1, weeks);
  const remaining = Math.max(0, totalDays - elapsed);
  return { start, weeks, totalDays, elapsed, pct, currentWeek, remaining, done: elapsed >= totalDays, sessions: Number(p.sessionsPerWeek) || 0 };
}

/* ---------------- Navegación ---------------- */
const VIEW_TITLES = { home: 'Inicio', history: 'Historial', progress: 'Progreso', settings: 'Ajustes' };
let currentView = 'home';

function goTo(view) {
  if (!VIEW_TITLES[view]) return;
  currentView = view;
  $$('.view').forEach(v => v.classList.toggle('is-active', v.id === 'view-' + view));
  $$('.nav-item, .tab').forEach(b => b.classList.toggle('is-active', b.dataset.view === view));
  $('#viewTitle').textContent = VIEW_TITLES[view];
  if (location.hash !== '#' + view) {
    try { history.replaceState(null, '', '#' + view); } catch (e) { /* file:// */ }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  render();
}

/* ---------------- Render principal ---------------- */
function render() {
  const m = metrics();
  renderHeader(m);
  renderStatus(m);
  if (currentView === 'home') renderHome(m);
  if (currentView === 'history') renderHistory(m);
  if (currentView === 'progress') renderProgress(m);
  if (currentView === 'settings') renderSettings();
}

function renderHeader() {
  const today = new Date();
  $('#todayLabel').textContent = capitalize(fmtDateFull(today));
}

function renderStatus(m) {
  const pill = $('#sidebarStatus');
  pill.className = 'pill-status' + (m.status === 'atrasado' ? ' is-warn' : m.status === 'sin-datos' ? '' : ' is-ok');
  $('#sidebarStatusText').textContent = m.status === 'sin-datos'
    ? 'Sin registros'
    : m.status === 'atrasado' ? 'Lavado pendiente' : 'Al día';
}

function renderHome(m) {
  const p = state.profile;

  /* Anillo */
  const ring = $('#heroRing');
  const circle = $('#ringProgress');
  const C = 2 * Math.PI * 86;
  circle.style.strokeDasharray = C.toFixed(2);

  if (m.daysSince == null) {
    circle.style.strokeDashoffset = C.toFixed(2);
    $('#ringValue').textContent = '—';
    $('#ringLabel').textContent = 'sin registros';
    ring.classList.remove('is-over');
  } else {
    const progress = clamp(m.daysSince / m.target, 0, 1);
    circle.style.strokeDashoffset = (C * (1 - progress)).toFixed(2);
    $('#ringValue').textContent = m.daysSince;
    $('#ringLabel').textContent = m.daysSince === 1 ? 'día' : 'días';
    ring.classList.toggle('is-over', m.status === 'atrasado');
  }

  /* Estado */
  const chip = $('#heroStatus');
  chip.className = 'status-chip';
  const title = $('#heroTitle');
  const text = $('#heroText');

  const namePart = p.name ? `, ${p.name.split(' ')[0]}` : '';
  if (m.status === 'sin-datos') {
    chip.textContent = 'Configura tu plan';
    title.textContent = `Bienvenido a Capil${namePart}`;
    text.textContent = 'Registra tu primer lavado para empezar a medir tu frecuencia y proteger el tratamiento.';
  } else if (m.status === 'atrasado') {
    chip.classList.add('is-over');
    chip.textContent = 'Fuera de rango';
    title.textContent = 'Ya toca lavar';
    text.textContent = `Han pasado ${m.daysSince} días desde el último lavado y tu objetivo es cada ${m.target}. Registrar el lavado hoy mantiene el seguimiento fiable.`;
  } else if (m.status === 'cerca') {
    chip.classList.add('is-warn');
    chip.textContent = 'Próximo lavado';
    title.textContent = 'Estás en la ventana de lavado';
    text.textContent = `Vas por el día ${m.daysSince} de un ciclo de ${m.target}. Puedes lavar hoy sin salir de tu plan.`;
  } else {
    chip.classList.add('is-ok');
    chip.textContent = 'En rango';
    title.textContent = 'Tu frecuencia está bajo control';
    text.textContent = `Día ${m.daysSince} de ${m.target}. Mantén el ciclo hasta el ${fmtDate(m.nextDate)} para no alterar el tratamiento.`;
  }

  $('#lastWashText').textContent = m.last
    ? `${fmtDate(new Date(m.last.at))} · ${relDays(m.daysSince)}`
    : 'Sin registros';
  $('#nextWashText').textContent = m.nextDate
    ? `${fmtDate(m.nextDate)} · ${relDays(-m.daysToNext)}`
    : '—';

  /* Métricas */
  $('#statAdherence').textContent = m.adherence == null ? '—' : m.adherence + '%';
  $('#statAdherenceNote').textContent = m.adherence == null
    ? 'Necesitas al menos 2 lavados'
    : `${m.gaps.filter(g => g.days <= m.target).length} de ${m.gaps.length} ciclos a tiempo`;

  $('#statAvg').textContent = m.avg == null ? '—' : m.avg.toFixed(1) + ' d';
  $('#statAvgNote').textContent = `Objetivo: ${m.target} ${m.target === 1 ? 'día' : 'días'}`;

  $('#statMonth').textContent = String(m.monthCount);
  $('#statMonthNote').textContent = m.monthCount === 0
    ? 'Sin registros este mes'
    : m.monthCount === 1 ? '1 lavado registrado' : `${m.monthCount} lavados registrados`;

  const plan = treatmentPlan();
  if (plan) {
    $('#statTreatment').textContent = `${plan.currentWeek}/${plan.weeks}`;
    $('#statTreatmentNote').textContent = plan.done
      ? 'Plan completado'
      : `Semana actual · ${plan.pct}% del plan`;
  } else {
    $('#statTreatment').textContent = '—';
    $('#statTreatmentNote').textContent = 'Sin plan definido';
  }

  renderPlan(m);
  renderRecent(m);
}

function renderPlan(m) {
  const items = [];
  const plan = treatmentPlan();

  if (m.status === 'sin-datos') {
    items.push({
      state: 'todo',
      title: 'Registra tu primer lavado',
      text: 'Con el primer registro Capil calcula tu ciclo, tu adherencia y tu próximo lavado.'
    });
  } else if (m.status === 'atrasado') {
    items.push({
      state: 'todo',
      title: `Lavado pendiente (${m.daysSince - m.target} día${m.daysSince - m.target === 1 ? '' : 's'} de retraso)`,
      text: 'Lava con agua tibia y registra la sesión para retomar el ciclo.'
    });
  } else if (m.status === 'cerca') {
    items.push({
      state: 'todo',
      title: 'Ventana de lavado abierta',
      text: `Hoy es el día ${m.daysSince} del ciclo. Registrarás el lavado a tiempo.`
    });
  } else {
    items.push({
      state: 'done',
      title: 'Lavado dentro del rango',
      text: `Próximo lavado estimado: ${fmtDate(m.nextDate)} (${relDays(-m.daysToNext)}).`
    });
  }

  if (plan) {
    if (plan.done) {
      items.push({ state: 'done', title: 'Plan de tratamiento completado', text: `${plan.weeks} semanas registradas. Valora con tu especialista el siguiente paso.` });
    } else if (plan.sessions > 0) {
      const lastTreat = treatments()[0];
      const every = Math.max(1, Math.round(7 / plan.sessions));
      const nextTreat = lastTreat ? addDays(startOfDay(lastTreat.at), every) : new Date();
      const d = dayDiff(nextTreat, new Date());
      items.push({
        state: d <= 0 ? 'todo' : 'info',
        title: d <= 0 ? 'Sesión de tratamiento pendiente' : 'Siguiente sesión de tratamiento',
        text: d <= 0
          ? `Toca aplicación de ${state.profile.treatment || 'tratamiento'}. Registra la sesión al terminar.`
          : `${fmtDate(nextTreat)} · ${relDays(-d)}.`
      });
    }
  } else {
    items.push({ state: 'todo', title: 'Define tu plan de tratamiento', text: 'Añade fecha de inicio y duración en Ajustes para ver tu avance real.' });
  }

  const lastWash = m.last;
  if (lastWash && Number(lastWash.scalp) <= 2) {
    items.push({ state: 'todo', title: 'Cuero cabelludo sensible', text: 'Tu último registro marcó irritación: alarga el ciclo, usa agua tibia y evita frotar con fuerza.' });
  } else if (lastWash) {
    items.push({ state: 'done', title: 'Cuero cabelludo estable', text: `Confort ${lastWash.scalp || '—'}/5 en el último lavado. Sin señales de irritación.` });
  }

  if (lastWash && Number(lastWash.shedding) === 3) {
    items.push({ state: 'todo', title: 'Caída alta registrada', text: 'Anota si se repite en los próximos lavados; es información clave para tu especialista.' });
  }

  if (!items.length) {
    items.push({ state: 'todo', title: 'Empieza tu bitácora', text: 'Registra lavados y tratamientos para ver recomendaciones aquí.' });
  }

  $('#planTag').textContent = m.status === 'sin-datos' ? 'Primer paso' : capitalize(relDays(0));
  $('#planList').innerHTML = items.slice(0, 4).map(it => `
    <li class="check-item is-${it.state}">
      <span class="mark" aria-hidden="true">${it.state === 'done' ? '✓' : '•'}</span>
      <div class="check-body">
        <strong>${esc(it.title)}</strong>
        <span>${esc(it.text)}</span>
      </div>
    </li>`).join('');
}

function renderRecent() {
  const list = sortedEntries().slice(0, 4);
  const el = $('#recentList');
  if (!list.length) {
    el.innerHTML = `
      <div class="empty" style="padding:34px 18px">
        <div class="empty-art">${ICONS.empty}</div>
        <h4>Aún no hay actividad</h4>
        <p>Tu primer registro aparecerá aquí con su fecha y detalles.</p>
      </div>`;
    return;
  }
  el.innerHTML = list.map(e => {
    const d = new Date(e.at);
    return `
      <button class="mini${e.kind === 'tratamiento' ? ' is-treat' : ''}" data-edit="${e.id}" type="button">
        <span class="mini-icon">${e.kind === 'tratamiento' ? ICONS.treat : ICONS.wash}</span>
        <span class="mini-body">
          <strong>${e.kind === 'lavado' ? esc(e.washType || 'Lavado') : esc(e.treatType || 'Tratamiento')}</strong>
          <span>${e.kind === 'lavado' ? 'Lavado' : 'Tratamiento'} · ${relDays(dayDiff(new Date(), d))}</span>
        </span>
        <span class="mini-date">${fmtDate(d)}</span>
      </button>`;
  }).join('');
}

/* ---------------- Historial ---------------- */
let historyFilter = 'all';

function renderHistory(m) {
  const all = sortedEntries();
  const entries = all.filter(e => historyFilter === 'all' || e.kind === historyFilter);
  const el = $('#timeline');

  if (!entries.length) {
    el.innerHTML = `
      <div class="empty">
        <div class="empty-art">${ICONS.empty}</div>
        <h4>${historyFilter === 'tratamiento' ? 'Sin tratamientos registrados' : historyFilter === 'lavado' ? 'Sin lavados registrados' : 'Tu historial está vacío'}</h4>
        <p>${historyFilter === 'all'
          ? 'Cada lavado y cada tratamiento que registres quedará aquí, ordenado por fecha.'
          : 'Cambia el filtro o añade un registro nuevo para empezar.'}</p>
        <button class="btn btn-primary" data-open-wash="${historyFilter === 'tratamiento' ? 'tratamiento' : 'lavado'}" type="button">Añadir registro</button>
      </div>`;
    return;
  }

  const chrono = washes().slice().reverse();
  const gapById = new Map();
  chrono.forEach((w, i) => {
    if (i > 0) gapById.set(w.id, Math.max(0, dayDiff(w.at, chrono[i - 1].at)));
  });

  el.innerHTML = entries.map(e => {
    const d = new Date(e.at);
    const isWash = e.kind === 'lavado';
    const tags = [];

    if (isWash) {
      if (e.washType) tags.push(`<span class="tag">${esc(e.washType)}</span>`);
      if (e.waterTemp) tags.push(`<span class="tag">Agua ${esc(e.waterTemp.toLowerCase())}</span>`);
      if (e.scalp) {
        const s = Number(e.scalp);
        const cls = s >= 4 ? 'tag-ok' : s === 3 ? '' : 'tag-bad';
        tags.push(`<span class="tag ${cls}">Cuero ${s}/5</span>`);
      }
      if (e.shedding) {
        const sh = Number(e.shedding);
        tags.push(`<span class="tag ${sh === 1 ? 'tag-ok' : sh === 3 ? 'tag-bad' : ''}">Caída ${sh === 1 ? 'baja' : sh === 2 ? 'media' : 'alta'}</span>`);
      }
      if (e.products) {
        e.products.split(',').map(p => p.trim()).filter(Boolean).slice(0, 3)
          .forEach(p => tags.push(`<span class="tag">${esc(p)}</span>`));
      }
    } else if (e.treatType) {
      tags.push(`<span class="tag">${esc(e.treatType)}</span>`);
    }

    const gap = gapById.get(e.id);
    return `
      <article class="tl-item${isWash ? '' : ' is-treat'}">
        <div class="tl-icon">${isWash ? ICONS.wash : ICONS.treat}</div>
        <div>
          <div class="tl-title">
            <strong>${isWash ? esc(e.washType || 'Lavado') : esc(e.treatType || 'Tratamiento')}</strong>
            <em>${capitalize(fmtDateFull(d))} · ${fmtTime(d)}</em>
          </div>
          <div class="tl-tags">${tags.join('')}</div>
          ${e.notes ? `<p class="tl-notes">${esc(e.notes)}</p>` : ''}
        </div>
        <div class="tl-side">
          ${gap != null ? `<span class="tl-gap">${gap} ${gap === 1 ? 'día' : 'días'} desde el anterior</span>` : '<span class="tl-gap">Primer registro</span>'}
          <button class="icon-btn" data-edit="${e.id}" type="button" aria-label="Editar registro">${ICONS.edit}</button>
        </div>
      </article>`;
  }).join('');
}

/* ---------------- Progreso ---------------- */
function renderProgress(m) {
  renderChart(m);

  $('#statStreak').textContent = String(m.streak);
  $('#statScalp').textContent = m.scalpAvg == null ? '—' : m.scalpAvg.toFixed(1);
  $('#statShed').textContent = m.shedAvg == null ? '—' : (m.shedAvg < 1.7 ? 'Baja' : m.shedAvg < 2.5 ? 'Media' : 'Alta');
  const total = m.totalWashes + m.totalTreatments;
  $('#statTotal').textContent = String(total);
  $('#statTotalNote').textContent = total ? `${m.totalWashes} lavados · ${m.totalTreatments} tratamientos` : 'Sin registros';

  renderTypeBars();
  renderHeat();
}

function renderChart(m) {
  const maxBars = window.innerWidth < 700 ? 6 : 10;
  const data = m.gaps.slice(0, maxBars).reverse();
  const wrap = $('#chartWrap');
  $('#chartTag').textContent = data.length ? `Últimos ${data.length}` : 'Sin datos';

  if (!data.length) {
    wrap.innerHTML = `
      <div class="empty" style="padding:38px 18px">
        <div class="empty-art">${ICONS.empty}</div>
        <h4>Necesitas 2 lavados</h4>
        <p>Con el segundo lavado Capil empieza a dibujar tus intervalos reales.</p>
      </div>`;
    return;
  }

  const W = 900, H = 300, PL = 40, PR = 18, PT = 34, PB = 40;
  const plotW = W - PL - PR, plotH = H - PT - PB;
  const n = data.length;
  const maxVal = Math.max(m.target, ...data.map(d => d.days), 2) * 1.25;
  const yOf = v => PT + plotH - (v / maxVal) * plotH;
  const step = plotW / n;
  const barW = Math.min(30, step * 0.46);

  const bars = data.map((d, i) => {
    const cx = PL + step * (i + 0.5);
    const x = cx - barW / 2;
    const top = yOf(d.days);
    const h = Math.max(2, PT + plotH - top);
    const late = d.days > m.target;
    return `
      <rect class="bar-bg" x="${x.toFixed(1)}" y="${PT}" width="${barW.toFixed(1)}" height="${plotH}" rx="7"/>
      <rect class="bar-real" x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="7"
        style="${late ? 'fill:url(#barLate)' : ''}"/>
      <text class="chart-value" x="${cx.toFixed(1)}" y="${(top - 8).toFixed(1)}" text-anchor="middle">${d.days}</text>
      <text class="chart-label" x="${cx.toFixed(1)}" y="${(H - 12).toFixed(1)}" text-anchor="middle">${fmtDate(d.to)}</text>`;
  }).join('');

  const targetY = yOf(m.target).toFixed(1);

  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Días entre lavados de los últimos ${n} ciclos">
      <defs>
        <linearGradient id="barGrad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#6366f1"/>
          <stop offset="55%" stop-color="#22d3ee"/>
          <stop offset="100%" stop-color="#a5f3fc"/>
        </linearGradient>
        <linearGradient id="barLate" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#fb7185"/>
          <stop offset="100%" stop-color="#fda4af"/>
        </linearGradient>
      </defs>
      <line x1="${PL}" y1="${PT + plotH}" x2="${W - PR}" y2="${PT + plotH}" stroke="rgba(255,255,255,0.12)"/>
      ${bars}
      <line class="chart-target" x1="${PL}" y1="${targetY}" x2="${W - PR}" y2="${targetY}"/>
    </svg>`;
}

function renderTypeBars() {
  const counts = new Map();
  washes().forEach(w => {
    const key = w.washType || 'Lavado';
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  treatments().forEach(t => {
    const key = 'Tratamiento · ' + (t.treatType || 'General');
    counts.set(key, (counts.get(key) || 0) + 1);
  });

  const el = $('#typeBars');
  const rows = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  if (!rows.length) {
    el.innerHTML = '<p class="panel-text">Aún no hay registros para analizar.</p>';
    return;
  }
  const total = rows.reduce((s, r) => s + r[1], 0);
  el.innerHTML = rows.map(([label, value]) => `
    <div class="bar-row">
      <div class="bar-top"><span>${esc(label)}</span><b>${value}</b></div>
      <div class="bar-rail"><div class="bar-fill" style="width:${Math.round((value / total) * 100)}%"></div></div>
    </div>`).join('');
}

function renderHeat() {
  const el = $('#heat');
  const today = startOfDay(new Date());
  const washDays = new Set(washes().map(w => startOfDay(w.at).getTime()));
  const treatDays = new Set(treatments().map(t => startOfDay(t.at).getTime()));
  const cells = [];

  for (let i = 27; i >= 0; i--) {
    const day = addDays(today, -i);
    const key = day.getTime();
    let cls = 'heat-cell';
    if (washDays.has(key)) cls += ' is-wash';
    else if (treatDays.has(key)) cls += ' is-treat';
    if (i === 0) cls += ' is-today';
    cells.push(`<div class="${cls}" title="${esc(fmtDateFull(day))}"></div>`);
  }
  el.innerHTML = cells.join('');
}

/* ---------------- Ajustes ---------------- */
function renderSettings() {
  const p = state.profile;
  $('#pName').value = p.name || '';
  $('#pInterval').value = p.intervalDays || '';
  $('#pTreatment').value = p.treatment || '';
  $('#pStart').value = p.startDate || '';
  $('#pWeeks').value = p.weeks || '';
  $('#pSessions').value = p.sessionsPerWeek != null ? p.sessionsPerWeek : '';
}

/* ---------------- Modal de registro ---------------- */
let entryKind = 'lavado';
let editingId = null;

function setEntryKind(kind) {
  entryKind = kind === 'tratamiento' ? 'tratamiento' : 'lavado';
  $$('.seg-btn').forEach(b => {
    const on = b.dataset.kind === entryKind;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', String(on));
  });
  const isWash = entryKind === 'lavado';
  $('#fieldWashType').hidden = !isWash;
  $('#fieldTemp').hidden = !isWash;
  $('#fieldShed').hidden = !isWash;
  $('#fieldTreatType').hidden = isWash;
  $('#modalTitle').textContent = (editingId ? 'Editar ' : 'Registrar ') + (isWash ? 'lavado' : 'tratamiento');
  $('#modalEyebrow').textContent = editingId ? 'Actualizar registro' : 'Nuevo registro';
}

function openModal(kind = 'lavado', id = null) {
  editingId = id || null;
  const entry = id ? state.entries.find(e => e.id === id) : null;

  $('#entryForm').reset();
  $('#entryId').value = id || '';
  $('#btnDeleteEntry').hidden = !id;

  if (entry) {
    setEntryKind(entry.kind);
    $('#entryDate').value = localInputValue(entry.at);
    $('#entryWashType').value = entry.washType || 'Completo';
    $('#entryTreatType').value = entry.treatType || 'Hidratación';
    $('#entryTemp').value = entry.waterTemp || 'Tibia';
    $('#entryScalp').value = entry.scalp || '4';
    $('#entryShed').value = entry.shedding || '1';
    $('#entryProducts').value = entry.products || '';
    $('#entryNotes').value = entry.notes || '';
  } else {
    setEntryKind(kind);
    $('#entryDate').value = localInputValue(new Date());
    $('#entryScalp').value = '4';
    $('#entryShed').value = '1';
    $('#entryTemp').value = 'Tibia';
  }

  const modal = $('#modal');
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => $('#entryDate').focus({ preventScroll: true }), 80);
}

function closeModal() {
  $('#modal').hidden = true;
  document.body.style.overflow = '';
  editingId = null;
}

function submitEntry(ev) {
  ev.preventDefault();
  const at = $('#entryDate').value;
  if (!at) {
    toast('Indica la fecha y hora del registro.');
    $('#entryDate').focus();
    return;
  }

  const payload = {
    id: editingId || uid(),
    kind: entryKind,
    at,
    notes: $('#entryNotes').value.trim(),
    products: $('#entryProducts').value.trim()
  };

  if (entryKind === 'lavado') {
    payload.washType = $('#entryWashType').value;
    payload.waterTemp = $('#entryTemp').value;
    payload.scalp = Number($('#entryScalp').value);
    payload.shedding = Number($('#entryShed').value);
  } else {
    payload.treatType = $('#entryTreatType').value;
  }

  if (editingId) {
    const i = state.entries.findIndex(e => e.id === editingId);
    if (i >= 0) state.entries[i] = payload;
    toast('Registro actualizado.');
  } else {
    state.entries.push(payload);
    toast(entryKind === 'lavado' ? 'Lavado registrado.' : 'Tratamiento registrado.');
  }

  saveState();
  closeModal();
  render();
}

async function deleteEntry(id) {
  const entry = state.entries.find(e => e.id === id);
  if (!entry) return;
  const ok = await askConfirm({
    title: 'Eliminar registro',
    text: `Se borrará el registro del ${fmtDate(new Date(entry.at))} a las ${fmtTime(new Date(entry.at))}. Esta acción no se puede deshacer.`,
    confirmLabel: 'Eliminar'
  });
  if (!ok) return;
  state.entries = state.entries.filter(e => e.id !== id);
  saveState();
  closeModal();
  render();
  toast('Registro eliminado.');
}

/* ---------------- Confirmación ---------------- */
function askConfirm({ title, text, confirmLabel = 'Eliminar' }) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `
      <div class="modal-backdrop"></div>
      <div class="modal-card" role="alertdialog" aria-modal="true" style="width:min(440px,100%)">
        <div class="modal-head">
          <div><p class="eyebrow">Confirmar acción</p><h2>${esc(title)}</h2></div>
        </div>
        <div class="modal-body">
          <p class="panel-text">${esc(text)}</p>
          <div class="modal-foot">
            <div class="spacer"></div>
            <button class="btn btn-ghost" data-no type="button">Cancelar</button>
            <button class="btn btn-danger" data-yes type="button">${esc(confirmLabel)}</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    const done = v => { wrap.remove(); resolve(v); };
    wrap.querySelector('[data-yes]').addEventListener('click', () => done(true));
    wrap.querySelector('[data-no]').addEventListener('click', () => done(false));
    wrap.querySelector('.modal-backdrop').addEventListener('click', () => done(false));
    wrap.querySelector('[data-yes]').focus();
  });
}

/* ---------------- Datos ---------------- */
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `capil-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Copia de seguridad descargada.');
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const entries = Array.isArray(parsed) ? parsed : parsed.entries;
      if (!Array.isArray(entries)) throw new Error('Formato no reconocido');
      const valid = entries.filter(isValidEntry);
      if (!valid.length) throw new Error('El archivo no contiene registros válidos');
      const ok = await askConfirm({
        title: 'Importar copia',
        text: `Se reemplazarán tus datos actuales por ${valid.length} registro${valid.length === 1 ? '' : 's'} del archivo.`,
        confirmLabel: 'Importar'
      });
      if (!ok) return;
      state = {
        version: 1,
        profile: Object.assign({}, DEFAULT_STATE.profile, parsed.profile || state.profile),
        entries: valid
      };
      saveState();
      render();
      toast('Datos importados.');
    } catch (err) {
      toast('Archivo no válido: ' + err.message);
    }
  };
  reader.readAsText(file);
}

/* ---------------- Toast ---------------- */
let toastTimer = null;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2800);
}

/* ---------------- Eventos ---------------- */
function bindEvents() {
  $$('.nav-item, .tab[data-view]').forEach(btn => {
    btn.addEventListener('click', () => goTo(btn.dataset.view));
  });

  document.addEventListener('click', ev => {
    const viewTarget = ev.target.closest('[data-view-target]');
    if (viewTarget) { goTo(viewTarget.dataset.viewTarget); return; }

    const openBtn = ev.target.closest('[data-open-wash]');
    if (openBtn) { openModal(openBtn.dataset.openWash); return; }

    const editBtn = ev.target.closest('[data-edit]');
    if (editBtn) {
      const entry = state.entries.find(e => e.id === editBtn.dataset.edit);
      if (entry) openModal(entry.kind, entry.id);
      return;
    }

    if (ev.target.closest('[data-close-modal]')) { closeModal(); return; }

    const quick = ev.target.closest('#btnQuickWash');
    if (quick) openModal('lavado');
  });

  $$('.seg-btn').forEach(btn => btn.addEventListener('click', () => setEntryKind(btn.dataset.kind)));

  $$('.chip[data-filter]').forEach(chip => {
    chip.addEventListener('click', () => {
      historyFilter = chip.dataset.filter;
      $$('.chip[data-filter]').forEach(c => {
        const on = c === chip;
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-selected', String(on));
      });
      renderHistory(metrics());
    });
  });

  $('#entryForm').addEventListener('submit', submitEntry);
  $('#btnDeleteEntry').addEventListener('click', () => editingId && deleteEntry(editingId));

  $('#profileForm').addEventListener('submit', ev => {
    ev.preventDefault();
    state.profile = {
      name: $('#pName').value.trim(),
      intervalDays: clamp(Number($('#pInterval').value) || 3, 1, 60),
      treatment: $('#pTreatment').value.trim(),
      startDate: $('#pStart').value || '',
      weeks: clamp(Number($('#pWeeks').value) || 0, 0, 104),
      sessionsPerWeek: clamp(Number($('#pSessions').value) || 0, 0, 7)
    };
    saveState();
    renderSettings();
    toast('Plan guardado.');
    render();
  });

  $('#btnExport').addEventListener('click', exportData);
  $('#btnImport').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', ev => {
    const file = ev.target.files && ev.target.files[0];
    if (file) importData(file);
    ev.target.value = '';
  });
  $('#btnWipe').addEventListener('click', async () => {
    const ok = await askConfirm({
      title: 'Borrar todos los datos',
      text: 'Se eliminarán todos los lavados, tratamientos y tu plan. Exporta una copia antes si quieres conservarlos.',
      confirmLabel: 'Borrar todo'
    });
    if (!ok) return;
    state = clone(DEFAULT_STATE);
    saveState();
    render();
    toast('Datos borrados.');
  });

  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && !$('#modal').hidden) closeModal();
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 220);
  });

  window.addEventListener('hashchange', () => {
    const view = location.hash.replace('#', '');
    if (VIEW_TITLES[view] && view !== currentView) goTo(view);
  });
}

/* ---------------- PWA ---------------- */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('Capil: SW no registrado.', err));
}

let deferredPrompt = null;
function setupInstall() {
  window.addEventListener('beforeinstallprompt', ev => {
    ev.preventDefault();
    deferredPrompt = ev;
    const about = document.querySelector('#view-settings .about');
    if (!about || document.getElementById('btnInstall')) return;
    const btn = document.createElement('button');
    btn.id = 'btnInstall';
    btn.className = 'btn btn-primary';
    btn.type = 'button';
    btn.textContent = 'Instalar Capil';
    btn.style.marginTop = '16px';
    btn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      btn.remove();
    });
    about.appendChild(btn);
  });
}

/* ---------------- Inicio ---------------- */
function init() {
  bindEvents();
  const hash = location.hash.replace('#', '');
  if (VIEW_TITLES[hash]) {
    currentView = hash;
    $$('.view').forEach(v => v.classList.toggle('is-active', v.id === 'view-' + hash));
    $$('.nav-item, .tab').forEach(b => b.classList.toggle('is-active', b.dataset.view === hash));
    $('#viewTitle').textContent = VIEW_TITLES[hash];
  }
  render();
  renderSettings();
  registerSW();
  setupInstall();
}

document.addEventListener('DOMContentLoaded', init);
