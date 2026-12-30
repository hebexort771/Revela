/* Transiciones de Revela. Todas respetan "reducir movimiento" del sistema. */
(function () {
  'use strict';
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const SALIDA = 'cubic-bezier(.2,.8,.2,1)';
  const animar = (e, cuadros, op) => e.animate(cuadros, { easing: SALIDA, fill: 'none', ...op, duration: quieto.matches ? 1 : op.duration }).finished.catch(() => {});

  // 1. El tema cambia con un círculo que crece desde el botón
  function cambiarTema(boton, aplicar) {
    if (!document.startViewTransition || quieto.matches) return aplicar();
    const r = boton.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const radio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(aplicar).ready.then(() => document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radio}px at ${x}px ${y}px)`] },
      { duration: 620, easing: 'cubic-bezier(.5,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  }

  // 2. Números que ruedan como un odómetro
  function odometro(clase = '') {
    const caja = document.createElement('span'); caja.className = 'odometro ' + clase; caja.setAttribute('aria-hidden', 'true');
    caja.ver = t => {
      const l = [...String(t)];
      while (caja.children.length > l.length) caja.firstChild.remove();
      while (caja.children.length < l.length) caja.prepend(document.createElement('span'));
      l.forEach((c, i) => {
        const h = caja.children[i], digito = /\d/.test(c);
        if (digito && h.className !== 'rueda') { h.className = 'rueda'; h.innerHTML = '<span>0<br>1<br>2<br>3<br>4<br>5<br>6<br>7<br>8<br>9</span>'; }
        if (digito) h.firstChild.style.transform = `translateY(${-10 * c}%)`;
        else { if (h.className) h.className = ''; if (h.textContent !== c) h.textContent = c; }
      });
    };
    return caja;
  }

  // 3. Texto que se descifra letra por letra
  const LETRAS = 'ABCDEFGHKLMNOPRSTUVXYZ0123456789#/%';
  function descifrar(e, texto, dura = 480) {
    cancelAnimationFrame(e.cuadro);
    if (quieto.matches) { e.textContent = texto; return; }
    const t0 = performance.now();
    const paso = t => {
      const n = Math.max(0, t - t0) / dura * texto.length;
      e.textContent = [...texto].map((c, i) => i < n || c === ' ' ? c : i < n + 5 ? LETRAS[Math.random() * LETRAS.length | 0] : '\u2007').join('');
      if (n < texto.length) e.cuadro = requestAnimationFrame(paso);
    };
    paso(t0);
  }

  // 4. Levantar una fila y moverla; las demás le hacen espacio
  function levantar(lista, selAsa, alOrdenar) {
    lista.addEventListener('pointerdown', ev => {
      const asa = ev.target.closest(selAsa); if (!asa || ev.button) return;
      ev.preventDefault();
      const filas = [...lista.children], fila = asa.closest('li'), desde = filas.indexOf(fila), alto = fila.offsetHeight + 8, y0 = ev.clientY, s0 = lista.parentElement.scrollTop;
      let hasta = desde;
      fila.classList.add('levantada'); lista.classList.add('ordenando'); asa.setPointerCapture(ev.pointerId);
      const mover = e => {
        const dy = e.clientY - y0 + lista.parentElement.scrollTop - s0; fila.style.transform = `translateY(${dy}px) scale(1.03)`;
        hasta = Math.min(filas.length - 1, Math.max(0, desde + Math.round(dy / alto)));
        filas.forEach((f, i) => { if (f !== fila) f.style.transform = i > desde && i <= hasta ? `translateY(${-alto}px)` : i < desde && i >= hasta ? `translateY(${alto}px)` : ''; });
      };
      const soltar = async () => {
        asa.removeEventListener('pointermove', mover); asa.removeEventListener('pointerup', soltar); asa.removeEventListener('pointercancel', soltar);
        const de = fila.style.transform || 'none'; fila.style.transform = `translateY(${(hasta - desde) * alto}px)`;
        await animar(fila, [{ transform: de }, { transform: fila.style.transform }], { duration: 220 });
        lista.classList.remove('ordenando'); fila.classList.remove('levantada'); filas.forEach(f => (f.style.transform = ''));
        if (hasta !== desde) alOrdenar(desde, hasta);
      };
      asa.addEventListener('pointermove', mover); asa.addEventListener('pointerup', soltar); asa.addEventListener('pointercancel', soltar);
    });
  }

  // 6. Avisos apilados
  function avisar(texto, { accion, alTocar, dura = 5200, fijo } = {}) {
    const zona = document.getElementById('avisos'), a = document.createElement('div'); a.className = 'aviso';
    const s = document.createElement('span'); s.textContent = texto; a.append(s);
    const cerrar = async () => {
      if (a.cerrado) return; a.cerrado = true; clearTimeout(a.reloj);
      await animar(a, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(24px) scale(.96)' }], { duration: 220 }); a.remove(); apilar();
    };
    for (const [t, f] of accion ? (Array.isArray(accion) ? accion : [[accion, alTocar]]) : []) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => { cerrar(); f?.(); }); a.append(b);
    }
    zona.append(a); apilar();
    if (!quieto.matches) a.animate([{ opacity: 0, translate: '0 40px' }, { opacity: 1, translate: '0 0' }], { duration: 380, easing: SALIDA });
    const contar = () => { if (!fijo) a.reloj = setTimeout(() => zona.matches(':hover, :focus-within') ? contar() : cerrar(), dura); };
    contar(); a.cerrar = cerrar; return a;
  }
  function apilar() {
    const l = [...document.getElementById('avisos').children].reverse();
    l.forEach((a, i) => { a.style.setProperty('--i', i); a.classList.toggle('oculto', i > 2); });
  }

  // 7. Deslizar una fila para ver sus acciones
  function deslizar(fila, frente, ancho) {
    let x0, y0, base = 0, x = 0, activo = false, movido = false;
    const botones = () => fila.querySelectorAll('.detras button');
    const poner = (v, suave) => { x = v; frente.style.transition = suave ? '' : 'none'; frente.style.transform = v ? `translateX(${v}px)` : ''; };
    fila.abrir = si => {
      if (si) for (const f of fila.parentElement.children) if (f !== fila) f.abrir?.(false);
      base = si ? -ancho : 0; poner(base, true); fila.classList.toggle('abierta', !!si); botones().forEach(b => (b.tabIndex = si ? 0 : -1));
    };
    frente.addEventListener('pointerdown', e => { if (e.button || e.target.closest('.asa, .mas')) return; x0 = e.clientX; y0 = e.clientY; activo = true; movido = false; });
    frente.addEventListener('pointermove', e => {
      if (!activo) return; const dx = e.clientX - x0;
      if (!movido) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - y0)) return; movido = true; frente.setPointerCapture(e.pointerId); }
      const v = base + dx; poner(v > 0 ? v * .15 : v < -ancho ? -ancho + (v + ancho) * .3 : v);
    });
    const fin = () => { if (!activo) return; activo = false; if (movido) fila.abrir(x < (base ? -ancho * .75 : -ancho * .3)); };
    frente.addEventListener('pointerup', fin); frente.addEventListener('pointercancel', fin);
    frente.addEventListener('click', e => { if (movido) { e.stopPropagation(); e.preventDefault(); movido = false; } }, true);
    fila.abrir(false);
  }

  // 9. Carrusel con profundidad: lo que está al centro queda adelante
  function profundidad(caja, { giro = 26, junta = 14, encoge = .1, alCentrar } = {}) {
    let ultimo = -1, pendiente = false;
    const pintar = () => {
      pendiente = false; const cx = caja.scrollLeft + caja.clientWidth / 2, h = [...caja.children]; let mejor = 0, dm = 1e9;
      const datos = h.map(e => [(e.offsetLeft + e.offsetWidth / 2 - cx) / e.offsetWidth]);
      h.forEach((e, i) => {
        const d = datos[i][0], a = Math.min(3, Math.abs(d)), s = Math.sign(d), t = Math.min(1, Math.abs(d));
        if (Math.abs(d) < dm) { dm = Math.abs(d); mejor = i; }
        e.style.transform = quieto.matches ? '' : `perspective(700px) translateX(${-s * a * junta}px) rotateY(${-s * t * giro}deg) scale(${1 - a * encoge})`;
        e.style.zIndex = 20 - Math.round(a * 4); e.style.opacity = 1 - Math.max(0, a - .5) * .22;
      });
      if (mejor !== ultimo) { ultimo = mejor; alCentrar?.(mejor); }
    };
    const pedir = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(pintar); } };
    caja.addEventListener('scroll', pedir, { passive: true }); new ResizeObserver(pedir).observe(caja);
    // Con el mouse se puede arrastrar
    let x0 = null, s0, arrastrado = false;
    caja.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !e.button) { x0 = e.clientX; s0 = caja.scrollLeft; arrastrado = false; } });
    addEventListener('pointermove', e => { if (x0 === null) return; if (Math.abs(e.clientX - x0) > 5) { arrastrado = true; caja.classList.add('arrastrando'); } if (arrastrado) caja.scrollLeft = s0 - (e.clientX - x0); });
    addEventListener('pointerup', () => { if (x0 === null) return; x0 = null; if (arrastrado) { caja.classList.remove('arrastrando'); ir(ultimo); } });
    caja.addEventListener('click', e => { if (arrastrado) { e.stopPropagation(); e.preventDefault(); arrastrado = false; } }, true);
    caja.addEventListener('dragstart', e => e.preventDefault());
    const ir = (i, suave = true) => { const e = caja.children[i]; if (e) caja.scrollTo({ left: e.offsetLeft + e.offsetWidth / 2 - caja.clientWidth / 2, behavior: suave && !quieto.matches ? 'smooth' : 'instant' }); };
    pintar(); return { ir, pintar: pedir };
  }

  // 10. Al borrar, la fila sale y las demás cierran el hueco
  async function colapsar(fila) {
    await animar(fila, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-60%)', opacity: 0 }], { duration: 220, fill: 'forwards' });
    await animar(fila, [{ height: fila.offsetHeight + 'px', marginBottom: '8px' }, { height: '0px', marginBottom: '0px' }], { duration: 260, fill: 'forwards' });
    fila.remove();
  }

  window.Efectos = { quieto, animar, cambiarTema, odometro, descifrar, levantar, avisar, deslizar, profundidad, colapsar };
})();
