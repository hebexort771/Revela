/* Valores, presets incluidos y lectura de archivos .xmp, .cube y .json */
(function () {
  'use strict';

  const COLORES = ['Rojo', 'Naranja', 'Amarillo', 'Verde', 'Aguamarina', 'Azul', 'Morado', 'Magenta'];
  const INGLES = ['Red', 'Orange', 'Yellow', 'Green', 'Aqua', 'Blue', 'Purple', 'Magenta'];

  // Valor neutro de cada ajuste
  const NEUTRO = {
    exposicion: 0, contraste: 0, luces: 0, sombras: 0, blancos: 0, negros: 0,
    temperatura: 0, tinte: 0, intensidad: 0, saturacion: 0,
    gsTono: 170, gsSat: 0, gmTono: 170, gmSat: 0, glTono: 32, glSat: 0,
    halo: 0, haloTam: 50, haloTono: 14, umbral: 68,
    nitidez: 0, claridad: 0, densidad: 0, difusion: 0, destello: 0, destelloTono: 212, aberracion: 0,
    suavidad: 0, movimiento: 0, angulo: 0, grano: 0, granoTam: 35, granoColor: 100, lavado: 0, vineta: 0,
    polvo: 0, rayas: 0, parpadeo: 0, vibracion: 0, vhs: 0, fuga: 0, fugaTono: 22,
    reflejo: 0, reflejoEje: 60, estela: 0, estelaAlto: 36
  };
  for (let i = 0; i < 8; i++) { NEUTRO['tono' + i] = 0; NEUTRO['sat' + i] = 0; NEUTRO['lum' + i] = 0; }

  // Estos describen cómo es un efecto, no cuánto se aplica: la intensidad del preset no los toca
  const FIJOS = new Set(['gsTono', 'gmTono', 'glTono', 'haloTam', 'haloTono', 'umbral', 'angulo', 'granoTam', 'granoColor', 'destelloTono', 'fugaTono', 'reflejo', 'reflejoEje', 'estelaAlto']);

  /* LUT del look nocturno: sombras verde azuladas y luces naranjas */
  function lutCine(dia) {
    const n = 33, d = new Float32Array(n * n * n * 3), s = x => Math.min(1, Math.max(0, x));
    let j = 0;
    for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
      const a = [r, g, b].map(x => Math.pow(x / (n - 1), 2.2));
      const L = a[0] * .25 + a[1] * .6 + a[2] * .15;
      let w = s((a[0] - a[2]) / (a[0] + .03) * 1.5 - .45); w = w * w * (3 - 2 * w) * s(L * (dia ? 3 : 8));
      const frio = dia ? [.42, 1, .88] : [.55, 1, .9], calido = dia ? [.30, .168, .066] : [.8925, .629, .357];
      const base = dia ? .07 + .14 * L : .62 + .38 * L, k = dia ? 1.45 : 1.35;
      const o = a.map((x, i) => {
        let y = (x * .45 + L * .55) * frio[i] * base * (1 - w) + x * calido[i] * w;
        y = 1 - Math.exp(-y * k); if (!dia) y = y / (1 - Math.exp(-k)) * .97;
        return Math.pow(s(y), 1 / 2.2);
      });
      const m = Math.pow(1 - Math.max(...o), 2.5), t = [.018, .046, .042];
      for (let i = 0; i < 3; i++) d[j++] = s(o[i] * .96 + m * t[i]);
    }
    return { n, datos: d };
  }

  const GRUPOS = [['cinta', 'Cinta'], ['noche', 'Noche'], ['cine', 'Cine'], ['pelicula', 'Película'], ['byn', 'B y N']];

  /* Para agregar un preset basta con sumar una entrada aquí.
     Aparece en la app y también en la página de inicio. */
  const INCLUIDOS = [
    { id: 'original', nombre: 'Original', v: {} },

    { id: 'azul', grupo: 'cinta', nombre: 'Tren azul', cuadro: true, curva: { m: [[0, 17], [44, 31], [104, 72], [170, 142], [220, 208], [255, 240]], r: [[0, 0], [30, 29], [128, 110], [255, 232]], g: [[0, 0], [30, 29], [128, 113], [255, 230]], b: [[0, 0], [30, 32], [90, 112], [160, 194], [255, 255]] },
      v: { exposicion: -.85, luces: -12, temperatura: -26, tinte: 14, saturacion: 10, densidad: 34, sat1: 26, tono1: -16, sat2: -30, tono2: -20, tono3: 30, sat3: -72, lum3: -30, tono4: 52, sat4: 16, tono5: 20, sat5: 46, sat6: 20, glTono: 244, glSat: 34, gmTono: 241, gmSat: 30,
        difusion: 26, suavidad: 50, grano: 74, granoTam: 42, lavado: 20, polvo: 46, parpadeo: 12, vibracion: 14 } },
    { id: 'super8', grupo: 'cinta', nombre: 'Super 8', curva: { m: [[0, 14], [64, 62], [128, 138], [200, 214], [255, 244]], b: [[0, 10], [128, 114], [255, 206]] },
      v: { temperatura: 16, contraste: 8, saturacion: 6, sat3: -24, gsTono: 24, gsSat: 16, glTono: 42, glSat: 26, halo: 26, umbral: 74, suavidad: 30, grano: 58, granoTam: 58, polvo: 55, rayas: 40, parpadeo: 34, vibracion: 42, fuga: 26, vineta: -44 } },
    { id: 'vhs', grupo: 'cinta', nombre: 'VHS 94', curva: { m: [[0, 18], [64, 66], [128, 134], [200, 204], [255, 238]] },
      v: { saturacion: 14, contraste: -6, gsTono: 262, gsSat: 18, glTono: 190, glSat: 10, suavidad: 34, aberracion: 40, vhs: 78, grano: 34, granoTam: 40, parpadeo: 8 } },
    { id: 'proyector', grupo: 'cinta', nombre: 'Proyector 1920', curva: { m: [[0, 10], [60, 36], [128, 128], [196, 220], [255, 250]] },
      v: { saturacion: -100, gmTono: 36, gmSat: 14, glTono: 42, glSat: 18, difusion: 24, suavidad: 26, grano: 66, granoTam: 50, polvo: 72, rayas: 72, parpadeo: 62, vibracion: 55, vineta: -58 } },
    { id: 'fuga', grupo: 'cinta', nombre: 'Fuga de luz', curva: { m: [[0, 16], [64, 68], [128, 140], [200, 212], [255, 246]] },
      v: { temperatura: 8, saturacion: -4, gsTono: 212, gsSat: 18, glTono: 32, glSat: 24, difusion: 22, fuga: 66, fugaTono: 18, grano: 32, polvo: 24, lavado: 20 } },

    { id: 'cine-noche', grupo: 'noche', nombre: 'Cine noche', lut: 'cine-noche', v: { halo: 55, umbral: 66, suavidad: 22, grano: 42, lavado: 25, vineta: -14 } },
    { id: 'dia-noche', grupo: 'noche', nombre: 'Día a noche', lut: 'dia-noche', v: { halo: 45, umbral: 60, suavidad: 20, grano: 42, lavado: 25, vineta: -22 } },
    { id: 'anamorfico', grupo: 'noche', nombre: 'Anamórfico', curva: { m: [[0, 0], [48, 34], [128, 124], [205, 214], [255, 250]], b: [[0, 12], [128, 130], [255, 244]] },
      v: { exposicion: .1, luces: -30, temperatura: -8, densidad: 45, gsTono: 200, gsSat: 46, glTono: 30, glSat: 24, sat3: -40, claridad: 16, difusion: 24, destello: 52, destelloTono: 214, halo: 22, umbral: 62, aberracion: 35, grano: 24, granoTam: 20, vineta: -26 } },
    { id: 'medianoche', grupo: 'noche', nombre: 'Medianoche', curva: { m: [[0, 0], [64, 44], [128, 108], [200, 194], [255, 246]], r: [[0, 0], [128, 114], [255, 246]], b: [[0, 20], [128, 142], [255, 250]] },
      v: { exposicion: -.25, temperatura: -20, saturacion: -14, densidad: 35, gsTono: 218, gsSat: 42, gmTono: 212, gmSat: 14, glTono: 44, glSat: 14, difusion: 34, halo: 24, umbral: 62, grano: 30, vineta: -30, lavado: 12 } },
    { id: 'neon', grupo: 'noche', nombre: 'Neón', v: { exposicion: -.35, contraste: 18, sombras: -10, saturacion: 12, gsTono: 185, gsSat: 45, glTono: 345, glSat: 25, halo: 85, haloTono: 4, haloTam: 70, umbral: 68, suavidad: 26, grano: 35 } },
    { id: 'vapor', grupo: 'noche', nombre: 'Vapor', curva: { r: [[0, 14], [128, 134], [255, 252]], g: [[0, 0], [128, 114], [255, 240]], b: [[0, 34], [128, 144], [255, 250]] },
      v: { contraste: 10, tinte: 8, intensidad: 12, tono1: -30, tono2: -40, gsTono: 262, gsSat: 52, gmTono: 312, gmSat: 12, glTono: 186, glSat: 30, difusion: 28, halo: 48, haloTono: 322, haloTam: 66, umbral: 70, aberracion: 45, grano: 26, vineta: -18 } },
    { id: 'tranvia', grupo: 'noche', nombre: 'Tranvía', lut: 'cine-noche', v: { exposicion: -.2, halo: 50, umbral: 62, haloTam: 60, suavidad: 14, movimiento: 32, angulo: 4, grano: 50, granoTam: 45, lavado: 35 } },

    { id: 'intll3000', grupo: 'cine', nombre: 'INTLL 3000', curva: { r: [[0, 4], [30, 26], [70, 66], [105, 104], [150, 153], [195, 198], [255, 251]], g: [[0, 6], [30, 30], [70, 71], [105, 107], [150, 152], [195, 199], [255, 251]], b: [[0, 5], [30, 25], [70, 59], [105, 90], [150, 130], [195, 180], [255, 240]] },
      v: { exposicion: -.05, contraste: 8, luces: -8, saturacion: -4, densidad: 28, sat0: 18, tono1: -40, sat1: 10, tono2: 16, sat2: -14, tono3: 14, sat3: -22, tono4: -10, sat4: -4, tono5: -36, sat5: -24, tono6: -30, sat6: -40, gsTono: 140, gsSat: 7, gmTono: 72, gmSat: 6, glTono: 50, glSat: 6,
        halo: 60, haloTam: 22, haloTono: 7, umbral: 70, suavidad: 10, grano: 42, granoTam: 30, granoColor: 50, lavado: 14, vineta: -14, reflejo: 100 } },
    { id: 'dist1960', grupo: 'cine', nombre: 'DIST 1960', curva: { r: [[0, 2], [18, 5], [36, 11], [56, 22], [78, 38], [103, 61], [130, 89], [157, 125], [183, 165], [206, 201], [228, 238], [255, 254]], g: [[0, 2], [18, 7], [36, 16], [56, 29], [78, 46], [103, 68], [130, 95], [157, 127], [183, 162], [206, 197], [228, 234], [255, 251]], b: [[0, 3], [18, 7], [36, 17], [56, 30], [78, 47], [103, 68], [130, 91], [157, 120], [183, 153], [206, 187], [228, 227], [255, 245]] },
      v: { saturacion: -100, sombras: 20, lum4: 16, lum5: 24, claridad: 12, nitidez: 14, grano: 14, granoTam: 22, vineta: -10, estela: 42 } },
    { id: 'sonnet2001', grupo: 'cine', nombre: 'Sonnet 2001', curva: { r: [[0, 8], [28, 48], [60, 93], [95, 140], [130, 167], [165, 183], [200, 203], [230, 220], [255, 246]], g: [[0, 5], [28, 44], [60, 80], [95, 113], [130, 145], [165, 180], [200, 196], [230, 229], [255, 255]], b: [[0, 6], [28, 38], [60, 78], [95, 111], [130, 119], [165, 163], [200, 207], [230, 234], [255, 255]] },
      v: { temperatura: 60, tinte: 30, saturacion: 98, intensidad: -49, tono0: 6, sat0: -10, lum0: -67, tono1: 10, sat1: 11, lum1: -36, tono2: 7, sat2: -59, lum2: -22, tono3: 4, sat3: 28, lum3: -85, tono4: 15, sat4: -46, lum4: -46, tono5: 2, sat5: 7, lum5: -79, tono6: -5, lum6: -37, sat7: -7, lum7: -40, claridad: 10 } },
    { id: 'sonnet2002', grupo: 'cine', nombre: 'Sonnet 2002', curva: { r: [[0, 0], [28, 31], [60, 75], [95, 132], [130, 188], [165, 224], [200, 251], [230, 253], [255, 255]], g: [[0, 0], [28, 25], [60, 60], [95, 98], [130, 143], [165, 188], [200, 221], [230, 240], [255, 251]], b: [[0, 7], [28, 9], [60, 74], [95, 146], [130, 194], [165, 218], [200, 238], [230, 249], [255, 255]] },
      v: { temperatura: 8, tinte: -85, saturacion: 27, intensidad: 98, densidad: 42, tono0: 4, sat0: -26, lum0: -50, tono1: -24, sat1: 14, lum1: 21, tono2: -47, sat2: -15, lum2: 42, tono3: 57, sat3: -46, lum3: -31, tono4: 58, lum4: -10, tono5: -41, sat5: -42, lum5: -84, tono6: -12, sat6: -16, lum6: -29, tono7: -2, sat7: -13, lum7: -24, claridad: 6 } },
    { id: 'sonnet2003', grupo: 'cine', nombre: 'Sonnet 2003', curva: { r: [[0, 0], [28, 48], [60, 102], [95, 151], [130, 186], [165, 215], [200, 234], [230, 252], [255, 253]], g: [[0, 0], [28, 30], [60, 73], [95, 111], [130, 147], [165, 163], [200, 190], [230, 211], [255, 244]], b: [[0, 2], [28, 23], [60, 61], [95, 95], [130, 124], [165, 140], [200, 168], [230, 192], [255, 218]] },
      v: { temperatura: -11, tinte: -11, saturacion: 98, intensidad: 98, densidad: 15, tono0: 18, sat0: 13, lum0: -68, tono2: -10, sat2: -14, lum2: 54, tono3: 15, sat3: -59, lum3: -98, tono4: 4, sat4: 25, lum4: -43, tono5: -25, sat5: -89, lum5: -41, sat6: -27, lum6: -41, tono7: 25, sat7: -11, lum7: -90, claridad: 10 } },
    { id: 'taquilla', grupo: 'cine', nombre: 'Taquilla', curva: { m: [[0, 0], [54, 40], [128, 128], [205, 216], [255, 252]] },
      v: { luces: -24, sombras: 14, intensidad: 12, densidad: 40, tono2: -24, tono3: 40, sat3: -46, tono5: -32, sat5: -8, gsTono: 190, gsSat: 52, gmTono: 188, gmSat: 8, glTono: 33, glSat: 34, claridad: 22, nitidez: 24, halo: 10, umbral: 78, grano: 16, granoTam: 15, vineta: -20 } },
    { id: 'epico', grupo: 'cine', nombre: 'Épico', curva: { m: [[0, 0], [50, 28], [120, 110], [196, 210], [255, 253]] },
      v: { exposicion: .1, luces: -42, sombras: 20, saturacion: -12, densidad: 62, temperatura: 8, gsTono: 210, gsSat: 24, glTono: 40, glSat: 30, claridad: 48, nitidez: 36, difusion: 10, grano: 18, granoTam: 18, vineta: -36 } },
    { id: 'desierto', grupo: 'cine', nombre: 'Desierto', curva: { m: [[0, 8], [64, 60], [128, 136], [200, 214], [255, 246]], b: [[0, 4], [128, 108], [255, 214]] },
      v: { temperatura: 26, tinte: 5, luces: -34, saturacion: -12, tono3: -46, sat3: -40, tono4: -30, sat4: -50, sat5: -56, gsTono: 24, gsSat: 24, glTono: 44, glSat: 42, densidad: 26, difusion: 18, claridad: 14, grano: 22, vineta: -18 } },
    { id: 'thriller', grupo: 'cine', nombre: 'Thriller', curva: { m: [[0, 0], [60, 40], [128, 112], [205, 200], [255, 240]], r: [[0, 0], [128, 118], [255, 240]], b: [[0, 8], [128, 120], [255, 226]] },
      v: { exposicion: -.1, saturacion: -34, densidad: 35, gsTono: 158, gsSat: 38, gmTono: 128, gmSat: 13, glTono: 66, glSat: 22, claridad: 32, nitidez: 20, grano: 26, vineta: -34 } },
    { id: 'invierno', grupo: 'cine', nombre: 'Invierno', curva: { m: [[0, 14], [64, 62], [128, 138], [200, 214], [255, 250]] },
      v: { temperatura: -22, saturacion: -30, luces: -18, sat1: 10, gsTono: 214, gsSat: 32, gmTono: 206, gmSat: 12, glTono: 200, glSat: 14, claridad: 18, difusion: 22, grano: 18, lavado: 24, vineta: -10 } },
    { id: 'blanqueado', grupo: 'cine', nombre: 'Blanqueado', curva: { m: [[0, 0], [48, 22], [118, 112], [180, 204], [255, 255]] },
      v: { saturacion: -56, luces: -20, sombras: 12, densidad: 22, gsTono: 205, gsSat: 16, glTono: 48, glSat: 12, claridad: 56, nitidez: 42, grano: 40, granoTam: 28, vineta: -24 } },

    { id: 'ast101', grupo: 'pelicula', nombre: 'AST 101', curva: { r: [[0, 24], [28, 27], [60, 41], [95, 73], [130, 123], [165, 170], [200, 197], [230, 215], [255, 240]], g: [[0, 25], [28, 28], [60, 40], [95, 68], [130, 112], [165, 156], [200, 186], [230, 208], [255, 227]], b: [[0, 18], [28, 23], [60, 35], [95, 65], [130, 112], [165, 161], [200, 197], [230, 219], [255, 237]] },
      v: { temperatura: 14, tinte: -55, saturacion: 0, intensidad: -38, densidad: 47, tono0: -7, sat0: -38, lum0: -45, tono1: -4, sat1: -6, lum1: 44, tono2: -11, sat2: -69, lum2: -42, tono3: 12, sat3: -27, lum3: 22, tono4: 10, sat4: -13, lum4: 5, tono5: -81, sat5: -11, lum5: -14, tono6: -28, sat6: -32, lum6: 13, tono7: -22, sat7: -24, lum7: 10, claridad: 4, grano: 56, granoTam: 94, granoColor: 10 } },
    { id: 'retrato', grupo: 'pelicula', nombre: 'Retrato suave', curva: { m: [[0, 12], [64, 66], [128, 140], [200, 214], [255, 248]], b: [[0, 10], [128, 126], [255, 240]] },
      v: { exposicion: .1, luces: -30, sombras: 12, temperatura: 6, saturacion: -10, sat0: -10, lum1: 10, tono3: 24, sat3: -34, sat5: -20, gsTono: 176, gsSat: 13, glTono: 38, glSat: 20, difusion: 12, halo: 8, umbral: 82, grano: 20, granoTam: 22, lavado: 18 } },
    { id: 'diapositiva', grupo: 'pelicula', nombre: 'Diapositiva', curva: { m: [[0, 0], [56, 36], [128, 128], [200, 218], [255, 255]] },
      v: { luces: -26, intensidad: 26, densidad: 58, tono3: 12, sat3: 8, tono5: 6, sat5: 16, sat1: -8, temperatura: 4, gsTono: 235, gsSat: 13, claridad: 22, nitidez: 38, grano: 9, granoTam: 8, vineta: -12 } },
    { id: 'verano', grupo: 'pelicula', nombre: 'Verano 78', curva: { m: [[0, 26], [64, 74], [128, 140], [200, 208], [255, 240]], r: [[0, 10], [128, 137], [255, 255]], b: [[0, 14], [128, 116], [255, 208]] },
      v: { temperatura: 14, contraste: -10, saturacion: -10, tono3: -24, sat3: -20, tono5: -36, sat5: -20, gsTono: 340, gsSat: 13, glTono: 46, glSat: 32, difusion: 26, halo: 22, umbral: 76, haloTono: 18, grano: 38, granoTam: 46, lavado: 26, vineta: -16 } },
    { id: 'atardecer', grupo: 'pelicula', nombre: 'Atardecer', v: { temperatura: 22, contraste: -8, luces: -30, gsTono: 215, gsSat: 26, glTono: 34, glSat: 40, halo: 25, umbral: 80, suavidad: 8, grano: 28, lavado: 45 } },
    { id: 'instantanea', grupo: 'pelicula', nombre: 'Instantánea', curva: { m: [[0, 32], [64, 80], [128, 146], [200, 210], [255, 238]], g: [[0, 8], [128, 131], [255, 246]], b: [[0, 30], [128, 132], [255, 220]] },
      v: { saturacion: -20, temperatura: -3, tono5: -30, gsTono: 190, gsSat: 28, glTono: 52, glSat: 24, suavidad: 22, difusion: 22, halo: 12, umbral: 78, grano: 24, granoTam: 50, vineta: -28 } },
    { id: 'expirada', grupo: 'pelicula', nombre: 'Película vencida', curva: { m: [[0, 20], [64, 62], [128, 134], [200, 212], [255, 246]], r: [[0, 14], [128, 132], [255, 244]], g: [[0, 6], [128, 134], [255, 250]], b: [[0, 22], [128, 118], [255, 212]] },
      v: { saturacion: -6, tono3: -20, tono5: -44, gsTono: 300, gsSat: 20, gmTono: 92, gmSat: 13, glTono: 58, glSat: 26, halo: 28, umbral: 72, suavidad: 14, aberracion: 40, grano: 62, granoTam: 55, vineta: -24 } },

    { id: 'byn', grupo: 'byn', nombre: 'Blanco y negro', v: { saturacion: -100, contraste: 35, negros: -12, grano: 60, granoTam: 45, suavidad: 8, vineta: -25 } },
    { id: 'plata', grupo: 'byn', nombre: 'Plata', curva: { m: [[0, 10], [64, 62], [128, 140], [200, 218], [255, 250]] },
      v: { saturacion: -100, luces: -34, sombras: 18, lum0: 14, lum1: 18, lum5: -26, gsTono: 212, gsSat: 9, glTono: 42, glSat: 8, claridad: 30, nitidez: 26, difusion: 14, grano: 24, granoTam: 20, vineta: -12 } },
    { id: 'noir', grupo: 'byn', nombre: 'Noir', curva: { m: [[0, 0], [62, 24], [128, 104], [190, 214], [255, 255]] },
      v: { saturacion: -100, exposicion: -.1, luces: -14, claridad: 46, nitidez: 26, difusion: 36, halo: 34, haloTono: 40, umbral: 66, grano: 56, granoTam: 32, vineta: -48 } }
  ].map(p => ({ curva: null, lut: null, grupo: null, incluido: true, ...p, v: { ...NEUTRO, ...p.v } }));

  /* ---------- Curvas ---------- */

  // Interpolación monótona: pasa por los puntos sin crear ondas
  function trazar(puntos) {
    const s = new Float32Array(256);
    if (!puntos || puntos.length < 2) { for (let i = 0; i < 256; i++) s[i] = i / 255; return s; }
    const p = [...puntos].sort((a, b) => a[0] - b[0]).filter((q, i, l) => !i || q[0] > l[i - 1][0]), n = p.length;
    if (n < 2) return trazar(null);
    const d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
    m.push(d[0]); for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i])); m.push(d[n - 2]);
    for (let x = 0, k = 0; x < 256; x++) {
      let y;
      if (x <= p[0][0]) y = p[0][1]; else if (x >= p[n - 1][0]) y = p[n - 1][1];
      else {
        while (x > p[k + 1][0]) k++;
        const h = p[k + 1][0] - p[k][0], t = (x - p[k][0]) / h, t2 = t * t, t3 = t2 * t;
        y = (2 * t3 - 3 * t2 + 1) * p[k][1] + (t3 - 2 * t2 + t) * h * m[k] + (-2 * t3 + 3 * t2) * p[k + 1][1] + (t3 - t2) * h * m[k + 1];
      }
      s[x] = Math.min(1, Math.max(0, y / 255));
    }
    return s;
  }

  // Une curva general y curvas por canal en una tabla de 256 x RGBA
  function tablaCurva(curva, fuerza) {
    const t = new Float32Array(1024), c = curva || {}, m = trazar(c.m), k = [c.r, c.g, c.b].map(trazar);
    for (let i = 0; i < 256; i++) {
      for (let j = 0; j < 3; j++) {
        const y = m[i] * 255, a = Math.floor(y), b = Math.min(255, a + 1), v = k[j][a] + (k[j][b] - k[j][a]) * (y - a);
        t[i * 4 + j] = i / 255 + (v - i / 255) * fuerza;
      }
      t[i * 4 + 3] = 1;
    }
    return t;
  }

  /* ---------- Archivos ---------- */

  const CRS = 'http://ns.adobe.com/camera-raw-settings/1.0/';

  function leerXmp(texto, nombreArchivo) {
    const doc = new DOMParser().parseFromString(texto, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('el archivo está dañado');
    const crudo = {};
    for (const e of doc.getElementsByTagName('*')) {
      for (const a of e.attributes) if (a.namespaceURI === CRS) crudo[a.localName] ??= a.value;
      if (e.namespaceURI === CRS && !e.children.length) crudo[e.localName] ??= e.textContent.trim();
    }
    if (!Object.keys(crudo).length) throw new Error('no trae ajustes de Lightroom');
    const num = (...ks) => { for (const k of ks) { const x = parseFloat(crudo[k]); if (Number.isFinite(x)) return x; } return 0; };
    const lim = (x, a = -100, b = 100) => Math.min(b, Math.max(a, x));
    const v = { ...NEUTRO };
    v.exposicion = lim(num('Exposure2012', 'Exposure'), -4, 4);
    v.contraste = lim(num('Contrast2012', 'Contrast'));
    v.luces = lim(num('Highlights2012')); v.sombras = lim(num('Shadows2012'));
    v.blancos = lim(num('Whites2012')); v.negros = lim(num('Blacks2012'));
    v.temperatura = lim(num('IncrementalTemperature')); v.tinte = lim(num('IncrementalTint'));
    v.intensidad = lim(num('Vibrance')); v.saturacion = lim(num('Saturation'));
    if (/^true$/i.test(crudo.ConvertToGrayscale || '') || /monochrome/i.test(crudo.Treatment || '')) v.saturacion = -100;
    INGLES.forEach((c, i) => {
      v['tono' + i] = lim(num('HueAdjustment' + c)); v['sat' + i] = lim(num('SaturationAdjustment' + c)); v['lum' + i] = lim(num('LuminanceAdjustment' + c));
    });
    v.gsTono = num('SplitToningShadowHue'); v.gsSat = lim(num('SplitToningShadowSaturation'), 0);
    v.glTono = num('SplitToningHighlightHue'); v.glSat = lim(num('SplitToningHighlightSaturation'), 0);
    v.gmTono = num('ColorGradeMidtoneHue'); v.gmSat = lim(num('ColorGradeMidtoneSat'), 0);
    v.grano = lim(num('GrainAmount'), 0); if (v.grano) v.granoTam = lim(num('GrainSize'), 0);
    v.vineta = lim(num('PostCropVignetteAmount'));
    v.claridad = lim(num('Clarity2012')); v.suavidad = lim(-num('Texture') * .4, 0); v.nitidez = lim(num('Sharpness') * .5, 0);
    const puntos = n => {
      const e = doc.getElementsByTagNameNS(CRS, n)[0]; if (!e) return null;
      const l = [...e.getElementsByTagNameNS('*', 'li')].map(x => x.textContent.split(',').map(Number)).filter(x => x.length === 2 && x.every(Number.isFinite));
      return l.length > 1 ? l : null;
    };
    const curva = { m: puntos('ToneCurvePV2012'), r: puntos('ToneCurvePV2012Red'), g: puntos('ToneCurvePV2012Green'), b: puntos('ToneCurvePV2012Blue') };
    const ne = doc.getElementsByTagNameNS(CRS, 'Name')[0];
    return { nombre: (ne && ne.textContent.trim()) || nombreArchivo, v, curva: Object.values(curva).some(Boolean) ? curva : null, lut: null };
  }

  function leerCube(texto, nombreArchivo) {
    let n = 0, j = 0, d = null, nombre = nombreArchivo, min = [0, 0, 0], max = [1, 1, 1];
    for (const cruda of texto.split(/\r?\n/)) {
      const l = cruda.trim(); if (!l || l[0] === '#') continue;
      if (/^[-+.\d]/.test(l)) {
        if (!d) throw new Error('no es un LUT 3D');
        const p = l.split(/\s+/).map(Number);
        if (p.length < 3 || p.some(x => !Number.isFinite(x)) || j + 3 > d.length) throw new Error('el archivo está dañado');
        d[j++] = p[0]; d[j++] = p[1]; d[j++] = p[2];
      } else if (/^LUT_3D_SIZE/i.test(l)) {
        n = parseInt(l.split(/\s+/)[1], 10);
        if (!(n >= 2 && n <= 129)) throw new Error('tiene un tamaño no válido');
        d = new Float32Array(n * n * n * 3);
      } else if (/^LUT_1D_SIZE/i.test(l)) throw new Error('es un LUT 1D y solo se aceptan LUT 3D');
      else if (/^TITLE/i.test(l)) nombre = l.replace(/^TITLE\s*/i, '').replace(/^"|"$/g, '').trim() || nombre;
      else if (/^DOMAIN_MIN/i.test(l)) min = l.split(/\s+/).slice(1).map(Number);
      else if (/^DOMAIN_MAX/i.test(l)) max = l.split(/\s+/).slice(1).map(Number);
    }
    if (!d || j !== d.length) throw new Error('está incompleto');
    if (min.some(x => x !== 0) || max.some(x => x !== 1)) throw new Error('usa un rango de color que no se acepta');
    return { nombre: nombre + ' (LUT)', v: { ...NEUTRO }, curva: null, lutDatos: { n, datos: d } };
  }

  // Al bajar la intensidad, los efectos no pueden quedar por debajo de cero
  const POSITIVOS = ['halo', 'suavidad', 'movimiento', 'grano', 'lavado', 'gsSat', 'gmSat', 'glSat', 'nitidez', 'densidad', 'difusion', 'destello', 'aberracion', 'polvo', 'rayas', 'parpadeo', 'vibracion', 'vhs', 'fuga', 'estela'];

  // La intensidad reduce lo que aporta el preset y respeta los cambios hechos a mano
  function efectivos(v, p, f) {
    const s = {};
    for (const k in NEUTRO) s[k] = FIJOS.has(k) ? v[k] : v[k] - (p.v[k] - NEUTRO[k]) * (1 - f);
    for (const k of POSITIVOS) s[k] = Math.max(0, s[k]);
    return s;
  }

  const aB64 = f => { const b = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  const deB64 = s => new Float32Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);

  function escribirJson(p, lut) {
    return JSON.stringify({ app: 'revela', version: 1, nombre: p.nombre, v: p.v, curva: p.curva, lut: lut ? { n: lut.n, datos: aB64(lut.datos) } : null });
  }

  function leerJson(texto, nombreArchivo) {
    const o = JSON.parse(texto);
    if (o.app !== 'revela' || typeof o.v !== 'object') throw new Error('no es un preset de Lueur');
    const v = { ...NEUTRO };
    for (const k in v) if (Number.isFinite(o.v[k])) v[k] = o.v[k];
    const r = { nombre: String(o.nombre || nombreArchivo).slice(0, 40), v, curva: null };
    if (o.curva) {
      const c = {};
      for (const k of 'mrgb') c[k] = Array.isArray(o.curva[k]) ? o.curva[k].filter(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) : null;
      r.curva = c;
    }
    if (o.lut) {
      const datos = deB64(o.lut.datos);
      if (!(o.lut.n >= 2 && o.lut.n <= 129) || datos.length !== o.lut.n ** 3 * 3) throw new Error('el archivo está dañado');
      r.lutDatos = { n: o.lut.n, datos };
    }
    return r;
  }

  async function leerArchivo(f) {
    const base = f.name.replace(/\.[^.]+$/, ''), ext = f.name.split('.').pop().toLowerCase(), t = await f.text();
    if (ext === 'xmp') return leerXmp(t, base);
    if (ext === 'cube') return leerCube(t, base);
    if (ext === 'json') return leerJson(t, base);
    throw new Error('solo se aceptan archivos .xmp, .cube y .json');
  }

  /* ---------- Guardado en el dispositivo ---------- */

  const almacen = {
    abrir() {
      return this.p ??= new Promise((si, no) => {
        const r = indexedDB.open('revela', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('presets', { keyPath: 'id' });
        r.onsuccess = () => si(r.result); r.onerror = () => no(r.error);
      });
    },
    async hacer(modo, f) {
      const db = await this.abrir();
      return new Promise((si, no) => {
        const t = db.transaction('presets', modo), r = f(t.objectStore('presets'));
        t.oncomplete = () => si(r.result); t.onerror = t.onabort = () => no(t.error);
      });
    },
    todos() { return this.hacer('readonly', s => s.getAll()); },
    poner(p) { return this.hacer('readwrite', s => s.put(p)); },
    borrar(id) { return this.hacer('readwrite', s => s.delete(id)); }
  };

  window.Presets = { COLORES, NEUTRO, GRUPOS, INCLUIDOS, efectivos, lutCine, tablaCurva, leerArchivo, escribirJson, almacen };
})();
