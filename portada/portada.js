(function () {
  'use strict';

  /* ---------- Foto que se recorre al bajar ---------- */
  const tomas = [...document.querySelectorAll('.toma')], secciones = [...document.querySelectorAll('section')];
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const ANCHO = 1500, ALTO = 2000;
  // Punto de la foto en el centro de la pantalla y acercamiento, por sección
  const CAMARA = [[.47, .37, 1], [.66, .42, 1.12], [.41, .36, 1.35], [.68, .7, 1.08], [.5, .84, 1.15], [.66, .66, 1]];

  document.documentElement.classList.add('movil');
  const cargar = () => document.querySelectorAll('img[data-src]').forEach(i => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
  if (document.readyState === 'complete') cargar(); else addEventListener('load', cargar);

  const suave = t => t * t * (3 - 2 * t), limitar = (x, a, b) => Math.min(b, Math.max(a, x));
  let actual = null, andando = false;

  // Posición continua: 0 en el inicio, 1 cuando el segundo título llega abajo, etc.
  function avance() {
    const fin = secciones.map(s => s.offsetTop + s.offsetHeight - innerHeight), y = scrollY;
    for (let i = 1; i < fin.length; i++) if (y < fin[i]) return i - 1 + limitar((y - fin[i - 1]) / (fin[i] - fin[i - 1]), 0, 1);
    return fin.length - 1;
  }

  function colocar(p) {
    const i = Math.min(CAMARA.length - 2, Math.floor(p)), t = suave(p - i), a = quieto.matches ? CAMARA[0] : CAMARA[i], b = quieto.matches ? a : CAMARA[i + 1];
    const [fx, fy, z] = a.map((v, k) => v + (b[k] - v) * t);
    const W = tomas[0].clientWidth, H = tomas[0].clientHeight, e = Math.max(W / ANCHO, H / ALTO) * z;
    const x = limitar(W / 2 - fx * ANCHO * e, W - ANCHO * e, 0), y = limitar(H / 2 - fy * ALTO * e, H - ALTO * e, 0);
    tomas.forEach((n, k) => {
      const corte = k ? 100 - suave(limitar((p - k + .8) / .6, 0, 1)) * 100 : 0;
      n.style.visibility = corte >= 100 ? 'hidden' : '';
      if (k) n.style.clipPath = `inset(0 0 0 ${corte}%)`;
      n.firstElementChild.style.transform = `translate3d(${x}px,${y}px,0) scale(${e})`;
    });
  }

  function cuadro() {
    const meta = avance(); actual ??= meta;
    actual += (meta - actual) * (quieto.matches ? 1 : .12);
    if (Math.abs(meta - actual) < .0005) { actual = meta; andando = false; } else requestAnimationFrame(cuadro);
    colocar(actual);
  }
  const mover = () => { if (!andando) { andando = true; requestAnimationFrame(cuadro); } };
  addEventListener('scroll', mover, { passive: true }); addEventListener('resize', mover); document.fonts?.ready.then(mover); cuadro();

  /* ---------- Grano ---------- */
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 150; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); document.querySelector('.grano').style.backgroundImage = `url(${c.toDataURL()})`;

  /* ---------- Descargar ---------- */
  let instalar = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalar = e; });
  const esIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const aDatos = b => new Promise((si, no) => { const l = new FileReader(); l.onload = () => si(l.result); l.onerror = no; l.readAsDataURL(b); });

  // Junta la app publicada en un solo archivo que funciona sin internet
  async function armar() {
    const pedir = async r => { const x = await fetch(r, { cache: 'no-cache' }); if (!x.ok) throw new Error(r); return x; };
    const texto = async r => (await pedir(r)).text(), datos = async r => aDatos(await (await pedir(r)).blob());
    const [html, css, motor, presets, app, fuente, icono] = await Promise.all([
      texto('app/index.html'), texto('app/estilos.css'), texto('app/motor.js'), texto('app/presets.js'), texto('app/app.js'),
      datos('fuentes/archivo.woff2'), datos('iconos/icono-192.png')]);
    let h = html.replace(/<link rel="(?:manifest|apple-touch-icon)".*\n/g, '')
      .replace('../iconos/icono-192.png', () => icono)
      .replace('<link rel="stylesheet" href="estilos.css">', () => '<style>' + css.replace('../fuentes/archivo.woff2', () => fuente) + '</style>');
    for (const [n, t] of Object.entries({ motor, presets, app })) h = h.replace(`<script src="${n}.js"></script>`, () => '<script>' + t + '</scr' + 'ipt>');
    return new Blob([h], { type: 'text/html' });
  }

  for (const b of document.querySelectorAll('.descargar')) b.addEventListener('click', async () => {
    if (instalar) { const e = instalar; instalar = null; e.prompt(); return; }
    if (esIphone) { document.getElementById('iphone').showModal(); return; }
    b.disabled = true;
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(await armar()); a.download = 'Revela.html';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      b.textContent = 'Descargada'; setTimeout(() => (b.textContent = 'Descargar'), 3000);
    } catch { location.href = 'app/'; }
    b.disabled = false;
  });
})();
