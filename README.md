# Revela

Editor de fotos con look de película nocturna. Funciona en el navegador del celular y de la computadora, y puedes usar tus propios presets.

Las fotos se procesan en tu dispositivo. No se suben a ningún servidor.

## Qué hace

- **22 looks** en cuatro grupos: Noche, Cine, Película y Blanco y negro.
- **Tus presets:** importa los de Lightroom (`.xmp`), LUT 3D (`.cube`) y los de Revela (`.json`). También puedes guardar los tuyos, ordenarlos y exportarlos.
- **Efectos de película y de lente:** resplandor rojo, niebla, destello anamórfico, aberración de color, grano, densidad y negros lavados.
- **Formatos:** JPG, PNG, WebP, AVIF, HEIC, TIFF, PSD, JPEG XL, JPEG 2000, EXR, TGA y RAW de cámara, entre otros.
- **Exportar:** medidas listas para Instagram, Historias y TikTok, Facebook y X, o tamaño máximo. JPG o PNG.

## Agregar un look

Suma una entrada a la lista `INCLUIDOS` de `app/presets.js`. Aparece en la app y también en el carrusel de la página de inicio, con el número de looks actualizado.

## Usarla

- **Página:** https://hebexort771.github.io/Revela/
- **App:** https://hebexort771.github.io/Revela/app/

El botón **Descargar** de la página instala la app en los navegadores que lo permiten. En los demás baja `Revela.html`, un solo archivo que funciona sin internet. Ese archivo no se actualiza solo: hay que volver a descargarlo. En iPhone se agrega desde Safari con Compartir > Agregar a inicio.

Para probar el proyecto en tu computadora:

```bash
python3 -m http.server 8000
```

Luego entra a `http://localhost:8000`.

## Actualizaciones

Sube tus cambios a la rama `main` y GitHub Pages los publica solo, normalmente en unos minutos:

```bash
git add -A
git commit -m "Describe el cambio"
git push
```

Quien tenga Revela abierta verá el aviso "Hay una versión nueva" con el botón **Actualizar**. Si estaba cerrada, se abre ya actualizada. Los presets guardados no se borran.

La app revisa si hay cambios al abrirla, al volver a ella y cada 15 minutos. Esto funciona en la versión publicada, no en el archivo descargado.

## Límites

- Las redes sociales siempre vuelven a comprimir las fotos. Revela las entrega en la medida de cada red para que se pierda lo menos posible.
- De un RAW se usa la foto JPG de alta calidad que la cámara guarda adentro, no los datos crudos del sensor.
- HEIC, TIFF, PSD y otros formatos pueden necesitar un decodificador que se descarga la primera vez (hasta 16 MB).
- Los `.xmp` se aproximan: no se usa el mismo motor que Lightroom, y las máscaras y los perfiles de cámara se ignoran.
- La foto se trabaja con un máximo de 6144 px en computadora y 4096 px en celular, en su lado más largo.
- Los presets se guardan en el navegador. Si borras sus datos, se pierden: exporta los que te importen.

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` y `portada/` | Página de inicio |
| `app/motor.js` | Procesa la imagen con WebGL 2 |
| `app/presets.js` | Presets incluidos, lectura de archivos y guardado |
| `app/formatos.js` | Abre los formatos de foto |
| `app/efectos.js` | Transiciones |
| `app/app.js` | Interfaz |
| `app/vendor/` | Decodificadores: libheif (LGPL) y magick-wasm (Apache 2.0) |
| `app/sw.js` | Uso sin internet |
| `sw.js` y `app.js` | Retiran la primera versión, que estaba en la raíz |
| `presets/` | Presets "Heber Cine" para Lightroom y otros editores |

La fuente Archivo se distribuye con licencia SIL Open Font License, incluida en `fuentes/`.
