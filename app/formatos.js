/* Abre fotos en casi cualquier formato.
   1. Lo que el navegador ya entiende (JPG, PNG, WebP, AVIF, GIF, BMP, SVG...).
   2. HEIC y HEIF del iPhone, con libheif.
   3. RAW de cámara, con la foto JPG de alta calidad que la cámara guarda adentro.
   4. Todo lo demás (TIFF, PSD, JPEG XL, EXR, TGA...), con ImageMagick.
   Los decodificadores pesan y solo se descargan cuando hacen falta. */
(function () {
  'use strict';
  const BASE = location.protocol === 'file:' ? 'https://hebexort771.github.io/Revela/app/' : document.baseURI;
  const RAW = /\.(dng|cr2|cr3|crw|nef|nrw|arw|srf|sr2|raf|orf|rw2|pef|srw|raw|rwl|3fr|fff|iiq|kdc|dcr|mrw|erf|mos|x3f|gpr)$/i;
  const OTROS = /\.(tiff?|psd|psb|jxl|jp2|j2k|jpf|exr|hdr|tga|dds|pcx|ppm|pgm|pbm|pnm|pam|qoi|sgi|rgb|xcf|dpx|ico|cur|heic|heif|hif|avif|bmp|gif|svg|webp|jfif|jpe?g|png)$/i;

  async function nativo(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const i = new Image(); i.src = url; await i.decode();
      if (!i.naturalWidth) throw new Error('vacía');
      return { fuente: i, ancho: i.naturalWidth, alto: i.naturalHeight };
    } finally { setTimeout(() => URL.revokeObjectURL(url), 30000); }
  }

  function dePixeles(datos, ancho, alto) {
    const c = document.createElement('canvas'); c.width = ancho; c.height = alto;
    c.getContext('2d').putImageData(new ImageData(datos, ancho, alto), 0, 0);
    return { fuente: c, ancho, alto };
  }

  let heif, magick;
  async function conHeif(b) {
    heif ??= import(new URL('vendor/heif.mjs', BASE)).then(m => m.default()).catch(e => { heif = null; throw e; });
    const lib = await heif, l = new lib.HeifDecoder().decode(b);
    if (!l.length) throw new Error('sin imagen');
    const i = l.find(x => x.is_primary?.()) || l[0], ancho = i.get_width(), alto = i.get_height();
    const d = await new Promise((si, no) => i.display({ data: new Uint8ClampedArray(ancho * alto * 4), width: ancho, height: alto }, r => r ? si(r) : no(new Error('dañada'))));
    return dePixeles(d.data, ancho, alto);
  }

  async function conMagick(b, ext) {
    magick ??= (async () => {
      const [m, w] = await Promise.all([import(new URL('vendor/magick.mjs', BASE)), fetch(new URL('vendor/magick.wasm', BASE)).then(r => { if (!r.ok) throw new Error('red'); return r.arrayBuffer(); })]);
      await m.initializeImageMagick(new Uint8Array(w)); return m;
    })().catch(e => { magick = null; throw e; });
    const m = await magick, formato = Object.values(m.MagickFormat).find(f => f.toLowerCase() === ext);
    const leer = f => {
      let r;
      const usar = i => {
        i.autoOrient(); if (i.colorSpace !== m.ColorSpace.sRGB) i.colorSpace = m.ColorSpace.sRGB;
        i.depth = 8; i.write(m.MagickFormat.Rgba, d => { r = dePixeles(new Uint8ClampedArray(d), i.width, i.height); });
      };
      if (f) m.ImageMagick.read(b, f, usar); else m.ImageMagick.read(b, usar);
      return r;
    };
    try { return leer(null); } catch (e) { if (!formato) throw e; return leer(formato); }
  }

  // Orientación guardada en un bloque TIFF (así empiezan casi todos los RAW)
  function orientacion(b, p) {
    try {
      const v = new DataView(b.buffer, b.byteOffset + p), le = v.getUint8(0) === 0x49, ifd = v.getUint32(4, le), n = v.getUint16(ifd, le);
      for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (v.getUint16(e, le) === 0x112) return v.getUint16(e + 8, le); }
    } catch { /* sin datos */ }
    return 1;
  }

  // Busca el JPG más grande dentro del archivo
  function jpgInterno(b) {
    let mejor = null;
    for (let p = b.indexOf(0xFF); p >= 0 && p < b.length - 4; p = b.indexOf(0xFF, p + 1)) {
      if (b[p + 1] !== 0xD8 || b[p + 2] !== 0xFF) continue;
      let q = p + 2, exif = 0;
      while (q < b.length - 9 && b[q] === 0xFF) {
        const m = b[q + 1], largo = b[q + 2] << 8 | b[q + 3];
        if (m === 0xE1 && b[q + 4] === 0x45 && b[q + 5] === 0x78) exif = orientacion(b, q + 10);
        if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) {
          const alto = b[q + 5] << 8 | b[q + 6], ancho = b[q + 7] << 8 | b[q + 8];
          if (m <= 0xC2 && b[q + 4] === 8 && (!mejor || ancho * alto > mejor.ancho * mejor.alto)) mejor = { p, ancho, alto, exif };
          break;
        }
        if (m === 0xDA || m === 0xD9) break;
        q += 2 + largo;
      }
    }
    return mejor;
  }

  function orientar(r, o) {
    if (!(o > 1 && o < 9)) return r;
    const { ancho: w, alto: h } = r, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = o > 4 ? h : w; c.height = o > 4 ? w : h;
    g.transform(...[, , [-1, 0, 0, 1, w, 0], [-1, 0, 0, -1, w, h], [1, 0, 0, -1, 0, h], [0, 1, 1, 0, 0, 0], [0, 1, -1, 0, h, 0], [0, -1, -1, 0, h, w], [0, -1, 1, 0, 0, w]][o]);
    g.drawImage(r.fuente, 0, 0); return { fuente: c, ancho: c.width, alto: c.height };
  }

  async function conRaw(b) {
    const j = jpgInterno(b); if (!j || Math.max(j.ancho, j.alto) < 1000) throw new Error('sin JPG');
    const r = await nativo(new Blob([b.subarray(j.p)], { type: 'image/jpeg' }));
    if (j.exif > 1) return r; // el navegador ya la giró
    let p = 0;
    if (b[4] === 0x66 && b[5] === 0x74) { const t = [0x43, 0x4D, 0x54, 0x31]; p = -1; for (let i = 0; i < Math.min(b.length, 200000); i++) if (t.every((x, k) => b[i + k] === x)) { p = i + 4; break; } }
    return p < 0 ? r : orientar(r, orientacion(b, p));
  }

  async function abrir(archivo, alEsperar) {
    const nombre = archivo.name || '', ext = nombre.split('.').pop().toLowerCase(), raw = RAW.test(nombre);
    if (!raw) try { return await nativo(archivo); } catch { /* se intenta con los decodificadores */ }
    const b = new Uint8Array(await archivo.arrayBuffer());
    alEsperar?.();
    if (raw) try { return await conRaw(b); } catch { /* se intenta con ImageMagick */ }
    const marca = String.fromCharCode(...b.subarray(4, 12));
    if (/^ftyp(hei|hev|mif|msf)/.test(marca)) try { return await conHeif(b); } catch (e) { if (!navigator.onLine) throw e; }
    return conMagick(b, ext);
  }

  window.Formatos = { abrir, esFoto: f => /^image\//.test(f.type) || RAW.test(f.name) || OTROS.test(f.name) };
})();
