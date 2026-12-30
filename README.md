# Revela

Editor de fotos con look de película nocturna. Funciona en el navegador del celular y de la computadora, y puedes usar tus propios presets.

Las fotos se procesan en tu dispositivo. No se suben a ningún servidor.

## Qué hace

- **Presets:** trae Cine noche, Día a noche, Tranvía, Neón, Atardecer y Blanco y negro.
- **Importar:** abre presets de Lightroom (`.xmp`), LUT 3D (`.cube`) y presets exportados de Revela (`.json`).
- **Guardar:** crea tus presets con los ajustes que hiciste, y expórtalos para pasarlos a otro dispositivo.
- **Luz y color:** exposición, contraste, sombras, temperatura, ajuste color por color y tinte por zonas.
- **Efectos de película:** resplandor rojo en las luces (halation), desenfoque, movimiento, grano, negros lavados y viñeta.
- **Recorte:** formatos 1:1, 4:5, 3:4, 9:16 y 16:9, girar y reflejar.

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

- Los `.xmp` se aproximan: Revela lee los ajustes principales, las curvas y los colores, pero no usa el mismo motor que Lightroom. Las máscaras y los perfiles de cámara se ignoran.
- La foto guardada mide como máximo 4096 px en su lado más largo.
- Las fotos HEIC del iPhone se abren en Safari. En otros navegadores puede ser necesario pasarlas a JPG.
- Los presets se guardan en el navegador. Si borras sus datos, se pierden: exporta los que te importen.

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` y `portada/` | Página de inicio |
| `app/motor.js` | Procesa la imagen con WebGL 2 |
| `app/presets.js` | Presets incluidos, lectura de archivos y guardado |
| `app/app.js` | Interfaz |
| `app/sw.js` | Uso sin internet |
| `sw.js` y `app.js` | Retiran la primera versión, que estaba en la raíz |
| `presets/` | Presets "Heber Cine" para Lightroom y otros editores |

La fuente Archivo se distribuye con licencia SIL Open Font License, incluida en `fuentes/`.
