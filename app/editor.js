/* Editor de video: línea de tiempo, reproductor y pestañas de clip, texto y audio.
   crearEditor(a) recibe las herramientas de app.js y devuelve lo que la app necesita. */
window.crearEditor = function (a) {
  'use strict';
  const V = window.Video, { crear, boton, fila, titulo, deslizador, avisar, animar, colapso } = a, $ = id => document.getElementById(id);
  const medios = new Map(), salida = $('salida'), g = salida.getContext('2d', { alpha: false }), linea = $('linea'), rollo = $('rollo'), cinta = $('cinta');
  const tactil = matchMedia('(pointer: coarse)').matches;
  let p = null, sel = 0, texto = null, t = 0, andando = false, pps = 60, calidad = 1, exportando = false, cancelar = false, sinGuardar = false;

  const lookNuevo = () => a.lookNuevo();
  const nuevoClip = m => ({ id: V.id(), medio: m.id, desde: 0, hasta: m.tipo === 'foto' ? 3 : m.dura, vel: 1, vol: 100, trans: { tipo: 'corte', dura: .6 }, look: lookNuevo() });
  const clip = () => p.clips[sel], medio = c => medios.get(c.medio), fin = () => V.total(p);
  const reloj = s => { s = Math.max(0, s); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor(s * 10 % 10)}`; };

  /* ---------- Reproductor ---------- */
  const reps = new Map(); let ac = null, musica = null;
  function contexto() { if (!ac) { const C = window.AudioContext || window.webkitAudioContext; ac = new C(); } if (ac.state !== 'running') ac.resume().catch(() => {}); return ac; }
  function rep(c) {
    const m = medio(c); if (m.tipo === 'foto') return null;
    let r = reps.get(c.id); if (!r) { r = { el: V.elemento(m.url), gan: null }; r.el.currentTime = c.desde; reps.set(c.id, r); }
    if (ac && !r.gan) { r.gan = ac.createGain(); ac.createMediaElementSource(r.el).connect(r.gan).connect(ac.destination); }
    return r;
  }
  function soltar(k) { const r = reps.get(k); if (!r) return; r.el.pause(); r.el.removeAttribute('src'); r.el.load(); r.gan?.disconnect(); reps.delete(k); }
  // Deja abiertos solo los videos cercanos: los celulares aguantan pocos a la vez
  function podar(vivos) { for (const k of [...reps.keys()]) if (!vivos.has(k)) soltar(k); }

  const fuente = s => { const m = medio(s.c); return m.tipo === 'foto' ? m.fuente : rep(s.c).el; };
  const lista = s => { const m = medio(s.c); return m.tipo === 'foto' || (rep(s.c).el.readyState >= 2 && !rep(s.c).el.seeking); };

  function medirVista() {
    const v = $('visor'), [w, h] = V.tamano(p, medios, 1000), W = v.clientWidth - 8, H = v.clientHeight - 8, e = Math.min(W / w, H / h), marco = $('marco');
    marco.style.width = Math.round(w * e) + 'px'; marco.style.height = Math.round(h * e) + 'px';
    const lado = Math.min(tactil ? 1080 : 1440, Math.max(w, h) * e * Math.min(2, devicePixelRatio || 1)) * (andando ? calidad : 1), [x, y] = V.tamano(p, medios, Math.max(240, lado));
    if (salida.width !== x || salida.height !== y) { salida.width = x; salida.height = y; }
  }
  function pintar() { medirVista(); V.componer(g, salida.width, salida.height, t, p, fuente, a.graduar, a.medir); if (a.pestana() === 'texto') marcarTexto(); }
  function marcarTexto() {
    const x = p.textos.find(x => x.id === texto); if (!x?.caja || t < x.desde || t >= x.hasta) return;
    const W = salida.width, H = salida.height, [l, y, w, h] = x.caja, q = W * .012;
    g.save(); g.strokeStyle = '#ff8a47'; g.lineWidth = Math.max(1.5, W / 420); g.setLineDash([W / 90, W / 120]); g.strokeRect(l * W - q, y * H - q, w * W + q * 2, h * H + q * 2); g.restore();
  }

  // En pausa: busca el cuadro exacto. Si llegan varios pedidos seguidos, solo atiende el último
  let buscando = false, otro = false;
  async function quieto() {
    if (!p || andando || exportando) return; if (buscando) { otro = true; return; } buscando = true;
    do {
      otro = false; const l = V.activos(p, t), vivos = new Set(l.map(s => s.c.id));
      try { await Promise.all(l.map(s => { const r = rep(s.c); if (!r) return; r.el.pause(); return (r.el.readyState >= 1 ? Promise.resolve() : new Promise(si => r.el.addEventListener('loadedmetadata', si, { once: true }))).then(() => V.irA(r.el, V.enFuente(s, t))); })); } catch { /* se pinta lo que haya */ }
      if (!p || andando || exportando) break;
      if (l.every(lista)) pintar(); podar(vivos);
    } while (otro);
    buscando = false;
  }

  let antes = 0, espera = 0, medias = [];
  function cuadro(ahora) {
    if (!andando) return; const dt = Math.min(.1, (ahora - antes) / 1000); antes = ahora;
    const T = V.tramos(p), l = V.activos(p, t), jefe = l[0], r = rep(jefe.c); let nuevo = t;
    if (!r || r.el.ended) nuevo = t + dt;
    else if (!r.el.paused && r.el.readyState >= 3 && !r.el.seeking) { const x = jefe.ini + (r.el.currentTime - jefe.c.desde) / jefe.c.vel; nuevo = Math.abs(x - t) < .6 ? Math.max(t, x) : t + dt; espera = 0; }
    else if ((espera += dt) > 3) nuevo = t + dt;
    t = nuevo;
    if (t >= fin() - .01) { t = Math.max(0, fin() - .001); parar(); a.alTiempo?.(); return; }
    const ahoraActivos = V.activos(p, t), vivos = new Set(ahoraActivos.map(s => s.c.id)), sig = T[ahoraActivos.at(-1).i + 1];
    ahoraActivos.forEach((s, k) => {
      const q = rep(s.c); if (!q) return; const x = V.enFuente(s, t);
      if (q.el.playbackRate !== s.c.vel) q.el.playbackRate = s.c.vel;
      if (q.el.paused && !q.el.ended) { if (Math.abs(q.el.currentTime - x) > .12) q.el.currentTime = x; q.el.play().catch(() => {}); }
      else if (k && Math.abs(q.el.currentTime - x) > .35 && !q.el.seeking) q.el.currentTime = x;
      const otroS = ahoraActivos.length > 1, m = otroS ? V.lim((t - ahoraActivos[1].ini) / Math.max(.01, ahoraActivos[0].fin - ahoraActivos[1].ini), 0, 1) : 1;
      if (q.gan) q.gan.gain.value = s.c.vol / 100 * (otroS ? (k ? m : 1 - m) : 1);
    });
    for (const [k, q] of reps) if (!vivos.has(k) && !q.el.paused) q.el.pause();
    if (sig && sig.ini - t < 4) { rep(sig.c); vivos.add(sig.c.id); } podar(vivos);
    sonarMusica();
    if (ahoraActivos.every(lista)) {
      const i = performance.now(); pintar(); medias.push(performance.now() - i);
      // Si el equipo no alcanza, baja la resolución de la vista previa (el archivo final no cambia)
      if (medias.length > 24) { const m = medias.reduce((x, y) => x + y) / medias.length; medias = []; if (m > 24 && calidad > .4) calidad *= .8; }
    }
    ponerAguja(); requestAnimationFrame(cuadro);
  }
  function sonarMusica() {
    const m = p.musica && medios.get(p.musica.medio); if (!m) return;
    if (!musica || musica.m !== m) { musica = { m, gan: ac.createGain() }; m.nodo ??= ac.createMediaElementSource(m.el); m.nodo.disconnect(); m.nodo.connect(musica.gan).connect(ac.destination); }
    const x = p.musica.desde + t, queda = fin() - t; musica.gan.gain.value = p.musica.vol / 100 * Math.min(1, queda / 1.2);
    if (x >= m.dura) { m.el.pause(); return; }
    if (m.el.paused) { m.el.currentTime = x; m.el.play().catch(() => {}); } else if (Math.abs(m.el.currentTime - x) > .3 && !m.el.seeking) m.el.currentTime = x;
  }
  function andar() {
    if (!p || andando || exportando) return; contexto(); if (t >= fin() - .05) t = 0;
    andando = true; antes = performance.now(); espera = 0; medias = []; linea.classList.add('andando'); $('andar').setAttribute('aria-label', 'Pausar'); requestAnimationFrame(cuadro);
  }
  function parar() {
    if (!andando) return; andando = false; linea.classList.remove('andando'); $('andar').setAttribute('aria-label', 'Reproducir');
    for (const r of reps.values()) r.el.pause(); if (musica) musica.m.el.pause(); ponerAguja(); elegirPorTiempo(); quieto();
  }

  /* ---------- Línea de tiempo ---------- */
  let propio = 0;
  function ponerAguja() { propio = t * pps; rollo.scrollLeft = propio; $('ahora').textContent = reloj(t); $('todo').textContent = reloj(fin()); }
  rollo.addEventListener('scroll', () => { if (!p || Math.abs(rollo.scrollLeft - propio) < 1.5) return; if (andando) return; propio = rollo.scrollLeft; t = V.lim(rollo.scrollLeft / pps, 0, fin()); $('ahora').textContent = reloj(t); quieto(); }, { passive: true });
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) rollo.addEventListener(ev, () => andando && parar(), { passive: true });
  rollo.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); acercar(Math.exp(-e.deltaY * .01)); }
    else if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); rollo.scrollLeft += e.deltaY; }
  }, { passive: false });
  let relojSel; rollo.addEventListener('scroll', () => { clearTimeout(relojSel); relojSel = setTimeout(() => p && !andando && !arrastrando && elegirPorTiempo(), 160); }, { passive: true });
  // Con el mouse, arrastrar un espacio vacío también mueve la línea
  rollo.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button || e.target.closest('.clip, .bloque, button')) return; const x = e.clientX, s = rollo.scrollLeft, m = q => (rollo.scrollLeft = s - (q.clientX - x)); addEventListener('pointermove', m); addEventListener('pointerup', () => removeEventListener('pointermove', m), { once: true }); });

  function acercar(k) { pps = V.lim(pps * k, 8, 400); dibujarLinea(); ponerAguja(); }
  function elegirPorTiempo() { const s = V.activos(p, t).at(-1); if (s && s.i !== sel) elegir(s.i); }
  function elegir(i, mover) {
    sel = V.lim(i, 0, p.clips.length - 1); a.usarLook(clip().look, medio(clip()));
    if (mover) { const s = V.tramos(p)[sel]; if (t < s.ini || t >= s.fin) { t = s.ini + s.encima * 0 + .001 + (sel ? V.tramos(p)[sel - 1].encima : 0); ponerAguja(); quieto(); } }
    marcar(); a.mostrar();
  }
  function marcar() { cinta.querySelectorAll('.clip').forEach((e, i) => e.classList.toggle('elegido', i === sel)); $('textos').querySelectorAll('.bloque').forEach(e => e.classList.toggle('elegido', e.dataset.id === texto)); }

  let arrastrando = false;
  function dibujarLinea() {
    const T = V.tramos(p), ancho = fin() * pps; $('carriles').style.width = Math.max(1, ancho) + 'px';
    cinta.replaceChildren(...T.map(s => {
      const m = medio(s.c), w = Math.max(6, s.d * pps - 2), c = crear('canvas', { width: Math.min(3000, Math.round(w)), height: 56 }), q = c.getContext('2d');
      const lado = 56 * V.lim(m.ancho / m.alto, .5, 1.8), k = w / c.width;
      if (m.tira.length) for (let x = 0; x < c.width; x += lado / k) { const tt = s.c.desde + (x + lado / k / 2) / c.width * (s.c.hasta - s.c.desde), f = m.tira.reduce((u, z) => Math.abs(z.t - tt) < Math.abs(u.t - tt) ? z : u).c, e = Math.max(lado / f.width, 56 / f.height); q.save(); q.beginPath(); q.rect(x, 0, lado / k, 56); q.clip(); q.drawImage(f, x + (lado - f.width * e) / 2 / k, (56 - f.height * e) / 2, f.width * e / k, f.height * e); q.restore(); }
      const e = crear('div', { className: 'clip' }, c); e.style.left = s.ini * pps + 1 + 'px'; e.style.width = w + 'px'; e.dataset.i = s.i; e.tabIndex = 0; e.setAttribute('role', 'button'); e.setAttribute('aria-label', `Clip ${s.i + 1}, ${reloj(s.d)}`);
      if (s.c.vel !== 1) e.append(crear('span', { className: 'marca-clip', textContent: s.c.vel.toFixed(2).replace(/0$/, '').replace('.', ',') + '×' }));
      for (const l of ['izq', 'der']) { const h = crear('span', { className: 'tope ' + l }); e.append(h); recortar(h, s.i, l); }
      e.addEventListener('keydown', k => { if (k.key === 'Enter') { elegir(s.i, true); } }); levantarClip(e, s.i); return e;
    }));
    // Un botón entre clips para la transición
    for (const s of T.slice(0, -1)) { const b = crear('button', { type: 'button', className: 'union' + (s.c.trans.tipo === 'corte' ? '' : ' puesta') }); b.style.left = s.fin * pps - s.encima * pps / 2 + 'px'; b.setAttribute('aria-label', `Transición después del clip ${s.i + 1}`); b.addEventListener('click', () => { sel = s.i; elegir(s.i); a.irA('clip'); requestAnimationFrame(() => $('transicion')?.scrollIntoView({ block: 'start', behavior: 'smooth' })); }); cinta.append(b); }
    $('textos').replaceChildren(...p.textos.map(x => {
      const b = crear('div', { className: 'bloque' }, crear('span', { textContent: x.texto || 'Texto' })); b.dataset.id = x.id; b.style.left = x.desde * pps + 'px'; b.style.width = Math.max(18, (x.hasta - x.desde) * pps - 2) + 'px'; b.tabIndex = 0; b.setAttribute('role', 'button');
      for (const l of ['izq', 'der']) b.append(crear('span', { className: 'tope ' + l })); moverTexto(b, x); return b;
    }));
    $('textos').hidden = !p.textos.length;
    const z = $('pistaMusica'); z.hidden = !p.musica; if (p.musica) { const m = medios.get(p.musica.medio), b = crear('div', { className: 'bloque sonido' }, crear('span', { textContent: m.nombre })); b.style.width = Math.max(18, Math.min(fin(), m.dura - p.musica.desde) * pps - 2) + 'px'; b.addEventListener('click', () => a.irA('audio')); z.replaceChildren(b); }
    const r = $('regla'), paso = [.5, 1, 2, 5, 10, 30, 60, 120].find(x => x * pps >= 56) || 300; r.replaceChildren(); for (let x = 0; x <= fin() + .01 && r.children.length < 400; x += paso) { const e = crear('span', { textContent: x % 60 || !x ? `${x}s` : `${x / 60}m` }); e.style.left = x * pps + 'px'; r.append(e); }
    marcar(); $('todo').textContent = reloj(fin());
  }

  function recortar(h, i, l) {
    h.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); if (i !== sel) elegir(i); arrastrando = true; const c = p.clips[i], m = medio(c), x0 = e.clientX, d0 = c.desde, h0 = c.hasta, min = .1 * c.vel; h.setPointerCapture(e.pointerId);
      const mover = q => {
        const d = (q.clientX - x0) / pps * c.vel;
        if (l === 'der') c.hasta = V.lim(h0 + d, c.desde + min, m.tipo === 'foto' ? 60 : m.dura); else if (m.tipo === 'foto') c.hasta = V.lim(h0 - d, min, 60); else c.desde = V.lim(d0 + d, 0, c.hasta - min);
        const s = V.tramos(p)[i], e = h.closest('.clip'); e.style.width = Math.max(6, s.d * pps - 2) + 'px'; if (l === 'izq') e.style.left = s.ini * pps + 1 + (s.c.desde - d0) / c.vel * pps + 'px';
        t = l === 'der' ? s.fin - s.encima - .02 : s.ini + .001; $('ahora').textContent = reloj(s.d); quieto();
      };
      const fuera = () => { h.removeEventListener('pointermove', mover); arrastrando = false; dibujarLinea(); ponerAguja(); cambio(); };
      h.addEventListener('pointermove', mover); h.addEventListener('pointerup', fuera, { once: true }); h.addEventListener('pointercancel', fuera, { once: true });
    });
  }

  // Mantener presionado levanta el clip para cambiarlo de lugar
  function levantarClip(e, i) {
    let x0, tm, arriba = false, hasta = i, movio = false;
    e.addEventListener('pointerdown', ev => {
      if (ev.button || ev.target.closest('.tope')) return; x0 = ev.clientX; movio = false; hasta = i;
      tm = setTimeout(() => { if (p.clips.length < 2) return; arriba = arrastrando = true; e.classList.add('levantado'); cinta.classList.add('ordenando'); try { e.setPointerCapture(ev.pointerId); } catch { /* ya soltó */ } navigator.vibrate?.(12); }, 280);
      const T = V.tramos(p), s0 = rollo.scrollLeft;
      const mover = q => {
        const dx = q.clientX - x0; if (Math.abs(dx) > 7 && !arriba) { clearTimeout(tm); movio = true; if (q.pointerType === 'mouse') rollo.scrollLeft = s0 - dx; return; } if (!arriba) return;
        e.style.transform = `translate(${dx}px,-6px) scale(1.04)`; const cx = T[i].ini * pps + T[i].d * pps / 2 + dx; hasta = i;
        T.forEach((s, k) => { const m = (s.ini + s.d / 2) * pps; if (k < i && cx < m) hasta = Math.min(hasta, k); if (k > i && cx > m) hasta = Math.max(hasta, k); });
        cinta.querySelectorAll('.clip').forEach((o, k) => { if (o !== e) o.style.transform = k > i && k <= hasta ? `translateX(${-T[i].d * pps}px)` : k < i && k >= hasta ? `translateX(${T[i].d * pps}px)` : ''; });
      };
      const fuera = () => {
        clearTimeout(tm); removeEventListener('pointermove', mover); removeEventListener('pointerup', fuera); removeEventListener('pointercancel', fuera);
        if (arriba) { arriba = arrastrando = false; cinta.classList.remove('ordenando'); if (hasta !== i) { p.clips.splice(hasta, 0, ...p.clips.splice(i, 1)); sel = hasta; } dibujarLinea(); elegir(sel, true); if (hasta !== i) cambio(); quieto(); }
        else if (!movio) elegir(i, true);
      };
      addEventListener('pointermove', mover); addEventListener('pointerup', fuera); addEventListener('pointercancel', fuera);
    });
    e.addEventListener('touchmove', q => { if (arriba) q.preventDefault(); }, { passive: false }); e.addEventListener('contextmenu', q => q.preventDefault());
  }

  function moverTexto(b, x) {
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); if (andando) parar(); const lado = e.target.classList.contains('izq') ? 'izq' : e.target.classList.contains('der') ? 'der' : 'todo', x0 = e.clientX, d0 = x.desde, h0 = x.hasta; let movio = false; arrastrando = true; b.setPointerCapture(e.pointerId);
      const mover = q => { const d = (q.clientX - x0) / pps; if (Math.abs(q.clientX - x0) > 3) movio = true; if (!movio) return; if (lado === 'izq') x.desde = V.lim(d0 + d, 0, x.hasta - .2); else if (lado === 'der') x.hasta = Math.max(x.desde + .2, h0 + d); else { x.desde = Math.max(0, d0 + d); x.hasta = x.desde + h0 - d0; } b.style.left = x.desde * pps + 'px'; b.style.width = Math.max(18, (x.hasta - x.desde) * pps - 2) + 'px'; quieto(); };
      const fuera = () => { b.removeEventListener('pointermove', mover); arrastrando = false; texto = x.id; if (movio) cambio(); else if (t < x.desde || t >= x.hasta) { t = Math.min(fin(), x.desde + Math.min(.6, (x.hasta - x.desde) / 2)); ponerAguja(); } marcar(); a.irA('texto'); quieto(); };
      b.addEventListener('pointermove', mover); b.addEventListener('pointerup', fuera, { once: true }); b.addEventListener('pointercancel', fuera, { once: true });
    });
  }

  /* ---------- Acciones ---------- */
  function cambio() { sinGuardar = true; a.anotar(); }
  function rehacer(i = sel, mover = true) { dibujarLinea(); t = V.lim(t, 0, Math.max(0, fin() - .001)); ponerAguja(); elegir(i, mover); quieto(); }
  function dividir() {
    if (andando) parar(); const s = V.activos(p, t).at(-1), c = s.c, x = V.enFuente(s, t); if (x - c.desde < .1 * c.vel || c.hasta - x < .1 * c.vel) return avisar('Mueve la línea a un punto dentro del clip para dividirlo.');
    const n = structuredClone(c); n.id = V.id(); n.desde = medio(c).tipo === 'foto' ? 0 : x; if (medio(c).tipo === 'foto') { n.hasta = c.hasta - x; } c.hasta = x; c.trans = { tipo: 'corte', dura: .6 };
    p.clips.splice(s.i + 1, 0, n); rehacer(s.i + 1, false); cambio();
  }
  function duplicar() { const n = structuredClone(clip()); n.id = V.id(); p.clips.splice(sel + 1, 0, n); rehacer(sel + 1); cambio(); }
  async function borrarClip() {
    if (p.clips.length < 2) return avisar('Es el único clip. Para empezar de nuevo, toca Abrir.');
    const e = cinta.querySelectorAll('.clip')[sel]; soltar(clip().id); p.clips.splice(sel, 1); await animar(e, [{ transform: 'none', opacity: 1 }, { transform: 'scaleX(0)', opacity: 0 }], { duration: 220 }); rehacer(Math.min(sel, p.clips.length - 1)); cambio();
    avisar('Clip borrado.', { accion: 'Deshacer', alTocar: () => a.deshacer() });
  }
  function mover(d) { const j = sel + d; if (!p.clips[j]) return; [p.clips[sel], p.clips[j]] = [p.clips[j], p.clips[sel]]; rehacer(j); cambio(); }

  async function traer(archivos) {
    const nuevos = []; let aviso, ultimo = '';
    for (const f of archivos) {
      try {
        const m = await V.abrirMedio(f, (x, k) => { const s = x + (k > 0 ? ` ${Math.round(k * 100)} %` : '…'); if (s === ultimo) return; ultimo = s; if (!aviso || aviso.cerrado) aviso = avisar(s, { fijo: true }); aviso.firstChild.textContent = s; });
        medios.set(m.id, m); nuevos.push(m);
      } catch (e) { console.warn('Revela: no se abrió', f.name, e); avisar(navigator.onLine ? `No se pudo abrir ${f.name || 'el archivo'}. Puede estar dañado o tener un formato protegido.` : 'Ese formato necesita internet la primera vez.'); }
    }
    aviso?.cerrar(); return nuevos;
  }
  async function empezar(archivos) {
    const l = await traer(archivos.filter(f => !V.esAudio(f))); if (!l.length) return false;
    parar(); for (const k of [...reps.keys()]) soltar(k);
    p = { clips: l.map(nuevoClip), textos: [], musica: null, formato: 'original', fondo: 'negro' }; sel = 0; t = 0; texto = null; calidad = 1; sinGuardar = false;
    pps = V.lim((rollo.clientWidth || innerWidth) * .8 / Math.max(1, fin()), 12, 90);
    linea.hidden = false; salida.hidden = false; $('lienzo').hidden = true; a.alEmpezar(clip().look, medio(clip())); rehacer(0); cambio(); sinGuardar = false;
    for (const m of l) V.hacerTira(m, () => p && dibujarSiQuieto()); return true;
  }
  let relojTira; function dibujarSiQuieto() { clearTimeout(relojTira); relojTira = setTimeout(() => p && !arrastrando && dibujarLinea(), 120); }
  async function agregar(archivos) {
    const son = archivos.find(V.esAudio); if (son) await ponerMusica(son);
    const l = await traer(archivos.filter(f => !V.esAudio(f))); if (!l.length) return;
    const look = clip().look, n = l.map(m => { const c = nuevoClip(m); Object.assign(c.look, { preset: look.preset, fuerza: look.fuerza, v: { ...look.v } }); return c; });
    p.clips.splice(sel + 1, 0, ...n); rehacer(sel + 1); cambio(); for (const m of l) V.hacerTira(m, dibujarSiQuieto);
  }
  async function ponerMusica(f) {
    try { const m = await V.abrirAudio(f); medios.set(m.id, m); if (musica) musica.m.el.pause(); musica = null; p.musica = { medio: m.id, vol: 80, desde: 0 }; dibujarLinea(); cambio(); a.irA('audio'); a.mostrar(); }
    catch { avisar('No se pudo abrir ese audio. Prueba con MP3, M4A o WAV.'); }
  }
  function salir() { parar(); for (const k of [...reps.keys()]) soltar(k); if (musica) musica.m.el.pause(); musica = null; for (const m of medios.values()) if (m.url) URL.revokeObjectURL(m.url); medios.clear(); p = null; linea.hidden = true; salida.hidden = true; $('lienzo').hidden = false; sinGuardar = false; }

  /* ---------- Pestañas ---------- */
  const opciones = (l, actual, poner, id) => { const o = crear('div', { className: 'opciones', id: id || '' }); for (const [k, x] of l) { const b = boton(x, () => { poner(k); for (const z of o.children) z.setAttribute('aria-pressed', z === b); }); b.setAttribute('aria-pressed', k === actual); o.append(b); } return o; };
  const VISTAS = {
    clip() {
      const c = clip(), m = medio(c), r = [fila(boton('Dividir', dividir), boton('Duplicar', duplicar), boton('Borrar', borrarClip), ...(p.clips.length > 1 ? [boton('Mover antes', () => mover(-1)), boton('Mover después', () => mover(1))] : []))];
      const re = () => { dibujarLinea(); t = V.lim(t, 0, fin() - .001); ponerAguja(); };
      if (m.tipo === 'foto') r.push(deslizador({ k: 'duraFoto', t: 'Duración en segundos', min: .3, max: 20, paso: .1, leer: () => c.hasta, poner: x => { c.hasta = x; re(); }, base: 3 }));
      else r.push(deslizador({ k: 'vel', t: 'Velocidad', min: .25, max: 4, paso: .05, leer: () => c.vel, poner: x => { c.vel = x; re(); }, base: 1 }), deslizador({ k: 'vol', t: 'Volumen del clip', min: 0, max: 200, leer: () => c.vol, poner: x => (c.vol = x), base: 100 }));
      if (p.clips[sel + 1]) {
        r.push(crear('div', { id: 'transicion' }, titulo('Transición al siguiente clip'), opciones(V.TRANSICIONES, c.trans.tipo, k => { c.trans.tipo = k; re(); cambio(); a.mostrar(); if (k !== 'corte') probarUnion(); })));
        if (c.trans.tipo !== 'corte') r.push(deslizador({ k: 'dura', t: 'Duración de la transición', min: .2, max: 2, paso: .1, leer: () => c.trans.dura, poner: x => { c.trans.dura = x; re(); }, base: .6 }));
        if (p.clips.length > 2) r.push(fila(boton('Usar esta transición en todos', () => { p.clips.forEach(x => (x.trans = { ...c.trans })); re(); cambio(); avisar('La transición quedó en todos los clips.'); })));
      }
      r.push(titulo('Formato del video'), opciones(V.FORMATOS, p.formato, k => { p.formato = k; cambio(); quieto(); }), titulo('Si el clip no llena el cuadro'), opciones(V.FONDOS, p.fondo, k => { p.fondo = k; cambio(); quieto(); }));
      return r;
    },
    texto() {
      const x = p.textos.find(x => x.id === texto), r = [fila(boton('Agregar texto', () => { const n = { id: V.id(), texto: 'Tu texto', x: .5, y: .78, tam: 40, estilo: 'titulo', anima: 'descifra', color: null, desde: t, hasta: Math.max(t + .5, Math.min(fin(), t + 3)) }; if (t > fin() - .6) n.desde = Math.max(0, fin() - 2); p.textos.push(n); texto = n.id; dibujarLinea(); cambio(); a.mostrar(); t = Math.min(n.hasta - .01, n.desde + .7); ponerAguja(); quieto(); const e = $('campoTexto'); e?.focus(); e?.select(); }), ...(x ? [boton('Borrar texto', () => { p.textos = p.textos.filter(y => y !== x); texto = null; dibujarLinea(); cambio(); a.mostrar(); quieto(); })] : []))];
      if (!x) { r.push(crear('p', { className: 'nota', textContent: p.textos.length ? 'Toca un texto en la línea de tiempo para editarlo.' : 'El texto se agrega donde está la línea.' })); return r; }
      const e = crear('textarea', { id: 'campoTexto', rows: 2, maxLength: 200, value: x.texto }); e.setAttribute('aria-label', 'Texto'); e.addEventListener('input', () => { x.texto = e.value; quieto(); }); e.addEventListener('change', () => { dibujarLinea(); cambio(); });
      const col = crear('input', { type: 'color', id: 'colorTexto', value: x.color || V.ESTILOS[x.estilo].color }); col.addEventListener('input', () => { x.color = col.value; quieto(); }); col.addEventListener('change', cambio);
      r.push(e, titulo('Estilo'), opciones(Object.entries(V.ESTILOS).map(([k, s]) => [k, s.t]), x.estilo, k => { x.estilo = k; x.color = null; col.value = V.ESTILOS[k].color; cambio(); quieto(); }), titulo('Animación'), opciones(V.ANIMACIONES, x.anima, k => { x.anima = k; cambio(); t = x.desde; ponerAguja(); andar(); setTimeout(() => andando && parar(), 1300); }),
        deslizador({ k: 'tam', t: 'Tamaño', min: 5, max: 100, leer: () => x.tam, poner: v => (x.tam = v), base: 40 }), crear('label', { className: 'color' }, 'Color', col), crear('p', { className: 'nota', textContent: 'Arrastra el texto sobre el video para moverlo.' }));
      return r;
    },
    audio() {
      const m = p.musica && medios.get(p.musica.medio), r = [];
      if (m) r.push(titulo('Música: ' + m.nombre), deslizador({ k: 'volMusica', t: 'Volumen de la música', min: 0, max: 200, leer: () => p.musica.vol, poner: x => (p.musica.vol = x), base: 80 }), deslizador({ k: 'desdeMusica', t: 'Empieza en el segundo', min: 0, max: Math.max(1, Math.floor(m.dura - 1)), leer: () => p.musica.desde, poner: x => { p.musica.desde = x; dibujarLinea(); }, base: 0 }), fila(boton('Cambiar música', () => $('archivoAudio').click()), boton('Quitar música', () => { if (musica) musica.m.el.pause(); musica = null; p.musica = null; dibujarLinea(); cambio(); a.mostrar(); })));
      else r.push(fila(boton('Agregar música', () => $('archivoAudio').click())), crear('p', { className: 'nota', textContent: 'MP3, M4A, WAV, FLAC u OGG. Al final baja sola.' }));
      r.push(titulo('Sonido de los clips'), fila(boton('Silenciar todos', () => { p.clips.forEach(c => (c.vol = 0)); cambio(); avisar('Los clips quedaron sin sonido.'); }), boton('Volver a activar', () => { p.clips.forEach(c => (c.vol = 100)); cambio(); avisar('Los clips tienen sonido otra vez.'); })));
      return r;
    }
  };
  function probarUnion() { const s = V.tramos(p)[sel]; t = Math.max(0, s.fin - s.encima - .7); ponerAguja(); andar(); setTimeout(() => andando && parar(), (s.encima + 1.3) * 1000); }

  // Mover el texto con el dedo sobre el video
  function arrastrarTexto(e) {
    const r = salida.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, q = [...p.textos].reverse().find(z => t >= z.desde && t < z.hasta && z.caja && x > z.caja[0] - .04 && x < z.caja[0] + z.caja[2] + .04 && y > z.caja[1] - .03 && y < z.caja[1] + z.caja[3] + .03); if (!q) return false;
    if (texto !== q.id) { texto = q.id; marcar(); a.mostrar(); } const dx = q.x - x, dy = q.y - y;
    const mover = z => { q.x = V.lim((z.clientX - r.left) / r.width + dx, 0, 1); q.y = V.lim((z.clientY - r.top) / r.height + dy, 0, 1); if (Math.abs(q.x - .5) < .015) q.x = .5; quieto(); };
    addEventListener('pointermove', mover); addEventListener('pointerup', () => { removeEventListener('pointermove', mover); cambio(); }, { once: true }); return true;
  }

  /* ---------- Exportar ---------- */
  async function exportar(op) {
    parar(); exportando = true; cancelar = false; for (const k of [...reps.keys()]) soltar(k); let traba; try { window.RevelaAndroid?.despierta(true); traba = await navigator.wakeLock?.request('screen'); } catch { /* sin permiso */ }
    try { const r = await V.exportar(p, medios, { ...op, graduar: a.graduar, medir: a.medir, cancelado: () => cancelar }); if (r) sinGuardar = false; return r; }
    finally { exportando = false; window.RevelaAndroid?.despierta(false); traba?.release?.().catch(() => {}); a.liberar(); quieto(); }
  }

  $('andar').addEventListener('click', () => andando ? parar() : andar()); $('partir').addEventListener('click', dividir); $('sumar').addEventListener('click', () => $('archivoSumar').click());
  $('menos').addEventListener('click', () => acercar(1 / 1.5)); $('mas').addEventListener('click', () => acercar(1.5));
  $('archivoSumar').addEventListener('change', e => { agregar([...e.target.files]); e.target.value = ''; }); $('archivoAudio').addEventListener('change', e => { if (e.target.files[0]) ponerMusica(e.target.files[0]); e.target.value = ''; });
  addEventListener('keydown', e => {
    if (!p || document.querySelector('dialog[open]') || e.target.matches('input:not([type=range]), textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' && !e.target.matches('button, [role=button]')) { e.preventDefault(); andando ? parar() : andar(); } else if (e.key.toLowerCase() === 's') dividir(); else if (e.key === 'Delete' || (e.key === 'Backspace' && !e.target.matches('input'))) borrarClip();
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.matches('input, [role=tab]')) { e.preventDefault(); if (andando) parar(); t = V.lim(t + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30), 0, fin() - .001); ponerAguja(); quieto(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && andando) parar(); });
  addEventListener('beforeunload', e => { if (sinGuardar || exportando) { e.preventDefault(); e.returnValue = ''; } });

  return {
    get activo() { return !!p; }, get ocupado() { return exportando; }, get sucio() { return sinGuardar; }, get proyecto() { return p; }, VISTAS, lienzo: salida, medios,
    empezar, agregar, salir, parar, exportar, arrastrarTexto, pintar: () => { if (!p) return; if (andando) return; quieto(); }, cancelar: () => (cancelar = true),
    aTodos() { const l = clip().look; p.clips.forEach(c => { if (c.look !== l) Object.assign(c.look, { preset: l.preset, fuerza: l.fuerza, v: { ...l.v } }); }); cambio(); avisar('El look quedó en todos los clips.'); },
    cuadro34() { p.formato = '0.5625'; p.fondo = 'negro'; p.clips.forEach(c => Object.assign(c.look.geo, { razon: '0.75', cx: .5, cy: .5 })); cambio(); a.mostrar(); quieto(); },
    foto: () => { const s = V.tramos(p)[sel]; return s && lista(s) ? fuente(s) : medio(clip()).tira[0]?.c; },
    guardar: () => ({ p: structuredClone(p), sel, texto }),
    restaurar(o) { parar(); p = structuredClone(o.p); sel = o.sel; texto = o.texto; for (const k of [...reps.keys()]) if (!p.clips.some(c => c.id === k)) soltar(k); rehacer(sel, false); },
    medidaFinal: lado => V.tamano(p, medios, lado), dura: fin, nombre: () => medio(p.clips[0]).nombre.replace(/\.[^.]+$/, ''), ladoFuente: () => Math.max(...p.clips.map(c => Math.max(medio(c).ancho, medio(c).alto)))
  };
};
