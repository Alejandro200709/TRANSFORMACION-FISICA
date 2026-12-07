/* Recomp · app principal. Todo se guarda en este dispositivo (localStorage + IndexedDB para fotos). */
(function () {
  'use strict';
  const { FOODS, MEALS, DAYTYPES, EX, ROUTINES, STRETCH, SHOPPING, SCHEDULE, DEFAULTS } = window.DATA;
  const PLAN = window.PLAN;
  const KEY = 'recomp.v1';
  const WD = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const WDL = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const PROT_SWAP = ['pollo', 'carne', 'picada', 'muslo'];
  const CARB_SWAP = ['papa', 'batata', 'arroz', 'mandioca', 'fideos'];
  const ROUTINE_BY_WD = ['d1', 'd2', 'd3', 'd4', 'd5', null, null];
  const KEY_LIFTS = ['banca', 'sentadilla', 'militar', 'remo'];

  /* ---------- utilidades ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r0 = (v) => Math.round(v);
  const r1 = (v) => Math.round(v * 10) / 10;
  const fmt = (v, d = 0) => (v == null || isNaN(v) ? '—' : Number(v).toLocaleString('es-PY', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const wdi = (s) => (parse(s).getDay() + 6) % 7; // lunes = 0
  const monday = (s) => addDays(s, -wdi(s));
  const today = () => ymd(new Date());
  const nice = (s) => { const d = parse(s); return `${WD[wdi(s)]} ${d.getDate()} ${MON[d.getMonth()]}`; };
  const short = (s) => { const d = parse(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

  /* ---------- estado ---------- */
  let S = load();
  function fresh() {
    const D = JSON.parse(JSON.stringify(DEFAULTS));
    return { v: 1, profile: D.profile, targets: D.targets, water: D.water, days: {}, weights: D.seed.weights, measures: D.seed.measures, sessions: {}, shop: {} };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return fresh();
      const s = JSON.parse(raw);
      const f = fresh();
      return Object.assign(f, s, { profile: Object.assign(f.profile, s.profile), targets: Object.assign(f.targets, s.targets) });
    } catch (e) { console.warn(e); return fresh(); }
  }
  let saveT;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('No se pudo guardar: memoria llena'); } }, 120); }
  const day = (ds) => (S.days[ds] ||= { meals: {} });
  const ms = (ds, mk) => (day(ds).meals[mk] ||= {});

  /* ---------- plan y macros ---------- */
  function planIdx(ds) {
    const idx = ((diffDays(monday(S.profile.start), ds) % 14) + 14) % 14;
    return { w: Math.floor(idx / 7), d: idx % 7 };
  }
  function basePlanDay(ds) { const { w, d } = planIdx(ds); return PLAN[w][d]; }
  function dayType(ds) { return (S.days[ds] && S.days[ds].type) || basePlanDay(ds).type; }
  function planDay(ds) {
    const { w } = planIdx(ds);
    const base = basePlanDay(ds);
    const t = dayType(ds);
    if (t === base.type) return base;
    return PLAN[w].find((x) => x.type === t) || base;
  }
  function mealName(mk, t) {
    if (mk === 'mer') return t === 'A' ? 'Preentreno' : 'Merienda';
    if (mk === 'cen') return t === 'C' ? 'Cena' : 'Cena postentreno';
    return MEALS[mk].n;
  }
  function macros(items) {
    const t = { k: 0, p: 0, c: 0, f: 0 };
    for (const [key, q] of items) {
      const F = FOODS[key]; if (!F) continue;
      const fac = F.u === 'u' ? q : q / 100;
      t.k += F.k * fac; t.p += F.p * fac; t.c += F.c * fac; t.f += F.f * fac;
    }
    return t;
  }
  const addM = (a, b) => ({ k: a.k + b.k, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f });
  const zero = () => ({ k: 0, p: 0, c: 0, f: 0 });
  const rnd5 = (v) => Math.max(5, Math.round(v / 5) * 5);
  function applyMods(items, m) {
    let out = items.map(([k, q]) => [k, q]);
    if (m.swapP) {
      out = out.map(([k, q]) => {
        if (PROT_SWAP.includes(k) && k !== m.swapP) {
          let nq = rnd5(q * FOODS[k].p / FOODS[m.swapP].p);
          return [m.swapP, nq, k];
        }
        return [k, q];
      });
      const toPicada = out.some((x) => x[0] === 'picada' && x[2] && x[2] !== 'picada');
      if (toPicada) out = out.map(([k, q, o]) => (k === 'aceite' ? [k, Math.max(0, q - 5), o] : [k, q, o]));
    }
    if (m.swapC) {
      out = out.map(([k, q, o]) => {
        if (CARB_SWAP.includes(k) && k !== m.swapC) return [m.swapC, rnd5(q * FOODS[k].c / FOODS[m.swapC].c), o || k];
        return [k, q, o];
      });
    }
    if (m.sp && m.sp !== 1) out = out.map(([k, q, o]) => (PROT_SWAP.includes(k) ? [k, rnd5(q * m.sp), o] : [k, q, o]));
    if (m.sc && m.sc !== 1) out = out.map(([k, q, o]) => (CARB_SWAP.includes(k) ? [k, rnd5(q * m.sc), o] : [k, q, o]));
    return out.map(([k, q]) => [k, q]);
  }
  function baseItems(ds, mk) { return planDay(ds).meals.find((m) => m.k === mk).items; }
  function effItems(ds, mk) {
    const m = (S.days[ds] && S.days[ds].meals[mk]) || {};
    if (m.custom) return m.custom;
    return applyMods(baseItems(ds, mk), m);
  }
  function target(ds) { return S.targets[dayType(ds)]; }
  function consumed(ds) {
    let t = zero();
    const D = S.days[ds];
    if (!D) return t;
    for (const mk of Object.keys(MEALS)) if (D.meals[mk] && D.meals[mk].done) t = addM(t, macros(effItems(ds, mk)));
    if (D.extra) t = addM(t, macros(D.extra));
    return t;
  }
  function planned(ds) { let t = zero(); for (const mk of Object.keys(MEALS)) t = addM(t, macros(effItems(ds, mk))); return t; }
  function compliance(ds) {
    const D = S.days[ds]; if (!D) return 0;
    return Object.keys(MEALS).filter((mk) => D.meals[mk] && D.meals[mk].done).length / 4;
  }
  function itemLabel(k, q) {
    const F = FOODS[k];
    const unit = F.u === 'u' ? (k === 'pan' || k === 'pan_b' ? (q === 1 ? ' rebanada' : ' rebanadas') : (k === 'huevo' ? (q === 1 ? ' huevo' : ' huevos') : (k === 'clara' ? ' claras' : ''))) : (F.u === 'ml' ? ' ml' : ' g');
    const name = F.u === 'u' && (k === 'huevo' || k === 'clara') ? '' : ' ' + F.n.replace(' (rebanada)', '');
    if (k === 'banana' || k === 'fruta') return `${q} ${F.n.toLowerCase()}`;
    return `${fmt(q, q % 1 ? 1 : 0)}${unit}${name}`;
  }

  /* ---------- tema ---------- */
  function applyTheme() {
    const t = S.theme || 'light';
    document.documentElement.dataset.theme = t;
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'light' ? '#F3F5F1' : '#0A0E13';
  }

  /* ---------- UI general ---------- */
  let TAB = 'hoy';
  let VIEWDATE = today();
  let COMSUB = 'plan', PLANW = 0, PLAND = 0;
  let PROGSUB = 'resumen';
  let ENT_R = null;
  const view = $('#view');

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2200); }
  function header(eyebrow, title, action) {
    $('#hdr-eyebrow').textContent = eyebrow; $('#hdr-title').textContent = title;
    const b = $('#hdr-action'); b.innerHTML = action ? action.icon : ''; b.dataset.act = action ? action.act : ''; b.setAttribute('aria-label', action ? action.label : '');
  }
  function go(tab) {
    TAB = tab;
    document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    render(); window.scrollTo({ top: 0 });
  }
  function render() {
    ({ hoy: renderHoy, comidas: renderComidas, entreno: renderEntreno, progreso: renderProgreso, mas: renderMas })[TAB]();
    view.classList.remove('fade'); void view.offsetWidth; view.classList.add('fade');
  }
  function openSheet(html) { $('#sheet-body').innerHTML = html; $('#sheet').classList.add('on'); $('#sheet-backdrop').classList.add('on'); }
  function closeSheet() { $('#sheet').classList.remove('on'); $('#sheet-backdrop').classList.remove('on'); SHEET = null; }
  let SHEET = null;

  const macChips = (m) => `<div class="macs"><span class="mc">${fmt(m.k)} kcal</span><span class="mc p">P ${fmt(m.p)}</span><span class="mc c">C ${fmt(m.c)}</span><span class="mc f">G ${fmt(m.f)}</span></div>`;
  function bar(lbl, v, t, color) {
    const pct = t ? clamp(v / t * 100, 0, 100) : 0;
    return `<div class="bar"><div class="lbl"><span>${lbl}</span><span class="num"><b>${fmt(v)}</b><span class="dim"> / ${fmt(t)} g</span></span></div><div class="track"><div class="fill" style="width:${pct}%;background:${color}"></div></div></div>`;
  }
  function ring(v, t) {
    const R = 56, C = 2 * Math.PI * R, pct = t ? clamp(v / t, 0, 1) : 0;
    return `<div class="ring"><svg width="132" height="132" viewBox="0 0 132 132"><circle cx="66" cy="66" r="${R}" stroke="var(--line)" stroke-width="11" fill="none"/><circle cx="66" cy="66" r="${R}" stroke="url(#g1)" stroke-width="11" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" style="transition:stroke-dashoffset .6s"/><defs><linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="#7CF5B0"/><stop offset="1" stop-color="#7AB8FF"/></linearGradient></defs></svg><div class="mid"><b class="num">${fmt(v)}</b><span>de ${fmt(t)} kcal</span></div></div>`;
  }

  /* ---------- HOY ---------- */
  function renderHoy() {
    const ds = VIEWDATE, t = dayType(ds), T = target(ds), cons = consumed(ds), pd = planDay(ds), pi = planIdx(ds);
    const isToday = ds === today();
    header(isToday ? `${WDL[wdi(ds)]} · semana ${pi.w + 1} del plan` : `Semana ${pi.w + 1} del plan`, isToday ? 'Hoy' : nice(ds), { icon: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>', act: 'pick-date', label: 'Elegir fecha' });
    const D = S.days[ds] || { meals: {} };
    const anyDone = Object.keys(MEALS).some((mk) => D.meals[mk] && D.meals[mk].done) || (D.extra && D.extra.length);
    const left = { k: T.k - cons.k, p: T.p - cons.p, c: T.c - cons.c };
    const rid = (S.sessions[ds] && S.sessions[ds].r) || ROUTINE_BY_WD[wdi(ds)];
    const R = ROUTINES.find((x) => x.id === rid);
    const sess = S.sessions[ds];
    const w = S.weights.find((x) => x.d === ds);
    const water = D.water || 0;
    let html = `
    <div class="row" style="margin-bottom:12px">
      <button class="icon-btn" data-act="day-prev" aria-label="Día anterior">‹</button>
      <div class="chips sp" style="justify-content:center">
        ${['A', 'B', 'C'].map((k) => `<button class="chip ${k === t ? 'on' : ''}" data-act="set-type" data-v="${k}">${DAYTYPES[k].short}</button>`).join('')}
      </div>
      <button class="icon-btn" data-act="day-next" aria-label="Día siguiente">›</button>
    </div>
    <div class="card">
      <div class="hero">${ring(cons.k, T.k)}
        <div class="bars">${bar('Proteína', cons.p, T.p, 'var(--p)')}${bar('Carbohidratos', cons.c, T.c, 'var(--c)')}${bar('Grasas', cons.f, T.f, 'var(--f)')}</div>
      </div>
      <hr>
      <div class="row between small"><span class="muted">${anyDone ? `Te faltan <b class="num">${fmt(Math.max(0, left.p))} g</b> de proteína y <b class="num">${fmt(Math.max(0, left.c))} g</b> de carbohidratos` : `${DAYTYPES[t].n}: ${fmt(T.k)} kcal · ${T.p} g de proteína`}</span></div>
      ${anyDone ? `<button class="btn block sm" style="margin-top:10px" data-act="adjust">⚖️ Ajustar el resto del día</button>` : ''}
    </div>
    <div class="sec-title">Comidas</div>
    ${Object.keys(MEALS).map((mk) => mealCard(ds, mk, t)).join('')}
    ${(D.extra && D.extra.length) ? `<div class="meal"><div class="ic">➕</div><div class="txt"><b>Extras</b><small>${D.extra.map(([k, q]) => itemLabel(k, q)).join(', ')}</small><div class="mac">${fmt(macros(D.extra).k)} kcal · P ${fmt(macros(D.extra).p)}</div></div><button class="btn sm" data-act="extra">Editar</button></div>` : ''}
    <button class="btn block" data-act="extra">＋ Registrar algo fuera del plan</button>

    <div class="sec-title">Entreno</div>
    <div class="card tight">
      ${R ? `<div class="row"><div class="sp"><b>${esc(R.n)}</b><div class="dim small">${esc(R.sub)}${sess && sess.done ? ' · <span style="color:var(--acc)">completado ✓</span>' : ''}</div></div><button class="btn pri sm" data-act="go-train">${sess && sess.done ? 'Ver' : 'Empezar'}</button></div>`
        : `<div class="row"><div class="sp"><b>Descanso</b><div class="dim small">Caminá, estirá y dormí bien. Si querés entrenar igual, elegí una rutina.</div></div><button class="btn sm" data-act="go-train">Rutinas</button></div>`}
    </div>

    <div class="grid2">
      <div class="card tight">
        <div class="row between"><b class="small">Peso en ayunas</b><span class="dim xs">${w ? 'guardado' : ''}</span></div>
        <div class="row" style="margin-top:8px"><input type="number" step="0.1" inputmode="decimal" id="q-weight" placeholder="kg" value="${w ? w.kg : ''}"><button class="btn sm pri" data-act="save-weight">OK</button></div>
      </div>
      <div class="card tight">
        <div class="row between"><b class="small">Agua</b><span class="dim xs num">${fmt(water / 1000, 1)} / ${fmt(S.water / 1000, 1)} L</span></div>
        <div class="glasses" style="margin-top:8px">${Array.from({ length: Math.ceil(S.water / 250) }, (_, i) => `<button class="glass ${water >= (i + 1) * 250 ? 'on' : ''}" data-act="water" data-v="${i}" aria-label="Vaso ${i + 1}"></button>`).join('')}</div>
      </div>
    </div>
    <div class="card tight small muted">🕒 Tu horario: preentreno 17:30–18:00 · entreno 19:00–20:30 · cena 21:00–22:00. Si llegás más tarde, comé igual la cena completa: es tu comida postentreno.</div>`;
    view.innerHTML = html;
  }
  function mealCard(ds, mk, t) {
    const m = (S.days[ds] && S.days[ds].meals[mk]) || {};
    const items = effItems(ds, mk), mac = macros(items);
    const dish = planDay(ds).meals.find((x) => x.k === mk).dish;
    const modified = m.custom ? 'Otra comida' : (m.swapP || m.swapC ? 'Cambiada' : (m.sp && m.sp !== 1) || (m.sc && m.sc !== 1) ? 'Ajustada' : '');
    const icon = mk === 'mer' && t === 'A' ? '⚡' : mk === 'mer' ? '🥣' : MEALS[mk].icon;
    return `<div class="meal ${m.done ? 'done' : ''}">
      <div class="ic">${icon}</div>
      <button class="txt" style="text-align:left" data-act="meal" data-mk="${mk}">
        <b>${mealName(mk, t)}${modified ? `<span class="tag">${modified}</span>` : ''}</b>
        <small>${m.custom ? esc(items.map(([k, q]) => itemLabel(k, q)).join(', ')) : esc(dish || items.map(([k, q]) => itemLabel(k, q)).join(', '))}</small>
        <div class="mac num">${fmt(mac.k)} kcal · P ${fmt(mac.p)} · C ${fmt(mac.c)} · G ${fmt(mac.f)}</div>
      </button>
      <button class="check ${m.done ? 'on' : ''}" data-act="toggle-meal" data-mk="${mk}" aria-label="Marcar como comida">✓</button>
    </div>`;
  }

  /* ---------- hoja de comida ---------- */
  function mealSheet(ds, mk, editCustom) {
    SHEET = { kind: 'meal', ds, mk };
    const t = dayType(ds), m = ms(ds, mk), pd = planDay(ds);
    const base = baseItems(ds, mk);
    const hasP = base.some(([k]) => PROT_SWAP.includes(k)), hasC = base.some(([k]) => CARB_SWAP.includes(k));
    if (editCustom || m.custom) {
      SHEET.draft = (m.custom || effItems(ds, mk)).map((x) => [...x]);
      return customSheet(`${mealName(mk, t)} · lo que comiste`, 'save-custom');
    }
    const items = effItems(ds, mk);
    const curP = (items.find(([k]) => PROT_SWAP.includes(k)) || [])[0];
    const curC = (items.find(([k]) => CARB_SWAP.includes(k)) || [])[0];
    openSheet(`
      <div class="eyebrow">${nice(ds)} · ${DAYTYPES[t].short}</div>
      <h2>${mealName(mk, t)}</h2>
      <div class="muted small" style="margin-bottom:12px">${esc(pd.meals.find((x) => x.k === mk).dish || 'Comida del plan')}</div>
      <div class="list">${items.map(([k, q]) => { const mm = macros([[k, q]]); return `<div class="li"><div class="grow">${esc(itemLabel(k, q))}</div><div class="r xs dim num">${fmt(mm.k)} kcal · P ${fmt(mm.p)}</div></div>`; }).join('')}</div>
      <div style="margin:12px 0">${macChips(macros(items))}</div>
      ${hasP ? `<h3 class="sec-title" style="margin-top:6px">Cambiar proteína</h3><div class="chips">${PROT_SWAP.map((k) => `<button class="chip ${k === curP ? 'on' : ''}" data-act="swapP" data-v="${k}">${{ pollo: 'Pollo', carne: 'Carne magra', picada: 'Carne picada', muslo: 'Muslo de pollo' }[k]}</button>`).join('')}</div>` : ''}
      ${hasC ? `<h3 class="sec-title">Cambiar carbohidrato</h3><div class="chips">${CARB_SWAP.map((k) => `<button class="chip ${k === curC ? 'on' : ''}" data-act="swapC" data-v="${k}">${{ papa: 'Papa', batata: 'Batata', arroz: 'Arroz', mandioca: 'Mandioca', fideos: 'Fideos' }[k]}</button>`).join('')}</div>` : ''}
      ${(hasP || hasC) ? `<p class="xs dim" style="margin-top:8px">Las cantidades se recalculan para mantener la misma proteína y los mismos carbohidratos.</p>` : ''}
      <div class="grid2" style="margin-top:14px">
        <button class="btn ${m.done ? '' : 'pri'}" data-act="sheet-done">${m.done ? 'Desmarcar' : '✓ Lo comí así'}</button>
        <button class="btn" data-act="custom-start">Comí otra cosa</button>
      </div>
      ${(m.swapP || m.swapC || m.sp || m.sc) ? `<button class="btn block sm" style="margin-top:8px" data-act="meal-reset">Volver al plan original</button>` : ''}
    `);
  }
  function customSheet(title, saveAct) {
    const d = SHEET.draft;
    const opts = (sel) => Object.entries(FOODS).map(([k, F]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(F.n)}</option>`).join('');
    openSheet(`
      <h2>${esc(title)}</h2>
      <p class="small muted" style="margin:2px 0 12px">Elegí cada alimento y su cantidad (gramos, ml o unidades). No hace falta que sea exacto.</p>
      <div id="draft">${d.map(([k, q], i) => `<div class="food-row"><select data-draft="k" data-i="${i}">${opts(k)}</select><input type="number" inputmode="decimal" data-draft="q" data-i="${i}" value="${q}" placeholder="${FOODS[k].u === 'u' ? 'unid.' : FOODS[k].u}"><button class="x" data-act="draft-del" data-i="${i}">×</button></div>`).join('')}</div>
      <button class="btn sm" data-act="draft-add">＋ Agregar alimento</button>
      <div style="margin:14px 0" id="draft-mac">${macChips(macros(d))}</div>
      <div class="grid2"><button class="btn" data-act="sheet-close">Cancelar</button><button class="btn pri" data-act="${saveAct}">Guardar</button></div>
      ${saveAct === 'save-custom' && ms(SHEET.ds, SHEET.mk).custom ? `<button class="btn block sm" style="margin-top:8px" data-act="meal-reset">Volver al plan</button>` : ''}
    `);
  }
  function adjustRest(ds) {
    const T = target(ds), cons = consumed(ds);
    const rem = Object.keys(MEALS).filter((mk) => { const m = ms(ds, mk); return !m.done && !m.custom; });
    if (!rem.length) { toast('No quedan comidas por ajustar'); return; }
    rem.forEach((mk) => { const m = ms(ds, mk); m.sp = 1; m.sc = 1; });
    let rp = 0, rc = 0, remM = zero();
    rem.forEach((mk) => {
      const it = effItems(ds, mk); remM = addM(remM, macros(it));
      rp += macros(it.filter(([k]) => PROT_SWAP.includes(k))).p;
      rc += macros(it.filter(([k]) => CARB_SWAP.includes(k))).c;
    });
    const gapP = T.p - (cons.p + remM.p), gapC = T.c - (cons.c + remM.c);
    const sp = rp && Math.abs(gapP) >= 10 ? clamp((rp + gapP) / rp, 0.6, 1.6) : 1, sc = rc && Math.abs(gapC) >= 15 ? clamp((rc + gapC) / rc, 0.5, 1.6) : 1;
    rem.forEach((mk) => { const m = ms(ds, mk); m.sp = r1(sp); m.sc = r1(sc); });
    save(); render();
    const pctP = r0((sp - 1) * 100), pctC = r0((sc - 1) * 100);
    const s = (v) => (v > 0 ? `+${v}%` : `${v}%`);
    toast(Math.abs(pctP) < 5 && Math.abs(pctC) < 5 ? 'Vas bien: el resto del día queda igual' : `Ajusté lo que falta: proteína ${s(pctP)}, carbohidratos ${s(pctC)}`);
  }

  /* ---------- COMIDAS ---------- */
  function renderComidas() {
    header('Plan de 14 días', 'Comidas');
    const subs = [['plan', 'Plan'], ['inter', 'Intercambios'], ['compras', 'Compras'], ['horario', 'Horario']];
    let html = `<div class="chips" style="margin-bottom:12px">${subs.map(([k, n]) => `<button class="chip ${COMSUB === k ? 'on' : ''}" data-act="comsub" data-v="${k}">${n}</button>`).join('')}</div>`;
    if (COMSUB === 'plan') html += planBrowser();
    if (COMSUB === 'inter') html += exchanges();
    if (COMSUB === 'compras') html += shopping();
    if (COMSUB === 'horario') html += schedule();
    view.innerHTML = html;
  }
  function planBrowser() {
    const pd = PLAN[PLANW][PLAND];
    const tot = pd.meals.reduce((a, m) => addM(a, macros(m.items)), zero());
    const ti = planIdx(today());
    return `
      <div class="row" style="margin-bottom:8px">${[0, 1].map((w) => `<button class="chip ${PLANW === w ? 'on' : ''}" data-act="planw" data-v="${w}">Semana ${w + 1}</button>`).join('')}</div>
      <div class="chips" style="margin-bottom:12px">${WD.map((d, i) => `<button class="chip ${PLAND === i ? 'on' : ''}" data-act="pland" data-v="${i}">${d}${ti.w === PLANW && ti.d === i ? ' •' : ''}</button>`).join('')}</div>
      <div class="card">
        <h2>${WDL[PLAND]} <span class="pill" style="background:${DAYTYPES[pd.type].color}22;color:${DAYTYPES[pd.type].color}">${DAYTYPES[pd.type].n}</span></h2>
        ${macChips(tot)}
      </div>
      ${pd.meals.map((m) => {
        const mac = macros(m.items);
        const alts = altText(m.items);
        return `<div class="card">
          <h2><span>${MEALS[m.k].icon} ${mealName(m.k, pd.type)}</span><span class="dim xs num">${fmt(mac.k)} kcal</span></h2>
          ${m.dish ? `<div class="b" style="margin:-4px 0 8px">${esc(m.dish)}</div>` : ''}
          <div class="list">${m.items.map(([k, q]) => `<div class="li small"><span class="grow">${esc(itemLabel(k, q))}</span></div>`).join('')}</div>
          <div style="margin-top:10px">${macChips(mac)}</div>
          ${alts ? `<p class="xs muted" style="margin:10px 0 0"><b>Alternativas:</b> ${alts}</p>` : `<p class="xs dim" style="margin:10px 0 0">Se puede cambiar por cualquier otro desayuno o merienda del plan.</p>`}
        </div>`;
      }).join('')}`;
  }
  function altText(items) {
    const p = items.find(([k]) => PROT_SWAP.includes(k)), c = items.find(([k]) => CARB_SWAP.includes(k));
    if (!p && !c) return '';
    const out = [];
    const nm = { pollo: 'pollo', carne: 'carne magra', picada: 'carne picada', muslo: 'muslo', papa: 'papa', batata: 'batata', arroz: 'arroz', mandioca: 'mandioca', fideos: 'fideos' };
    if (p) out.push(`${nm[p[0]]} → ` + ['pollo', 'carne', 'picada'].filter((k) => k !== p[0]).map((k) => `${rnd5(p[1] * FOODS[p[0]].p / FOODS[k].p)} g ${nm[k]}`).join(' o '));
    if (c) out.push(`${nm[c[0]]} → ` + ['papa', 'batata', 'arroz', 'mandioca'].filter((k) => k !== c[0]).map((k) => `${rnd5(c[1] * FOODS[c[0]].c / FOODS[k].c)} g ${nm[k]}`).join(' / '));
    return esc(out.join(' · '));
  }
  let EXC = { k: 'papa', q: 300 };
  function exchanges() {
    const F = FOODS[EXC.k];
    const grp = F.g === 'prot' || F.g === 'lac' && EXC.k === 'griego' ? 'prot' : 'carb';
    const pool = grp === 'prot' ? ['pollo', 'carne', 'picada', 'muslo', 'pollo_c', 'carne_c'] : ['papa', 'batata', 'arroz', 'mandioca', 'fideos', 'avena', 'pan'];
    const base = macros([[EXC.k, EXC.q]]);
    const eq = pool.filter((k) => k !== EXC.k).map((k) => {
      const per = grp === 'prot' ? FOODS[k].p : FOODS[k].c;
      const q = (grp === 'prot' ? base.p : base.c) / per * (FOODS[k].u === 'u' ? 1 : 100);
      const qq = FOODS[k].u === 'u' ? Math.round(q * 2) / 2 : rnd5(q);
      return [k, qq, macros([[k, qq]])];
    });
    const sel = ['pollo', 'carne', 'picada', 'muslo', 'papa', 'batata', 'arroz', 'mandioca', 'fideos', 'pan'];
    return `
      <div class="card">
        <h2>Calculadora de intercambios</h2>
        <p class="small muted" style="margin-top:-4px">Ejemplo: "hoy no tengo pollo, tengo carne". Elegí lo que dice el plan y te muestro cuánto comer del reemplazo.</p>
        <div class="grid2">
          <div class="field"><label>Alimento del plan</label><select data-bind="exc-k">${sel.map((k) => `<option value="${k}" ${k === EXC.k ? 'selected' : ''}>${esc(FOODS[k].n)}</option>`).join('')}</select></div>
          <div class="field"><label>Cantidad (${FOODS[EXC.k].u === 'u' ? 'unidades' : 'g'})</label><input type="number" inputmode="decimal" data-bind="exc-q" value="${EXC.q}"></div>
        </div>
        <div style="margin:10px 0">${macChips(base)}</div>
        <div class="list">${eq.map(([k, q, m]) => `<div class="li"><div class="grow"><b class="small">${esc(itemLabel(k, q))}</b></div><div class="r xs dim num">${fmt(m.k)} kcal · P ${fmt(m.p)} · C ${fmt(m.c)}</div></div>`).join('')}</div>
        ${grp === 'prot' ? `<p class="xs dim">Con carne picada, usá 5 g menos de aceite en esa comida.</p>` : ''}
      </div>
      <div class="card"><h2>Proteínas · ≈ 46 g de proteína</h2>
        <table class="t"><tr><th>Alimento</th><th class="n">Cantidad</th><th class="n">kcal</th></tr>
        <tr><td>Pechuga de pollo</td><td class="n">200 g crudo</td><td class="n">220</td></tr>
        <tr><td>Carne magra</td><td class="n">210 g crudo</td><td class="n">275</td></tr>
        <tr><td>Carne picada especial</td><td class="n">220 g crudo</td><td class="n">330</td></tr>
        <tr><td>Huevos + claras</td><td class="n">4 + 6</td><td class="n">380</td></tr></table>
        <p class="xs dim">Regla rápida: pollo × 1,05 = carne magra · pollo × 1,1 = carne picada.</p></div>
      <div class="card"><h2>Carbohidratos · porciones del plato</h2>
        <table class="t"><tr><th>Papa</th><th class="n">Batata</th><th class="n">Arroz</th><th class="n">Mandioca</th><th class="n">Pan</th></tr>
        ${[200, 300, 350, 400].map((p) => `<tr><td class="num">${p} g</td><td class="n">${rnd5(p * 20 / 21)} g</td><td class="n">${rnd5(p * 20 / 28)} g</td><td class="n">${rnd5(p * 20 / 30)} g</td><td class="n">${Math.round(p * 20 / 13)} reb.</td></tr>`).join('')}</table></div>
      <div class="card"><h2>Grasas, lácteos y frutas</h2>
        <div class="list small">
          <div class="li">1 cda de aceite (10 g) ≈ 40 g de queso ≈ 2 huevos</div>
          <div class="li">200 ml de leche semidescremada ≈ 200 g de yogur descremado</div>
          <div class="li">1 banana ≈ 1 manzana ≈ 1 naranja ≈ 2 duraznos ≈ 150 g de mango ≈ 300 g de sandía</div>
        </div></div>`;
  }
  function shopping() {
    const w = planIdx(today()).w;
    return `<div class="card small muted">Compra para una semana. Estás en la <b>semana ${w + 1}</b> del plan. Tocá cada producto a medida que lo comprás.</div>
      ${SHOPPING.map(([cat, items]) => `<div class="card"><h2>${cat}</h2><div class="list">${items.map(([n, q]) => { const id = cat + '|' + n; const on = S.shop[id]; return `<button class="li" style="text-align:left;width:100%" data-act="shop" data-v="${esc(id)}"><span class="check ${on ? 'on' : ''}" style="width:26px;height:26px;font-size:13px">✓</span><span class="grow ${on ? 'dim' : ''}" style="${on ? 'text-decoration:line-through' : ''}">${esc(n)}</span><span class="r small muted">${esc(q)}</span></button>`; }).join('')}</div></div>`).join('')}
      <button class="btn block" data-act="shop-reset">Empezar lista nueva</button>`;
  }
  function schedule() {
    return `<div class="card"><h2>Horario de referencia</h2><div class="list">${SCHEDULE.map(([a, b]) => `<div class="li"><span class="grow">${a}</span><span class="r b num">${b}</span></div>`).join('')}</div>
      <p class="small muted" style="margin-bottom:0">Si salís tarde del gym y llegás a casa a las 21:30–22:00, la cena completa sigue siendo la comida principal postentreno. No te la saltes: ahí está buena parte de la proteína y los carbohidratos del día.</p></div>
      <div class="card"><h2>Si no vas a poder cenar antes de las 22:30</h2><div class="list small">
      <div class="li">Sumá 1 yogur o 1 vaso de leche al terminar de entrenar, y restá esa cantidad de la cena.</div>
      <div class="li">Prepará la cena el día anterior, así solo la calentás.</div>
      <div class="li">Preferí papa o arroz a la cena antes que pan: llenan más y son igual de fáciles de digerir.</div></div></div>`;
  }

  /* ---------- ENTRENO ---------- */
  function sessionFor(ds, rid) {
    const s = (S.sessions[ds] ||= { r: rid, sets: {}, cardio: {}, stretch: {}, done: false });
    if (s.r !== rid) s.r = rid;
    return s;
  }
  function lastSets(ds, exKey) {
    const dates = Object.keys(S.sessions).filter((d) => d < ds).sort().reverse();
    for (const d of dates) {
      const s = S.sessions[d];
      const k = Object.keys(s.sets || {}).find((x) => x.split('|')[0] === exKey);
      if (k) { const arr = s.sets[k].filter((x) => x.done && (x.kg !== '' || x.reps !== '')); if (arr.length) return { d, arr }; }
    }
    return null;
  }
  function renderEntreno() {
    const ds = today();
    const def = (S.sessions[ds] && S.sessions[ds].r) || ROUTINE_BY_WD[wdi(ds)] || 'd1';
    if (!ENT_R) ENT_R = def;
    const R = ROUTINES.find((x) => x.id === ENT_R);
    header(nice(ds), 'Entreno', { icon: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v4l3 2"/></svg>', act: 'train-history', label: 'Historial' });
    const s = S.sessions[ds] && S.sessions[ds].r === ENT_R ? S.sessions[ds] : { sets: {}, cardio: {}, stretch: {} };
    let html = `<div class="chips" style="margin-bottom:12px">${ROUTINES.map((r) => `<button class="chip ${r.id === ENT_R ? 'on' : ''}" data-act="routine" data-v="${r.id}">${r.wd} · ${r.n.split('·')[1].trim().split(',')[0].split(' ')[0]}</button>`).join('')}</div>
      <div class="card"><div class="eyebrow">${R.wd === WD[wdi(ds)] ? 'Rutina de hoy' : 'Rutina elegida'}</div><h2 style="margin:4px 0 2px;font-size:20px">${esc(R.n)}</h2><div class="muted small">${esc(R.sub)}${s.done ? ' · <span style="color:var(--acc)">completado ✓</span>' : ''}</div></div>`;
    html += cardioBlock('warm', R.warm, s, '🔥');
    if (R.hiit) html += hiitBlock(R.hiit, s);
    if (R.items.length) html += `<div class="sec-title">Fuerza</div>` + R.items.map((it, i) => exBlock(ds, it, i, s)).join('');
    if (R.fin) html += cardioBlock('fin', R.fin, s, '🏁');
    html += `<div class="sec-title">Estiramiento · 5–7 min</div><div class="card tight"><div class="list">${STRETCH.map((x, i) => `<button class="li" style="text-align:left;width:100%" data-act="stretch" data-v="${i}"><span class="check ${s.stretch && s.stretch[i] ? 'on' : ''}" style="width:26px;height:26px;font-size:13px">✓</span><span class="grow small">${esc(x)}</span></button>`).join('')}</div></div>`;
    html += `<div class="field" style="margin:8px 0 12px"><label>Notas del entreno</label><textarea rows="2" data-bind="notes" placeholder="Cómo te sentiste, molestias, energía…">${esc(s.notes || '')}</textarea></div>
      <button class="btn pri block" data-act="finish-train">${s.done ? 'Entreno completado ✓' : 'Terminar entreno'}</button>`;
    view.innerHTML = html;
  }
  function cardioBlock(key, B, s, icon) {
    const c = (s.cardio && s.cardio[key]) || {};
    return `<div class="sec-title">${icon} ${esc(B.n)}</div><div class="card tight">
      <div class="steps">${B.steps.map(([a, b, cc]) => `<div class="step"><span>${esc(a)}</span><span>${esc(b)}</span><span>${esc(cc)}</span></div>`).join('')}</div>
      <div class="cardio-in">
        ${[['min', 'Minutos'], ['km', 'Km'], ['spd', 'Vel. máx'], ['inc', 'Incl. %']].map(([k, l]) => `<div><label>${l}</label><input type="number" inputmode="decimal" step="0.1" data-cardio="${key}" data-k="${k}" value="${c[k] ?? ''}"></div>`).join('')}
      </div>
      <button class="btn sm block" style="margin-top:8px;${c.done ? 'color:var(--acc)' : ''}" data-act="cardio-done" data-v="${key}">${c.done ? '✓ Bloque completado' : 'Marcar bloque como hecho'}</button>
    </div>`;
  }
  function hiitBlock(H, s) {
    const done = (s.cardio && s.cardio.hiit && s.cardio.hiit.rounds) || 0;
    return `<div class="sec-title">⚡ ${esc(H.n)}</div><div class="card tight">
      <div class="steps">${H.steps.map(([a, b, cc]) => `<div class="step"><span>${esc(a)}</span><span>${esc(b)}</span><span>${esc(cc)}</span></div>`).join('')}</div>
      <div class="row" style="margin-top:10px;flex-wrap:wrap;gap:6px">${Array.from({ length: H.rounds }, (_, i) => `<button class="chip ${i < done ? 'on' : ''}" data-act="hiit" data-v="${i + 1}">${i + 1}</button>`).join('')}</div>
      <div class="xs dim" style="margin-top:6px">Tocá cada ronda cuando la termines.</div></div>`;
  }
  function exBlock(ds, it, i, s) {
    const E = EX[it.ex], key = `${it.ex}|${i}`;
    const sets = (s.sets && s.sets[key]) || [];
    const last = lastSets(ds, it.ex);
    const rows = Array.from({ length: it.s }, (_, j) => {
      const v = sets[j] || {};
      const phKg = last && last.arr[j] ? last.arr[j].kg : (it.load ?? '');
      const phR = last && last.arr[j] ? last.arr[j].reps : String(it.r).replace(/[^0-9–-].*$/, '').split(/[–-]/).pop();
      return `<div class="set"><span class="sn">${j + 1}</span>
        ${E.t === 'wr' ? `<input type="number" inputmode="decimal" step="0.5" placeholder="${phKg === '' || phKg == null ? 'kg' : phKg + ' kg'}" data-set="${key}" data-j="${j}" data-k="kg" value="${v.kg ?? ''}">` : `<input type="text" disabled value="Peso corporal" style="font-size:12px">`}
        <input type="number" inputmode="numeric" placeholder="${phR || 'reps'} reps" data-set="${key}" data-j="${j}" data-k="reps" value="${v.reps ?? ''}">
        <button class="check ${v.done ? 'on' : ''}" data-act="set-done" data-key="${key}" data-j="${j}" data-rest="${it.rest}" data-ss="${it.ss || ''}">✓</button></div>`;
    }).join('');
    const lastTxt = last ? `Última vez (${short(last.d)}): ${last.arr.map((x) => (E.t === 'wr' && x.kg !== '' ? `${x.kg}×${x.reps}` : `${x.reps}`)).join(' · ')}` : (it.load ? `Carga de referencia: ${it.load} kg` : 'Primera vez: anotá la carga que uses');
    return `<div class="ex"><div class="ex-h"><span class="no">${i + 1}</span><div class="sp"><b>${esc(E.n)}${it.ss ? `<span class="ss">Superserie ${it.ss}</span>` : ''}</b><small>${esc(E.m)} · ${it.s} × ${esc(it.r)} · descanso ${it.rest ? it.rest + ' s' : 'sin pausa → siguiente'}</small></div></div>
      ${E.note ? `<div class="xs dim" style="margin-top:4px">${esc(E.note)}</div>` : ''}
      ${rows}<div class="last">${esc(lastTxt)}</div></div>`;
  }
  function trainHistory() {
    const dates = Object.keys(S.sessions).filter((d) => S.sessions[d].done || Object.keys(S.sessions[d].sets || {}).length).sort().reverse();
    const prs = KEY_LIFTS.map((k) => {
      let best = null;
      for (const d of Object.keys(S.sessions)) for (const [kk, arr] of Object.entries(S.sessions[d].sets || {})) if (kk.split('|')[0] === k) for (const x of arr) if (x.done && x.kg && x.reps) { const e = x.kg * (1 + x.reps / 30); if (!best || e > best.e) best = { e, kg: x.kg, reps: x.reps, d }; }
      return [k, best];
    });
    openSheet(`<h2>Historial y récords</h2>
      <h3 class="sec-title">Mejores marcas (1RM estimado)</h3>
      <div class="grid2">${prs.map(([k, b]) => `<div class="stat"><div class="k">${esc(EX[k].n)}</div><div class="v num">${b ? fmt(b.e, 1) : '—'}<small> kg</small></div><div class="d dim">${b ? `${b.kg} kg × ${b.reps} · ${short(b.d)}` : 'Sin datos'}</div></div>`).join('')}</div>
      <h3 class="sec-title">Sesiones</h3>
      ${dates.length ? `<div class="list">${dates.map((d) => { const s = S.sessions[d]; const R = ROUTINES.find((r) => r.id === s.r); const nSets = Object.values(s.sets || {}).flat().filter((x) => x.done).length; const cmin = Object.values(s.cardio || {}).reduce((a, c) => a + (+c.min || 0), 0); return `<div class="li"><div class="grow"><b class="small">${R ? esc(R.n) : 'Entreno'}</b><div class="xs dim">${nice(d)} · ${nSets} series · ${cmin} min de cardio${s.notes ? ' · ' + esc(s.notes) : ''}</div></div>${s.done ? '<span class="pill">✓</span>' : ''}</div>`; }).join('')}</div>` : '<div class="empty">Todavía no registraste entrenos.</div>'}`);
  }

  /* ---------- timer de descanso ---------- */
  let TIMER = null;
  function startTimer(sec, sub) {
    stopTimer();
    const el = $('#timer'); el.hidden = false;
    TIMER = { end: Date.now() + sec * 1000, total: sec };
    $('#timer-sub').textContent = sub || 'Siguiente serie';
    const tick = () => {
      if (!TIMER) return;
      const left = Math.max(0, Math.round((TIMER.end - Date.now()) / 1000));
      $('#timer-text').textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`;
      $('.timer-ring').style.setProperty('--pct', `${(left / TIMER.total) * 100}%`);
      if (left <= 0) { try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} toast('¡A la siguiente serie!'); stopTimer(); return; }
      TIMER.t = setTimeout(tick, 250);
    };
    tick();
  }
  function stopTimer() { if (TIMER) clearTimeout(TIMER.t); TIMER = null; $('#timer').hidden = true; }

  /* ---------- PROGRESO ---------- */
  function navy(h, w, n) { if (!(w > n)) return null; return 495 / (1.0324 - 0.19077 * Math.log10(w - n) + 0.15456 * Math.log10(h)) - 450; }
  function latestMeasure() { return [...S.measures].sort((a, b) => (a.d < b.d ? 1 : -1))[0] || null; }
  function latestWeight() { return [...S.weights].sort((a, b) => (a.d < b.d ? 1 : -1))[0] || null; }
  function bodyFat(mz, kg) {
    if (!mz || !kg) return null;
    const h = S.profile.height;
    const nv = mz.waist && mz.neck ? navy(h, mz.waist, mz.neck) : null;
    const rfm = mz.waist ? 64 - 20 * (h / mz.waist) : null;
    const bmi = kg / Math.pow(h / 100, 2);
    const whtr = mz.waist ? mz.waist / h : null;
    const parts = [nv, mz.visual].filter((x) => x != null && !isNaN(x));
    if (!parts.length) return { nv, rfm, bmi, whtr };
    const center = avg(parts);
    const lo = Math.round(center - 1.5), hi = Math.round(center + 1.5);
    const fat = kg * center / 100, lean = kg - fat;
    return { nv, rfm, bmi, whtr, center, lo, hi, fat, lean };
  }
  function weeklyWeights() {
    const m = {};
    const ds = {};
    for (const w of S.weights) { const k = monday(w.d); (m[k] ||= []).push(w.kg); (ds[k] ||= []).push(diffDays(k, w.d)); }
    return Object.keys(m).sort().map((k) => ({ w: k, avg: avg(m[k]), n: m[k].length, md: addDays(k, Math.round(avg(ds[k]))) }));
  }
  function regression(pts) {
    if (pts.length < 2) return null;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const mx = avg(xs), my = avg(ys);
    let num = 0, den = 0; for (let i = 0; i < pts.length; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
    return den ? num / den : null;
  }
  function bestE1RM(from, to) {
    const out = {};
    for (const d of Object.keys(S.sessions)) {
      if (d < from || d > to) continue;
      for (const [kk, arr] of Object.entries(S.sessions[d].sets || {})) {
        const k = kk.split('|')[0]; if (!KEY_LIFTS.includes(k)) continue;
        for (const x of arr) if (x.done && x.kg && x.reps) { const e = x.kg * (1 + x.reps / 30); if (!out[k] || e > out[k]) out[k] = e; }
      }
    }
    return out;
  }
  function analysis() {
    const td = today(), from21 = addDays(td, -21);
    const ws = S.weights.filter((w) => w.d >= from21).sort((a, b) => (a.d < b.d ? -1 : 1));
    const span = ws.length ? diffDays(ws[0].d, ws[ws.length - 1].d) : 0;
    const slope = ws.length >= 5 && span >= 10 ? regression(ws.map((w) => ({ x: diffDays(ws[0].d, w.d), y: w.kg }))) * 7 : null;
    const mzs = [...S.measures].filter((m) => m.waist).sort((a, b) => (a.d < b.d ? -1 : 1));
    const lastM = mzs[mzs.length - 1];
    const prevM = lastM ? [...mzs].reverse().find((m) => diffDays(m.d, lastM.d) >= 10 && diffDays(m.d, lastM.d) <= 28) : null;
    const dWaist = lastM && prevM ? lastM.waist - prevM.waist : null;
    const a = bestE1RM(addDays(td, -13), td), b = bestE1RM(addDays(td, -27), addDays(td, -14));
    const common = Object.keys(a).filter((k) => b[k]);
    const dStr = common.length ? avg(common.map((k) => (a[k] - b[k]) / b[k] * 100)) : null;
    const days14 = Array.from({ length: 14 }, (_, i) => addDays(td, -i)).filter((d) => S.days[d]);
    const comp = days14.length ? avg(days14.map(compliance)) * 100 : null;
    const missing = [];
    if (slope == null) missing.push('al menos 5 pesajes en 10 días o más');
    if (dWaist == null) missing.push('2 medidas de cintura separadas por 2 semanas');
    let v;
    if (slope == null || dWaist == null) {
      v = { cls: 'v-info', lt: 'Juntando datos', h: 'Todavía no hay tendencia', p: `Para opinar necesito ${missing.join(' y ')}. Mientras tanto, seguí el plan como está.` };
    } else if (comp != null && comp < 70) {
      v = { cls: 'v-info', lt: 'F · Mantener el plan', h: 'Primero, más cumplimiento', p: `El cumplimiento fue de ${fmt(comp)}%. Antes de cambiar calorías, intentá llegar al 80% o más durante 2 semanas.` };
    } else if (slope < -0.7 || (slope < -0.5 && dStr != null && dStr < -3)) {
      v = { cls: 'v-warn', lt: 'B + D · Comer más', h: 'Estás bajando demasiado rápido', p: `Bajás ${fmt(Math.abs(slope), 2)} kg por semana${dStr != null ? ` y la fuerza cambió ${fmt(dStr, 1)}%` : ''}. Sumá 150–200 kcal por día en carbohidratos (por ejemplo, 150–200 g más de papa en la cena).` };
    } else if (dStr != null && dStr < -5 && dWaist > -0.5) {
      v = { cls: 'v-warn', lt: 'C + D · Posible pérdida de músculo', h: 'La fuerza baja y la cintura no', p: `La fuerza bajó ${fmt(Math.abs(dStr), 1)}% sin cambios en la cintura. Subí 150 kcal en carbohidratos y revisá sueño y proteína.` };
    } else if (Math.abs(slope) < 0.2 && dWaist <= -0.5 && (dStr == null || dStr >= -2)) {
      v = { cls: 'v-ok', lt: 'A + F · Recomposición', h: 'Peso estable, cintura bajando', p: `La cintura bajó ${fmt(Math.abs(dWaist), 1)} cm con el peso estable. Es justo lo que buscamos: mantené el plan exactamente igual.` };
    } else if (slope <= -0.2 && slope >= -0.7 && dWaist <= 0) {
      v = { cls: 'v-ok', lt: 'A + F · Vas bien', h: 'Estás perdiendo grasa a buen ritmo', p: `Bajás ${fmt(Math.abs(slope), 2)} kg por semana y la cintura ${dWaist < 0 ? `bajó ${fmt(Math.abs(dWaist), 1)} cm` : 'se mantiene'}. No cambies nada.` };
    } else if (slope > 0.2 && dWaist > 0.5) {
      v = { cls: 'v-warn', lt: 'E · Comer menos', h: 'Suben el peso y la cintura', p: `Subís ${fmt(slope, 2)} kg por semana y la cintura creció ${fmt(dWaist, 1)} cm. Restá 100–150 kcal por día (por ejemplo, 100 g menos de papa o arroz en el almuerzo).` };
    } else if (Math.abs(slope) < 0.2 && dWaist > -0.5) {
      v = { cls: 'v-info', lt: 'E · Ajuste leve', h: 'Todo quieto', p: 'Peso y cintura no se movieron. Si esto sigue una semana más con buen cumplimiento, restá 100–150 kcal por día.' };
    } else {
      v = { cls: 'v-info', lt: 'F · Mantener el plan', h: 'Señales mixtas', p: 'Los indicadores no apuntan en una dirección clara. Mantené el plan 1–2 semanas más y volvemos a mirar.' };
    }
    return { slope, dWaist, dStr, comp, v };
  }
  /* ---------- gráficos ---------- */
  function smoothPath(P) {
    if (P.length < 2) return '';
    let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
      const lo = Math.min(p1[1], p2[1]), hi = Math.max(p1[1], p2[1]);
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, clamp(p1[1] + (p2[1] - p0[1]) / 6, lo, hi)];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, clamp(p2[1] - (p3[1] - p1[1]) / 6, lo, hi)];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }
  let CHART_ID = 0;
  function lineChart(series, { h = 180, yfmt = (v) => fmt(v, 1), from, area = false, ticks = 4, yMin, yMax, mini = false } = {}) {
    const all = series.flatMap((s) => s.pts).filter((p) => !from || p.d >= from);
    if (!all.length) return `<div class="empty">Sin datos todavía.</div>`;
    const W = mini ? 200 : 340, P = mini ? { l: 4, r: 8, t: 8, b: 6 } : { l: 6, r: 34, t: 12, b: 24 };
    const xs = all.map((p) => parse(p.d).getTime()), ys = all.map((p) => p.y);
    let x0 = from ? Math.min(parse(from).getTime(), ...xs) : Math.min(...xs), x1 = Math.max(...xs, parse(today()).getTime());
    if (x1 - x0 < 864e5 * 6) x0 = x1 - 864e5 * 6;
    let y0 = yMin ?? Math.min(...ys), y1 = yMax ?? Math.max(...ys);
    if (yMin == null || yMax == null) { const pd = Math.max((y1 - y0) * 0.18, Math.abs(y1) * 0.01, 0.5); if (yMin == null) y0 -= pd; if (yMax == null) y1 += pd; }
    const X = (d) => P.l + (parse(d).getTime() - x0) / (x1 - x0) * (W - P.l - P.r);
    const Y = (v) => P.t + (1 - (v - y0) / (y1 - y0)) * (h - P.t - P.b);
    const id = 'c' + (++CHART_ID);
    let g = '', defs = '';
    if (!mini) for (let i = 0; i <= 3; i++) { const v = y0 + (y1 - y0) * i / 3, y = Y(v); g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}" class="gl"/><text x="${W - P.r + 6}" y="${y + 3}">${yfmt(v)}</text>`; }
    if (!mini) for (let i = 0; i <= ticks; i++) { const t = x0 + (x1 - x0) * i / ticks, d = ymd(new Date(t)); const x = X(d); g += `<text x="${x}" y="${h - 6}" text-anchor="${i === 0 ? 'start' : i === ticks ? 'end' : 'middle'}">${short(d)}</text>`; }
    series.forEach((s, si) => {
      const pts = s.pts.filter((p) => !from || p.d >= from).sort((a, b) => (a.d < b.d ? -1 : 1)).map((p) => [X(p.d), Y(p.y)]);
      if (!pts.length) return;
      if (s.line !== false && pts.length > 1) {
        const path = smoothPath(pts);
        if (area || s.area) {
          defs += `<linearGradient id="${id}g${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".28"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`;
          g += `<path d="${path} L${pts[pts.length - 1][0]},${h - P.b} L${pts[0][0]},${h - P.b} Z" fill="url(#${id}g${si})"/>`;
        }
        g += `<path d="${path}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2.6}" stroke-linecap="round" opacity="${s.op ?? 1}"/>`;
      }
      if (s.dots || pts.length === 1) g += pts.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${s.r || 3}" fill="${s.color}" opacity="${s.dotOp ?? 1}"/>`).join('');
      if (s.end && pts.length) { const p = pts[pts.length - 1]; g += `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="var(--card)" stroke="${s.color}" stroke-width="2.5"/>`; }
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${h}" role="img"><defs>${defs}</defs>${g}</svg>`;
  }
  function scoreRing(v, max, label, color, sub) {
    const R = 46, C = 2 * Math.PI * R, pct = v == null ? 0 : clamp(v / max, 0, 1);
    return `<div class="sring"><div class="lbl">${label}</div>
      <div class="ringwrap"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="${R}" class="rbg" stroke-width="10" fill="none"/><circle cx="60" cy="60" r="${R}" stroke="${color}" stroke-width="10" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" transform="rotate(-90 60 60)" style="transition:stroke-dashoffset .8s"/></svg>
      <div class="rv"><b style="color:${color}">${v == null ? '—' : fmt(v, 1)}</b><span>/${max}</span></div></div>
      <div class="xs dim" style="text-align:center;margin-top:4px">${sub || ''}</div></div>`;
  }

  /* ---------- métricas de progreso ---------- */
  const GROUPS = { Pecho: '#8B5CF6', Espalda: '#0EA5E9', Hombros: '#10B981', Piernas: '#F97316', 'Glúteos': '#F472B6', 'Bíceps': '#FBBF24', 'Tríceps': '#FB7185', Core: '#22D3EE' };
  const GROUP_OF = { Pecho: 'Pecho', Espalda: 'Espalda', Hombros: 'Hombros', Piernas: 'Piernas', Femorales: 'Piernas', Pantorrillas: 'Piernas', 'Femorales y glúteos': 'Glúteos', 'Glúteos': 'Glúteos', 'Bíceps': 'Bíceps', 'Tríceps': 'Tríceps', Core: 'Core' };
  const STD = { banca: 1.25, sentadilla: 1.5, militar: 0.8, remo: 1.1 }; // relación carga/peso de un nivel intermedio
  function bfCategory(c) { if (c == null) return null; if (c < 10) return ['Muy definido', 'ok']; if (c < 14) return ['Atlético', 'ok']; if (c < 18) return ['Fitness', 'ok']; if (c < 25) return ['Promedio', 'mid']; return ['Alto', 'hi']; }
  function weightAt(d) { const ws = [...S.weights].sort((a, b) => Math.abs(diffDays(a.d, d)) - Math.abs(diffDays(b.d, d))); return ws[0] ? ws[0].kg : null; }
  function muscleScore(lean) {
    if (!lean) return null;
    const h = S.profile.height / 100;
    const ffmi = lean / (h * h) + 6.1 * (1.8 - h);
    return { ffmi, score: clamp(2 + (ffmi - 16) * (8 / 9), 0, 10) }; // 16 → 2 · 25 → 10
  }
  function strengthScore(to) {
    const best = bestE1RM(addDays(to, -27), to);
    const kg = weightAt(to);
    const ks = Object.keys(best); if (!ks.length || !kg) return null;
    return clamp(avg(ks.map((k) => best[k] / kg / STD[k])) * 8, 0, 10);
  }
  function consistencyScore(to) {
    const dd = Array.from({ length: 14 }, (_, i) => addDays(to, -i));
    const comp = avg(dd.map(compliance));
    const ses = Object.keys(S.sessions).filter((d) => d > addDays(to, -14) && d <= to && S.sessions[d].done).length;
    const any = dd.some((d) => S.days[d]) || ses;
    if (!any) return null;
    return clamp((comp * 0.5 + Math.min(ses / 10, 1) * 0.5) * 10, 0, 10);
  }
  function weeklySets() {
    const out = {}; // semana → grupo → series
    for (const [d, s] of Object.entries(S.sessions)) {
      const w = monday(d);
      for (const [kk, arr] of Object.entries(s.sets || {})) {
        const E = EX[kk.split('|')[0]]; if (!E) continue;
        const g = GROUP_OF[E.m] || 'Core';
        const n = arr.filter((x) => x.done).length; if (!n) continue;
        ((out[w] ||= {})[g] = ((out[w] || {})[g] || 0) + n);
      }
    }
    return out;
  }
  function scoreHistory() {
    const td = today(), weeks = [];
    let w = monday(addDays(td, -7 * 25));
    while (w <= td) { weeks.push(w); w = addDays(w, 7); }
    const mus = [], str = [], con = [];
    for (const wk of weeks) {
      const end = addDays(wk, 6) > td ? td : addDays(wk, 6);
      const mz = S.measures.filter((m) => m.d <= end && m.waist && m.neck).sort((a, b) => (a.d < b.d ? 1 : -1))[0];
      if (mz && diffDays(mz.d, end) < 21) { const bf = bodyFat(mz, weightAt(mz.d)); const ms_ = bf && muscleScore(bf.lean); if (ms_) mus.push({ d: end, y: ms_.score }); }
      const ss = strengthScore(end); if (ss != null) str.push({ d: end, y: ss });
      const cs = consistencyScore(end); if (cs != null) con.push({ d: end, y: cs });
    }
    return { mus, str, con };
  }
  const RANGES = [['1m', '1 mes', 30], ['3m', '3 meses', 91], ['6m', '6 meses', 182]];
  let PRANGE = '3m';
  let PGROUPS = null;
  const rangeFrom = () => addDays(today(), -RANGES.find((r) => r[0] === PRANGE)[2]);
  const rangeChips = () => `<div class="seg sm">${RANGES.map(([k]) => `<button class="${PRANGE === k ? 'on' : ''}" data-act="prange" data-v="${k}">${k.replace('m', ' mes')}${k === '1m' ? '' : 'es'}</button>`).join('')}</div>`;

  /* ---------- PROGRESO ---------- */
  function renderProgreso() {
    header('Recomposición', 'Tu progreso.', { icon: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>', act: 'add-measure', label: 'Registrar medidas' });
    const subs = [['resumen', 'Resumen'], ['tendencias', 'Tendencias'], ['records', 'Récords'], ['fotos', 'Fotos'], ['semanal', 'Semanal']];
    let html = `<div class="seg" style="margin-bottom:14px">${subs.map(([k, n]) => `<button class="${PROGSUB === k ? 'on' : ''}" data-act="progsub" data-v="${k}">${n}</button>`).join('')}</div>`;
    if (PROGSUB === 'resumen') html += progResumen();
    if (PROGSUB === 'tendencias') html += progTendencias();
    if (PROGSUB === 'records') html += progRecords();
    if (PROGSUB === 'fotos') { html += `<div id="photos-wrap"><div class="empty">Cargando fotos…</div></div>`; view.innerHTML = html; renderPhotos(); return; }
    if (PROGSUB === 'semanal') html += progSemanal();
    view.innerHTML = html;
    if (PROGSUB === 'resumen') loadHeroPhoto();
  }
  async function loadHeroPhoto() {
    const box = $('#hero-photo'); if (!box) return;
    try {
      const list = (await photosAll()).sort((a, b) => (a.d < b.d ? 1 : -1));
      const p = list.find((x) => x.view === 'Frente') || list[0];
      if (!p) return;
      const u = URL.createObjectURL(p.blob); PHOTO_URLS.push(u);
      const days = diffDays(p.d, today());
      box.innerHTML = `<img src="${u}" alt="Foto de frente"><span class="ph-tag">${days === 0 ? 'Hoy' : `Hace ${days} d`}</span>`;
      box.classList.add('has');
    } catch (e) { /* sin fotos */ }
  }
  function progResumen() {
    const lm = latestMeasure(), lw = latestWeight();
    const bf = bodyFat(lm, lw && lw.kg);
    const cat = bf && bfCategory(bf.center);
    const mus = bf && muscleScore(bf.lean);
    const td = today();
    const str = strengthScore(td), con = consistencyScore(td);
    const A = analysis();
    const conf = bf && bf.nv != null && lm.visual ? (Math.abs(bf.nv - lm.visual) <= 2 ? 'alta' : 'media') : 'media';
    const pos = (v) => clamp(v / 50 * 100, 0, 100);
    const ww = weeklyWeights(), cur = ww[ww.length - 1], prev = ww[ww.length - 2];
    const dW = cur && prev ? cur.avg - prev.avg : null;
    const mzs = S.measures.filter((m) => m.waist).sort((a, b) => (a.d < b.d ? -1 : 1));
    const dWaist = mzs.length > 1 ? mzs[mzs.length - 1].waist - mzs[0].waist : null;
    const from = rangeFrom();
    return `
      <div class="pgrid">
        <button class="photo-hero" id="hero-photo" data-act="progsub" data-v="fotos"><div class="ph-empty"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span>Agregá tu foto de frente</span></div></button>
        <div class="pcol">
          <div class="pcard"><div class="k">Grasa corporal</div><div class="big num">${bf && bf.center != null ? fmt(bf.center, 1) : '—'}<small>%</small></div>${cat ? `<span class="badge ${cat[1]}">${cat[0]}</span>` : ''}</div>
          <div class="pcard"><div class="k">Músculo</div><div class="big num">${mus ? fmt(mus.score, 1) : '—'}<small>/10</small></div>${mus ? `<span class="badge ok">FFMI ${fmt(mus.ffmi, 1)}</span>` : ''}</div>
        </div>
      </div>
      ${bf && bf.lo != null ? `<div class="pcard center">
        <div class="k" style="text-align:center">Rango estimado de grasa corporal</div>
        <div class="big2 num">${bf.lo}% – ${bf.hi}%</div>
        <div class="gauge"><div class="gbar"></div><div class="grange" style="left:${pos(bf.lo)}%;width:${pos(bf.hi) - pos(bf.lo)}%"></div><div class="gpin" style="left:${pos(bf.center)}%"></div></div>
        <div class="gl3"><span>BAJO<br><small>0%</small></span><span>MEDIO</span><span style="text-align:right">ALTO<br><small>50%</small></span></div>
        <span class="badge ok" style="margin-top:6px">🛡 Confianza ${conf}</span>
      </div>` : ''}
      <div class="grid3 rings">
        ${scoreRing(mus ? mus.score : null, 10, 'Músculo', '#22C55E', mus ? 'masa magra' : 'cargá medidas')}
        ${scoreRing(str, 10, 'Fuerza', '#3B82F6', str != null ? 'vs tu peso' : 'registrá series')}
        ${scoreRing(con, 10, 'Constancia', '#A855F7', con != null ? 'últimos 14 días' : 'marcá comidas')}
      </div>
      <div class="verdict ${A.v.cls}"><div class="lt">${A.v.lt}</div><h3>${A.v.h}</h3><p>${A.v.p}</p></div>
      <div class="pcard">
        <div class="row between wrap"><h2 class="ch">Peso</h2>${rangeChips()}</div>
        <div class="row" style="gap:18px;margin:2px 0 6px"><div><div class="xs dim">Promedio semanal</div><b class="num" style="font-size:22px">${cur ? fmt(cur.avg, 1) : '—'} <small class="dim">kg</small></b></div>
        <div><div class="xs dim">vs semana anterior</div><b class="num ${dW == null ? 'flat' : dW < 0 ? 'down' : 'up'}" style="font-size:16px">${dW == null ? '—' : (dW > 0 ? '+' : '') + fmt(dW, 1) + ' kg'}</b></div></div>
        ${lineChart([{ pts: S.weights.map((w) => ({ d: w.d, y: w.kg })), color: '#94A3B8', line: false, dots: true, dotOp: 0.5 }, { pts: ww.map((w) => ({ d: w.md, y: w.avg })), color: '#22C55E', area: true, end: true }], { from })}
        <div class="legend"><span><i style="background:#94A3B8"></i>Pesaje diario</span><span><i style="background:#22C55E"></i>Promedio semanal</span></div>
      </div>
      <div class="pcard">
        <div class="row between wrap"><h2 class="ch">Cintura</h2><b class="num ${dWaist == null ? 'flat' : dWaist < 0 ? 'down' : 'up'}">${dWaist == null ? (mzs.length ? fmt(mzs[mzs.length - 1].waist, 1) + ' cm' : '—') : (dWaist > 0 ? '+' : '') + fmt(dWaist, 1) + ' cm'}</b></div>
        ${lineChart([{ pts: mzs.map((m) => ({ d: m.d, y: m.waist })), color: '#F97316', area: true, end: true, dots: true }], { from })}
      </div>
      ${bf && bf.lo != null ? detalles(bf, lm, lw.kg) : `<div class="pcard"><div class="empty">Cargá peso, cintura y cuello con el botón ＋ para ver tu % de grasa.</div></div>`}
      <div class="pcard"><div class="row between wrap"><h2 class="ch">Registros</h2><button class="link" data-act="add-measure">＋ Agregar</button></div>
        <div class="list">${[...S.weights.map((w) => ({ d: w.d, t: `Peso: ${fmt(w.kg, 1)} kg`, kind: 'w' })), ...S.measures.map((m) => ({ d: m.d, t: `Cintura ${m.waist ?? '—'} · cuello ${m.neck ?? '—'}${m.hip ? ' · cadera ' + m.hip : ''}${m.visual ? ' · visual ' + m.visual + '%' : ''}`, kind: 'm' }))].sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, 10).map((r) => `<div class="li small"><span class="dim num" style="width:62px">${short(r.d)}</span><span class="grow">${esc(r.t)}</span><button class="x" data-act="del-rec" data-kind="${r.kind}" data-d="${r.d}">×</button></div>`).join('')}</div></div>`;
  }
  function detalles(bf, lm, kg) {
    const P = S.profile;
    const mif = 10 * kg + 6.25 * P.height - 5 * P.age + 5;
    const kat = 370 + 21.6 * bf.lean;
    const bmr = avg([mif, kat]);
    const A = analysis();
    const planAvg = (S.targets.A.k * 3 + S.targets.B.k * 2 + S.targets.C.k * 2) / 7;
    const real = A.slope != null ? planAvg - A.slope * 7700 / 7 : null;
    const goals = [18, 15, 13].map((g) => [g, bf.lean / (1 - g / 100)]);
    return `<details class="pcard det"><summary><h2 class="ch">Detalles del cálculo</h2><span class="dim xs">métodos, metas y calorías</span></summary>
      <table class="t" style="margin-top:8px">
        <tr><th>Método</th><th class="n">Resultado</th></tr>
        <tr><td>US Navy (cintura y cuello)</td><td class="n">${bf.nv != null ? fmt(bf.nv, 1) + '%' : '—'}</td></tr>
        <tr><td>Estimación visual (fotos)</td><td class="n">${lm.visual ? lm.visual + '%' : '—'}</td></tr>
        <tr><td>Relative Fat Mass <span class="dim xs">(da de más si entrenás fuerza)</span></td><td class="n">${bf.rfm != null ? fmt(bf.rfm, 1) + '%' : '—'}</td></tr>
        <tr><td>Cintura / altura <span class="dim xs">(ideal &lt; 0,50)</span></td><td class="n">${bf.whtr != null ? fmt(bf.whtr, 3) : '—'}</td></tr>
        <tr><td>IMC <span class="dim xs">(solo referencia)</span></td><td class="n">${fmt(bf.bmi, 1)}</td></tr>
        <tr><td>Masa grasa / masa magra</td><td class="n">${fmt(bf.fat, 1)} / ${fmt(bf.lean, 1)} kg</td></tr></table>
      <h3>Metas (manteniendo tu masa magra)</h3>
      <table class="t"><tr><th>Meta</th><th class="n">Peso aprox.</th><th class="n">Grasa a perder</th></tr>
        ${goals.map(([g, w]) => `<tr><td>~${g}%</td><td class="n">${fmt(w, 1)} kg</td><td class="n">${w < kg ? fmt(kg - w, 1) + ' kg' : 'logrado'}</td></tr>`).join('')}</table>
      <h3>Calorías</h3>
      <div class="list small">
        <div class="li"><span class="grow">Metabolismo basal</span><b class="num">${fmt(bmr)} kcal</b></div>
        <div class="li"><span class="grow">Mantenimiento por fórmula</span><b class="num">${fmt(Math.round(bmr * 1.5 / 50) * 50)}–${fmt(Math.round(bmr * 1.6 / 50) * 50)} kcal</b></div>
        <div class="li"><span class="grow">Mantenimiento según tu peso real</span><b class="num">${real ? fmt(Math.round(real / 10) * 10) + ' kcal' : 'en 2 semanas'}</b></div>
        <div class="li"><span class="grow">Promedio del plan</span><b class="num">${fmt(Math.round(planAvg / 10) * 10)} kcal</b></div></div>
      <p class="xs dim" style="margin:8px 0 0">El rango combina US Navy y la estimación visual. Músculo = índice de masa libre de grasa (FFMI): 16 → 2/10, 20 → 5,6/10, 25 → 10/10. Fuerza = tus mejores marcas comparadas con tu peso y un nivel intermedio. Constancia = comidas cumplidas y entrenos de los últimos 14 días.</p>
    </details>`;
  }
  function progTendencias() {
    const from = rangeFrom();
    const ws = weeklySets();
    if (!PGROUPS) PGROUPS = Object.keys(GROUPS).filter((g) => g !== 'Glúteos' && g !== 'Core');
    const series = Object.keys(GROUPS).filter((g) => PGROUPS.includes(g)).map((g) => ({ pts: Object.keys(ws).filter((w) => w < monday(today())).sort().map((w) => ({ d: addDays(w, 3), y: ws[w][g] || 0 })), color: GROUPS[g], end: true }));
    const H = scoreHistory();
    const last4 = Array.from({ length: 4 }, (_, i) => monday(addDays(today(), -7 * i)));
    const vol = Object.keys(GROUPS).map((g) => [g, avg(last4.map((w) => (ws[w] && ws[w][g]) || 0))]);
    const vmax = Math.max(20, ...vol.map((x) => x[1]));
    const lastV = (a) => (a.length ? a[a.length - 1].y : null);
    return `
      <div class="pcard"><div class="row between wrap"><h2 class="ch">Equilibrio muscular</h2>${rangeChips()}</div>
        <div class="xs dim" style="margin:-2px 0 8px">Series efectivas por semana de cada grupo muscular (semanas completas)</div>
        <div class="gchips">${Object.keys(GROUPS).map((g) => `<button class="gchip ${PGROUPS.includes(g) ? 'on' : ''}" style="--gc:${GROUPS[g]}" data-act="pgroup" data-v="${g}"><i></i>${g}</button>`).join('')}</div>
        ${Object.keys(ws).some((w) => w < monday(today())) ? lineChart(series, { from, yfmt: (v) => fmt(v), yMin: 0 }) : '<div class="empty">Registrá tus series en Entreno. Al cerrar la primera semana vas a ver cuánto trabaja cada grupo muscular.</div>'}
      </div>
      <div class="pcard"><h2 class="ch">Volumen de las últimas 4 semanas</h2>
        <div class="xs dim" style="margin:-2px 0 10px">Promedio de series por semana · franja verde: 10–20 series, rango recomendado para crecer</div>
        ${vol.map(([g, v]) => `<div class="vrow"><span>${g}</span><div class="vtrack"><div class="vzone" style="left:${10 / vmax * 100}%;width:${10 / vmax * 100}%"></div><div class="vfill" style="width:${clamp(v / vmax * 100, 0, 100)}%;background:${GROUPS[g]}"></div></div><b class="num">${fmt(v, v % 1 ? 1 : 0)}</b></div>`).join('')}
      </div>
      <div class="pcard"><div class="row between wrap"><h2 class="ch">Tendencias de puntuación</h2>${rangeChips()}</div>
        <div class="legend" style="margin:0 0 6px"><span><i style="background:#22C55E"></i>Músculo</span><span><i style="background:#3B82F6"></i>Fuerza</span><span><i style="background:#A855F7"></i>Constancia</span></div>
        ${H.mus.length + H.str.length + H.con.length ? lineChart([{ pts: H.mus, color: '#22C55E', end: true }, { pts: H.str, color: '#3B82F6', end: true }, { pts: H.con, color: '#A855F7', end: true }], { from, yMin: 0, yMax: 10, yfmt: (v) => fmt(v, 1) }) : '<div class="empty">Se va a llenar a medida que registres medidas, entrenos y comidas.</div>'}
        <div class="grid3" style="margin-top:10px;text-align:center">
          <div><div class="big3" style="color:#22C55E">${lastV(H.mus) != null ? fmt(lastV(H.mus), 1) : '—'}</div><div class="xs dim">MÚSCULO</div></div>
          <div><div class="big3" style="color:#3B82F6">${lastV(H.str) != null ? fmt(lastV(H.str), 1) : '—'}</div><div class="xs dim">FUERZA</div></div>
          <div><div class="big3" style="color:#A855F7">${lastV(H.con) != null ? fmt(lastV(H.con), 1) : '—'}</div><div class="xs dim">CONSTANCIA</div></div>
        </div></div>`;
  }
  function progRecords() {
    const best = {};
    const series = {};
    for (const d of Object.keys(S.sessions).sort()) {
      for (const [kk, arr] of Object.entries(S.sessions[d].sets || {})) {
        const k = kk.split('|')[0]; const E = EX[k]; if (!E) continue;
        let dayBest = 0;
        for (const x of arr) {
          if (!x.done || !x.reps) continue;
          const e = E.t === 'wr' && x.kg ? x.kg * (1 + x.reps / 30) : 0;
          const b = (best[k] ||= { e: 0, kg: 0, reps: 0, d: null, maxReps: 0 });
          if (e > b.e) Object.assign(b, { e, kg: x.kg, reps: x.reps, d });
          if (x.reps > b.maxReps) b.maxReps = x.reps;
          dayBest = Math.max(dayBest, e);
        }
        if (dayBest) (series[k] ||= []).push({ d, y: dayBest });
      }
    }
    const keys = KEY_LIFTS.concat(Object.keys(best).filter((k) => !KEY_LIFTS.includes(k)));
    const card = (k) => {
      const b = best[k], E = EX[k], s = series[k] || [];
      const first = s[0], last = s[s.length - 1];
      const delta = first && last && s.length > 1 ? (last.y - first.y) / first.y * 100 : null;
      return `<div class="pcard rec"><div class="row between"><div><div class="k">${esc(E.m)}</div><b>${esc(E.n)}</b></div>${delta != null ? `<span class="badge ${delta >= 0 ? 'ok' : 'hi'}">${delta >= 0 ? '+' : ''}${fmt(delta, 0)}%</span>` : ''}</div>
        <div class="row" style="align-items:flex-end;gap:14px;margin-top:6px"><div><div class="big num">${b && b.e ? fmt(b.e, 1) : '—'}<small> kg</small></div><div class="xs dim">${b && b.e ? `1RM estimado · ${b.kg} kg × ${b.reps} · ${short(b.d)}` : (b ? `Máx. ${b.maxReps} repeticiones` : 'Sin registros')}</div></div>
        <div class="sp">${s.length > 1 ? lineChart([{ pts: s, color: '#22C55E', area: true, end: true }], { h: 80, mini: true }) : ''}</div></div></div>`;
    };
    const sessions = Object.keys(S.sessions).filter((d) => S.sessions[d].done).length;
    const totalSets = Object.values(S.sessions).reduce((a, s) => a + Object.values(s.sets || {}).flat().filter((x) => x.done).length, 0);
    const cardioMin = Object.values(S.sessions).reduce((a, s) => a + Object.values(s.cardio || {}).reduce((x, c) => x + (+c.min || 0), 0), 0);
    return `<div class="grid3" style="margin-bottom:12px">
        <div class="pcard center"><div class="big3">${sessions}</div><div class="xs dim">ENTRENOS</div></div>
        <div class="pcard center"><div class="big3">${totalSets}</div><div class="xs dim">SERIES</div></div>
        <div class="pcard center"><div class="big3">${fmt(cardioMin)}</div><div class="xs dim">MIN CARDIO</div></div></div>
      ${keys.map(card).join('')}
      <button class="btn block" data-act="train-history">Ver todas las sesiones</button>`;
  }
  function progSemanal() {
    const td = today();
    const weeks = Array.from({ length: 4 }, (_, i) => addDays(monday(td), -7 * i));
    const rows = weeks.map((w) => {
      const end = addDays(w, 6);
      const kgs = S.weights.filter((x) => x.d >= w && x.d <= end).map((x) => x.kg);
      const mz = S.measures.filter((x) => x.d >= w && x.d <= end && x.waist).sort((a, b) => (a.d < b.d ? 1 : -1))[0];
      const ses = Object.keys(S.sessions).filter((d) => d >= w && d <= end && S.sessions[d].done);
      const cmin = Object.keys(S.sessions).filter((d) => d >= w && d <= end).reduce((a, d) => a + Object.values(S.sessions[d].cardio || {}).reduce((x, c) => x + (+c.min || 0), 0), 0);
      const dd = Array.from({ length: 7 }, (_, i) => addDays(w, i)).filter((d) => d <= td);
      const comp = dd.length ? avg(dd.map(compliance)) * 100 : null;
      return { w, kg: avg(kgs), n: kgs.length, waist: mz ? mz.waist : null, ses: ses.length, cmin, comp };
    });
    const A = analysis();
    return `<div class="verdict ${A.v.cls}"><div class="lt">${A.v.lt}</div><h3>${A.v.h}</h3><p>${A.v.p}</p></div>
      <div class="card"><h2>Últimas 4 semanas</h2><div style="overflow-x:auto"><table class="t">
        <tr><th>Semana</th><th class="n">Peso prom.</th><th class="n">Cintura</th><th class="n">Entrenos</th><th class="n">Cardio</th><th class="n">Cumpl.</th></tr>
        ${rows.map((r) => `<tr><td>${short(r.w)}</td><td class="n">${r.kg ? fmt(r.kg, 1) : '—'}</td><td class="n">${r.waist ?? '—'}</td><td class="n">${r.ses}</td><td class="n">${r.cmin} min</td><td class="n">${r.comp != null ? fmt(r.comp) + '%' : '—'}</td></tr>`).join('')}
      </table></div></div>
      <div class="card"><h2>Revisión con Claude</h2><p class="small muted" style="margin-top:-4px">Copiá el resumen y pegalo en el chat del proyecto para decidir si mantenemos o ajustamos el plan.</p>
        <button class="btn pri block" data-act="copy-summary">📋 Copiar resumen semanal</button></div>`;
  }
  function summaryText() {
    const A = analysis(), lm = latestMeasure(), lw = latestWeight(), bf = bodyFat(lm, lw && lw.kg);
    const ww = weeklyWeights().slice(-4);
    const td = today(), a = bestE1RM(addDays(td, -13), td);
    const lines = [
      `Revisión semanal · ${nice(td)}`,
      `Peso promedio por semana: ${ww.map((w) => `${short(w.w)} ${fmt(w.avg, 1)} kg (${w.n} pesajes)`).join(' | ') || 'sin datos'}`,
      `Cintura: ${S.measures.filter((m) => m.waist).sort((x, y) => (x.d < y.d ? -1 : 1)).slice(-4).map((m) => `${short(m.d)} ${m.waist} cm`).join(' | ') || 'sin datos'}`,
      `% de grasa estimado: ${bf && bf.lo != null ? `${bf.lo}–${bf.hi}%` : 'sin datos'}`,
      `Fuerza (1RM estimado, últimos 14 días): ${Object.entries(a).map(([k, v]) => `${EX[k].n} ${fmt(v, 1)} kg`).join(' | ') || 'sin datos'}`,
      `Cambio de fuerza vs 2 semanas previas: ${A.dStr != null ? fmt(A.dStr, 1) + '%' : 'sin datos'}`,
      `Tendencia de peso: ${A.slope != null ? fmt(A.slope, 2) + ' kg/semana' : 'sin datos'} · Cambio de cintura: ${A.dWaist != null ? fmt(A.dWaist, 1) + ' cm' : 'sin datos'}`,
      `Cumplimiento nutricional (14 días): ${A.comp != null ? fmt(A.comp) + '%' : 'sin datos'}`,
      `Entrenos completados (7 días): ${Object.keys(S.sessions).filter((d) => d > addDays(td, -7) && S.sessions[d].done).length}`,
      `Lectura de la app: ${A.v.lt} — ${A.v.h}`
    ];
    return lines.join('\n');
  }

  /* ---------- fotos (IndexedDB) ---------- */
  function idb() {
    return new Promise((res, rej) => { const r = indexedDB.open('recomp-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id', autoIncrement: true }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  }
  async function photosAll() { const db = await idb(); return new Promise((res) => { const out = []; db.transaction('p').objectStore('p').openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { out.push(c.value); c.continue(); } else res(out); }; }); }
  async function photoAdd(rec) { const db = await idb(); return new Promise((res) => { const tx = db.transaction('p', 'readwrite'); tx.objectStore('p').add(rec); tx.oncomplete = res; }); }
  async function photoDel(id) { const db = await idb(); return new Promise((res) => { const tx = db.transaction('p', 'readwrite'); tx.objectStore('p').delete(id); tx.oncomplete = res; }); }
  function resize(file) {
    return new Promise((res) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { const s = Math.min(1, 1000 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob((b) => { URL.revokeObjectURL(url); res(b); }, 'image/jpeg', 0.78); };
      img.src = url;
    });
  }
  let PHOTO_URLS = [];
  async function renderPhotos() {
    const wrap = $('#photos-wrap'); if (!wrap) return;
    let list = [];
    try { list = await photosAll(); } catch (e) { wrap.innerHTML = '<div class="empty">Este navegador no permite guardar fotos.</div>'; return; }
    PHOTO_URLS.forEach(URL.revokeObjectURL); PHOTO_URLS = [];
    const byDate = {};
    list.forEach((p) => (byDate[p.d] ||= []).push(p));
    const dates = Object.keys(byDate).sort().reverse();
    const last = dates[0];
    const next = last ? addDays(last, 14) : today();
    const img = (p) => { const u = URL.createObjectURL(p.blob); PHOTO_URLS.push(u); return `<div class="photo"><img src="${u}" alt="${esc(p.view)}"><span>${esc(p.view)}</span><button class="x" style="position:absolute;right:6px;top:6px;background:rgba(0,0,0,.55)" data-act="photo-del" data-v="${p.id}">×</button></div>`; };
    wrap.innerHTML = `
      <div class="card"><h2>Fotos cada 2 semanas</h2><p class="small muted" style="margin-top:-4px">${last ? `Última sesión: ${nice(last)}. Próxima: ${nice(next)}.` : 'Sacá las primeras fotos para tener tu punto de partida.'} Mañana en ayunas, mismo lugar, luz pareja de frente, perfil a 90° y espalda con temporizador.</p>
        <div class="grid3">${['Frente', 'Lateral', 'Espalda'].map((v) => `<label class="btn sm" style="position:relative">📷 ${v}<input type="file" accept="image/*" data-photo="${v}" style="position:absolute;inset:0;opacity:0"></label>`).join('')}</div>
        <p class="xs dim" style="margin-bottom:0">Las fotos quedan solo en este celular. No se suben a ningún lado.</p></div>
      ${dates.length >= 2 ? `<div class="card"><h2>Comparar</h2><div class="grid2">${[dates[dates.length - 1], dates[0]].map((d) => `<div><div class="xs dim" style="margin-bottom:4px">${nice(d)}</div>${(byDate[d].find((p) => p.view === 'Frente') || byDate[d][0]) ? img(byDate[d].find((p) => p.view === 'Frente') || byDate[d][0]) : ''}</div>`).join('')}</div></div>` : ''}
      ${dates.map((d) => `<div class="sec-title">${nice(d)}</div><div class="photos">${byDate[d].sort((a, b) => a.view.localeCompare(b.view)).map(img).join('')}</div>`).join('') || ''}`;
  }

  /* ---------- MÁS ---------- */
  function renderMas() {
    header('Configuración', 'Más');
    const P = S.profile, T = S.targets;
    view.innerHTML = `
      <div class="card"><h2>Apariencia</h2><div class="seg">${[['light', 'Claro'], ['dark', 'Oscuro']].map(([k, n]) => `<button class="${(S.theme || 'light') === k ? 'on' : ''}" data-act="theme" data-v="${k}">${n}</button>`).join('')}</div></div>
      <div class="card"><h2>Perfil</h2><div class="grid3">
        <div class="field"><label>Edad</label><input type="number" data-bind="p-age" value="${P.age}"></div>
        <div class="field"><label>Altura (cm)</label><input type="number" data-bind="p-height" value="${P.height}"></div>
        <div class="field"><label>Agua (ml)</label><input type="number" step="250" data-bind="water" value="${S.water}"></div></div>
        <div class="field" style="margin-top:10px"><label>Inicio del plan (lunes de la semana 1)</label><input type="date" data-bind="p-start" value="${P.start}"></div></div>
      <div class="card"><h2>Objetivos diarios</h2>
        <table class="t"><tr><th>Día</th><th class="n">kcal</th><th class="n">P</th><th class="n">C</th><th class="n">G</th></tr>
        ${['A', 'B', 'C'].map((k) => `<tr><td>${DAYTYPES[k].short}</td>${['k', 'p', 'c', 'f'].map((m) => `<td class="n"><input type="number" style="width:64px;padding:6px;text-align:right" data-bind="t-${k}-${m}" value="${T[k][m]}"></td>`).join('')}</tr>`).join('')}</table>
        <p class="xs dim" style="margin-bottom:0">Gym: lunes, martes y jueves · Activo: miércoles y viernes · Descanso: fin de semana. Podés cambiar el tipo de cualquier día desde Hoy.</p></div>
      <div class="card"><h2>Tus datos</h2>
        <p class="small muted" style="margin-top:-4px">Todo se guarda en este celular. Hacé una copia de seguridad cada tanto, sobre todo antes de cambiar de teléfono o borrar el navegador.</p>
        <div class="grid2"><button class="btn" data-act="export">⬇️ Exportar copia</button><label class="btn" style="position:relative">⬆️ Importar copia<input type="file" accept="application/json" id="import-file" style="position:absolute;inset:0;opacity:0"></label></div>
        <button class="btn block danger" style="margin-top:8px" data-act="reset">Borrar todos los datos</button></div>
      <div class="card"><h2>Instalar en el celular</h2><div class="list small">
        <div class="li"><b>Android (Chrome):</b>&nbsp;menú ⋮ → "Agregar a pantalla principal".</div>
        <div class="li"><b>iPhone (Safari):</b>&nbsp;botón Compartir → "Agregar a inicio".</div>
        <div class="li">Una vez instalada funciona sin internet.</div></div></div>
      <p class="xs dim" style="text-align:center">Recomp v1 · plan del 7 dic 2026</p>`;
  }

  /* ---------- eventos ---------- */
  document.addEventListener('click', async (e) => {
    const tabBtn = e.target.closest('.tabbar button'); if (tabBtn) { go(tabBtn.dataset.tab); return; }
    if (e.target.id === 'sheet-backdrop') { closeSheet(); return; }
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act, v = el.dataset.v, ds = VIEWDATE;
    switch (a) {
      case 'day-prev': VIEWDATE = addDays(VIEWDATE, -1); render(); break;
      case 'day-next': VIEWDATE = addDays(VIEWDATE, 1); render(); break;
      case 'pick-date': openSheet(`<h2>Elegir fecha</h2><div class="field" style="margin:12px 0"><input type="date" id="pick" value="${VIEWDATE}"></div><div class="grid2"><button class="btn" data-act="date-today">Hoy</button><button class="btn pri" data-act="date-ok">Ir</button></div>`); break;
      case 'date-today': VIEWDATE = today(); closeSheet(); render(); break;
      case 'date-ok': { const val = $('#pick').value; if (val) VIEWDATE = val; closeSheet(); render(); break; }
      case 'set-type': { const base = basePlanDay(ds).type; day(ds).type = v === base ? undefined : v; save(); render(); toast(`${DAYTYPES[v].n}: ${S.targets[v].k} kcal`); break; }
      case 'toggle-meal': { const m = ms(ds, el.dataset.mk); m.done = !m.done; save(); render(); break; }
      case 'meal': mealSheet(ds, el.dataset.mk); break;
      case 'sheet-done': { const m = ms(SHEET.ds, SHEET.mk); m.done = !m.done; save(); closeSheet(); render(); break; }
      case 'swapP': case 'swapC': { const m = ms(SHEET.ds, SHEET.mk); m[a] = v; save(); mealSheet(SHEET.ds, SHEET.mk); render(); break; }
      case 'meal-reset': { const D = day(SHEET.ds); const done = D.meals[SHEET.mk] && D.meals[SHEET.mk].done; D.meals[SHEET.mk] = { done }; save(); closeSheet(); render(); break; }
      case 'custom-start': mealSheet(SHEET.ds, SHEET.mk, true); break;
      case 'draft-add': SHEET.draft.push(['pollo', 100]); customSheet($('#sheet h2').textContent, SHEET.kind === 'extra' ? 'save-extra' : 'save-custom'); break;
      case 'draft-del': SHEET.draft.splice(+el.dataset.i, 1); customSheet($('#sheet h2').textContent, SHEET.kind === 'extra' ? 'save-extra' : 'save-custom'); break;
      case 'save-custom': { const m = ms(SHEET.ds, SHEET.mk); m.custom = SHEET.draft.filter(([, q]) => q > 0); m.done = true; save(); closeSheet(); render(); toast('Guardado. Si querés, tocá "Ajustar el resto del día".'); break; }
      case 'extra': SHEET = { kind: 'extra', ds, draft: (day(ds).extra || [['banana', 1]]).map((x) => [...x]) }; customSheet('Fuera del plan', 'save-extra'); break;
      case 'save-extra': day(SHEET.ds).extra = SHEET.draft.filter(([, q]) => q > 0); save(); closeSheet(); render(); break;
      case 'sheet-close': closeSheet(); break;
      case 'adjust': adjustRest(ds); break;
      case 'water': { const D = day(ds); const nv = (+v + 1) * 250; D.water = D.water === nv ? nv - 250 : nv; save(); render(); break; }
      case 'save-weight': { const kg = parseFloat($('#q-weight').value); if (!(kg > 30 && kg < 250)) { toast('Ingresá un peso válido'); break; } S.weights = S.weights.filter((w) => w.d !== ds); S.weights.push({ d: ds, kg }); save(); render(); toast('Peso guardado'); break; }
      case 'go-train': ENT_R = (S.sessions[ds] && S.sessions[ds].r) || ROUTINE_BY_WD[wdi(ds)] || 'd1'; go('entreno'); break;
      case 'comsub': COMSUB = v; render(); break;
      case 'planw': PLANW = +v; render(); break;
      case 'pland': PLAND = +v; render(); break;
      case 'shop': S.shop[v] = !S.shop[v]; save(); render(); break;
      case 'shop-reset': S.shop = {}; save(); render(); break;
      case 'routine': ENT_R = v; render(); break;
      case 'set-done': {
        const s = sessionFor(today(), ENT_R); const key = el.dataset.key, j = +el.dataset.j;
        const arr = (s.sets[key] ||= []); const cur = (arr[j] ||= {});
        const inKg = document.querySelector(`[data-set="${key}"][data-j="${j}"][data-k="kg"]`), inR = document.querySelector(`[data-set="${key}"][data-j="${j}"][data-k="reps"]`);
        if (!cur.done) {
          if (inKg && (cur.kg == null || cur.kg === '')) { const ph = parseFloat(inKg.placeholder); if (!isNaN(ph)) cur.kg = ph; }
          if (inR && (cur.reps == null || cur.reps === '')) { const ph = parseInt(inR.placeholder); if (!isNaN(ph)) cur.reps = ph; }
        }
        cur.done = !cur.done; save(); render();
        const rest = +el.dataset.rest;
        if (cur.done) { if (rest) startTimer(rest); else if (el.dataset.ss) toast('Superserie: pasá directo al siguiente ejercicio'); }
        break;
      }
      case 'cardio-done': { const s = sessionFor(today(), ENT_R); const c = (s.cardio[v] ||= {}); c.done = !c.done; save(); render(); break; }
      case 'hiit': { const s = sessionFor(today(), ENT_R); const c = (s.cardio.hiit ||= {}); c.rounds = c.rounds === +v ? +v - 1 : +v; c.min = r1(c.rounds * 1.5 + 10); save(); render(); break; }
      case 'stretch': { const s = sessionFor(today(), ENT_R); s.stretch ||= {}; s.stretch[v] = !s.stretch[v]; save(); render(); break; }
      case 'finish-train': { const s = sessionFor(today(), ENT_R); s.done = !s.done; save(); stopTimer(); render(); if (s.done) toast('¡Buen entreno! 💪'); break; }
      case 'train-history': trainHistory(); break;
      case 'progsub': PROGSUB = v; render(); break;
      case 'prange': PRANGE = v; render(); break;
      case 'pgroup': PGROUPS = PGROUPS.includes(v) ? PGROUPS.filter((g) => g !== v) : PGROUPS.concat(v); render(); break;
      case 'theme': S.theme = v; applyTheme(); save(); render(); break;
      case 'add-measure': {
        const lm = latestMeasure();
        openSheet(`<h2>Registrar medidas</h2><p class="small muted" style="margin:2px 0 12px">A la mañana, en ayunas. La cintura a la altura del ombligo, al final de una exhalación normal y sin meter panza.</p>
          <div class="grid2"><div class="field"><label>Fecha</label><input type="date" id="m-d" value="${today()}"></div><div class="field"><label>Peso (kg)</label><input type="number" step="0.1" inputmode="decimal" id="m-kg" value="${(S.weights.find((w) => w.d === today()) || {}).kg || ''}"></div>
          <div class="field"><label>Cintura (cm)</label><input type="number" step="0.1" inputmode="decimal" id="m-waist" placeholder="${lm ? lm.waist : ''}"></div><div class="field"><label>Cuello (cm)</label><input type="number" step="0.1" inputmode="decimal" id="m-neck" placeholder="${lm ? lm.neck : ''}"></div>
          <div class="field"><label>Cadera (opcional)</label><input type="number" step="0.1" inputmode="decimal" id="m-hip"></div><div class="field"><label>% visual (opcional)</label><input type="number" step="0.5" inputmode="decimal" id="m-vis"></div></div>
          <button class="btn pri block" style="margin-top:14px" data-act="save-measure">Guardar</button>`);
        break;
      }
      case 'save-measure': {
        const d = $('#m-d').value || today(); const n = (id) => { const x = parseFloat($(id).value); return isNaN(x) ? null : x; };
        const kg = n('#m-kg'), waist = n('#m-waist'), neck = n('#m-neck'), hip = n('#m-hip'), visual = n('#m-vis');
        if (kg) { S.weights = S.weights.filter((w) => w.d !== d); S.weights.push({ d, kg }); }
        if (waist || neck || hip || visual) { const prev = S.measures.find((m) => m.d === d) || {}; S.measures = S.measures.filter((m) => m.d !== d); S.measures.push({ d, waist: waist ?? prev.waist ?? null, neck: neck ?? prev.neck ?? null, hip: hip ?? prev.hip ?? null, visual: visual ?? prev.visual ?? null }); }
        save(); closeSheet(); render(); toast('Medidas guardadas'); break;
      }
      case 'del-rec': { if (!confirm('¿Borrar este registro?')) break; if (el.dataset.kind === 'w') S.weights = S.weights.filter((w) => w.d !== el.dataset.d); else S.measures = S.measures.filter((m) => m.d !== el.dataset.d); save(); render(); break; }
      case 'photo-del': if (confirm('¿Borrar esta foto?')) { await photoDel(+v); renderPhotos(); } break;
      case 'copy-summary': { const txt = summaryText(); try { await navigator.clipboard.writeText(txt); toast('Resumen copiado'); } catch (err) { openSheet(`<h2>Resumen</h2><textarea rows="12" style="margin-top:10px">${esc(txt)}</textarea>`); } break; }
      case 'export': { const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }); const u = URL.createObjectURL(blob); const lnk = document.createElement('a'); lnk.href = u; lnk.download = `recomp-copia-${today()}.json`; lnk.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); break; }
      case 'reset': if (confirm('Esto borra todos tus registros de este celular. ¿Seguro?')) { localStorage.removeItem(KEY); S = fresh(); render(); toast('Datos borrados'); } break;
    }
  });
  $('#hdr-action').addEventListener('click', (e) => { /* manejado por data-act */ });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.set) { const s = sessionFor(today(), ENT_R); const arr = (s.sets[t.dataset.set] ||= []); const cur = (arr[+t.dataset.j] ||= {}); cur[t.dataset.k] = t.value === '' ? '' : parseFloat(t.value); save(); return; }
    if (t.dataset.cardio) { const s = sessionFor(today(), ENT_R); const c = (s.cardio[t.dataset.cardio] ||= {}); c[t.dataset.k] = t.value === '' ? '' : parseFloat(t.value); save(); return; }
    if (t.dataset.draft) {
      const i = +t.dataset.i;
      if (t.dataset.draft === 'q') SHEET.draft[i][1] = parseFloat(t.value) || 0;
      const box = $('#draft-mac'); if (box) box.innerHTML = macChips(macros(SHEET.draft));
      return;
    }
    const b = t.dataset.bind; if (!b) return;
    if (b === 'notes') { const s = sessionFor(today(), ENT_R); s.notes = t.value; save(); return; }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset.draft === 'k') { const i = +t.dataset.i; SHEET.draft[i][0] = t.value; const F = FOODS[t.value]; if (F.u === 'u' && SHEET.draft[i][1] > 10) SHEET.draft[i][1] = 1; if (F.u !== 'u' && SHEET.draft[i][1] < 10) SHEET.draft[i][1] = 100; customSheet($('#sheet h2').textContent, SHEET.kind === 'extra' ? 'save-extra' : 'save-custom'); return; }
    if (t.dataset.photo && t.files[0]) { const blob = await resize(t.files[0]); await photoAdd({ d: today(), view: t.dataset.photo, blob }); toast('Foto guardada'); renderPhotos(); return; }
    if (t.id === 'import-file' && t.files[0]) {
      try { const data = JSON.parse(await t.files[0].text()); if (!data.v || !data.days) throw new Error('formato'); localStorage.setItem(KEY, JSON.stringify(data)); S = load(); render(); toast('Copia importada'); } catch (err) { toast('El archivo no es una copia válida'); }
      return;
    }
    const b = t.dataset.bind; if (!b) return;
    const num = parseFloat(t.value);
    if (b === 'exc-k') { EXC.k = t.value; EXC.q = FOODS[t.value].u === 'u' ? 2 : (PROT_SWAP.includes(t.value) ? 200 : 300); render(); }
    else if (b === 'exc-q') { EXC.q = num || 0; render(); }
    else if (b === 'p-age') S.profile.age = num;
    else if (b === 'p-height') S.profile.height = num;
    else if (b === 'p-start') { if (t.value) S.profile.start = monday(t.value); }
    else if (b === 'water') S.water = clamp(num || 3000, 1000, 6000);
    else if (b.startsWith('t-')) { const [, k, m] = b.split('-'); S.targets[k][m] = num; }
    save();
  });

  // Timer
  $('#timer-add').addEventListener('click', () => { if (TIMER) { TIMER.end += 15000; TIMER.total += 15; } });
  $('#timer-stop').addEventListener('click', stopTimer);

  // Si la app queda abierta pasada la medianoche, vuelve a "hoy".
  let lastDay = today();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastDay) { if (VIEWDATE === lastDay) VIEWDATE = today(); lastDay = today(); render(); } });

  applyTheme();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  render();
})();
