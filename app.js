// Solo lo pide la primera versión de la página si quedó guardada en el navegador: trae la nueva y recarga.
document.documentElement.style.cssText = 'background:#070a0a;visibility:hidden';
fetch('./', { cache: 'reload' }).then(() => location.reload()).catch(() => { document.documentElement.style.cssText = ''; });
