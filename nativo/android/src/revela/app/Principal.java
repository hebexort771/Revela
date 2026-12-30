package revela.app;

import android.app.Activity;
import android.content.*;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.*;
import android.provider.*;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** Revela para Android: muestra la app y le da galería, compartir y archivos del teléfono. */
public class Principal extends Activity {
  static final String SITIO = "https://hebexort771.github.io/Revela/", APP = SITIO + "app/";
  static final int ELEGIR = 7;
  WebView web; FrameLayout marco; ValueCallback<Uri[]> alElegir; boolean lista;
  final Map<String, Uri> recibidos = new ConcurrentHashMap<>();
  JSONArray porEntregar = new JSONArray();

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setDecorFitsSystemWindows(false);
    marco = new FrameLayout(this); marco.setBackgroundColor(Color.parseColor("#0b1211")); setContentView(marco);
    marco.setOnApplyWindowInsetsListener((v, i) -> {
      Insets s = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
      v.setPadding(s.left, s.top, s.right, s.bottom); return WindowInsets.CONSUMED;
    });
    crear(); guardarRecibidos(getIntent()); web.loadUrl(APP);
  }

  void crear() {
    web = new WebView(this); web.setBackgroundColor(Color.parseColor("#0b1211")); marco.removeAllViews(); marco.addView(web, new FrameLayout.LayoutParams(-1, -1));
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); s.setTextZoom(100);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER); web.addJavascriptInterface(new Puente(), "RevelaAndroid");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        String u = r.getUrl().toString();
        if (u.startsWith(APP)) return false;
        if ("https".equals(r.getUrl().getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException e) { /* sin navegador */ }
        return true;
      }
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        String u = r.getUrl().toString(), p = APP + "_recibido/";
        if (!u.startsWith(p)) return null;
        Uri x = recibidos.remove(u.substring(p.length()));
        try { return new WebResourceResponse(getContentResolver().getType(x), null, 200, "OK", new HashMap<>(), getContentResolver().openInputStream(x)); }
        catch (Exception e) { return new WebResourceResponse("text/plain", "utf-8", 404, "No", new HashMap<>(), new ByteArrayInputStream(new byte[0])); }
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (!r.isForMainFrame()) return; lista = false;
        try (InputStream i = getAssets().open("sin-conexion.html")) { v.loadDataWithBaseURL(null, new String(i.readAllBytes(), "UTF-8"), "text/html", "utf-8", null); } catch (IOException x) { /* incluido en la app */ }
      }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
        marco.removeView(v); v.destroy(); lista = false; crear(); web.loadUrl(APP);
        Toast.makeText(Principal.this, "El teléfono se quedó sin memoria. Prueba con un video más corto.", Toast.LENGTH_LONG).show(); return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (alElegir != null) alElegir.onReceiveValue(null); alElegir = cb;
        Set<String> t = new LinkedHashSet<>(); boolean otros = false;
        for (String a : p.getAcceptTypes()) for (String x : a.split(",")) { x = x.trim(); if (x.endsWith("/*")) t.add(x); else if (!x.isEmpty()) otros = true; }
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(t.size() == 1 && !otros ? t.iterator().next() : "*/*");
        if (!t.isEmpty() && t.size() > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, t.toArray(new String[0]));
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
        try { startActivityForResult(i, ELEGIR); } catch (ActivityNotFoundException e) { alElegir = null; return false; }
        return true;
      }
    });
  }

  @Override protected void onActivityResult(int q, int r, Intent d) {
    super.onActivityResult(q, r, d); if (q != ELEGIR || alElegir == null) return;
    List<Uri> l = new ArrayList<>();
    if (r == RESULT_OK && d != null) { ClipData c = d.getClipData(); if (c != null) for (int i = 0; i < c.getItemCount(); i++) l.add(c.getItemAt(i).getUri()); else if (d.getData() != null) l.add(d.getData()); }
    alElegir.onReceiveValue(l.isEmpty() ? null : l.toArray(new Uri[0])); alElegir = null;
  }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); guardarRecibidos(i); entregar(); }

  // Fotos y videos que llegan desde Compartir o Abrir con
  void guardarRecibidos(Intent i) {
    if (i == null || i.getAction() == null) return; List<Uri> l = new ArrayList<>();
    switch (i.getAction()) {
      case Intent.ACTION_VIEW: case Intent.ACTION_EDIT: if (i.getData() != null) l.add(i.getData()); break;
      case Intent.ACTION_SEND: { Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM); if (u != null) l.add(u); break; }
      case Intent.ACTION_SEND_MULTIPLE: { List<Uri> m = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (m != null) l.addAll(m); break; }
      default: return;
    }
    for (Uri u : l) if ("content".equals(u.getScheme()) && !getPackageName().equals(u.getAuthority())) try {
      String id = UUID.randomUUID().toString(), t = getContentResolver().getType(u); recibidos.put(id, u);
      porEntregar.put(new JSONObject().put("id", id).put("nombre", nombre(u)).put("tipo", t == null ? "" : t));
    } catch (JSONException e) { /* no ocurre */ }
    setIntent(new Intent());
  }
  String nombre(Uri u) {
    try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0); } catch (Exception e) { /* sin nombre */ }
    return "archivo";
  }
  void entregar() { if (!lista || porEntregar.length() == 0) return; web.evaluateJavascript("recibirDeAndroid(" + porEntregar + ")", null); porEntregar = new JSONArray(); }

  @Override public void onBackPressed() {
    web.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(!d)return 0;(d.querySelector('.cerrar')||d.querySelector('button')).click();return 1})()", r -> { if (!"1".equals(r)) moveTaskToBack(true); });
  }
  @Override protected void onPause() { super.onPause(); web.onPause(); CookieManager.getInstance().flush(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

  /** Lo que la página puede pedirle al teléfono. */
  class Puente {
    class Salida { Uri uri; OutputStream o; String tipo; }
    final Map<String, Salida> abiertas = new ConcurrentHashMap<>();

    @JavascriptInterface public String version() { return "2.0.0"; }
    @JavascriptInterface public void lista() { runOnUiThread(() -> { lista = true; entregar(); }); }
    @JavascriptInterface public void despierta(boolean si) { runOnUiThread(() -> { if (si) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }); }

    @JavascriptInterface public String abrir(String nombre, String tipo) {
      try {
        boolean v = tipo.startsWith("video/"), f = tipo.startsWith("image/"); ContentValues c = new ContentValues();
        c.put(MediaStore.MediaColumns.DISPLAY_NAME, nombre.replaceAll("[\\\\/:*?\"<>|]", "_")); c.put(MediaStore.MediaColumns.MIME_TYPE, tipo); c.put(MediaStore.MediaColumns.IS_PENDING, 1);
        c.put(MediaStore.MediaColumns.RELATIVE_PATH, (v ? Environment.DIRECTORY_MOVIES : f ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS) + "/Revela");
        Salida s = new Salida(); s.tipo = tipo;
        s.uri = getContentResolver().insert(v ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : f ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI, c);
        s.o = new BufferedOutputStream(getContentResolver().openOutputStream(s.uri), 1 << 20); String id = UUID.randomUUID().toString(); abiertas.put(id, s); return id;
      } catch (Exception e) { return ""; }
    }
    @JavascriptInterface public boolean escribir(String id, String datos) {
      Salida s = abiertas.get(id); if (s == null) return false;
      try { s.o.write(Base64.decode(datos, Base64.NO_WRAP)); return true; }
      catch (IOException e) { try { s.o.close(); } catch (IOException x) { /* ya cerrada */ } getContentResolver().delete(s.uri, null, null); abiertas.remove(id); return false; }
    }
    @JavascriptInterface public void cerrar(String id, boolean compartir) {
      Salida s = abiertas.remove(id); if (s == null) return;
      try { s.o.close(); } catch (IOException e) { return; }
      ContentValues c = new ContentValues(); c.put(MediaStore.MediaColumns.IS_PENDING, 0); getContentResolver().update(s.uri, c, null, null);
      if (compartir) runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType(s.tipo).putExtra(Intent.EXTRA_STREAM, s.uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Compartir")));
      else runOnUiThread(() -> Toast.makeText(Principal.this, s.tipo.startsWith("image/") || s.tipo.startsWith("video/") ? "Guardado en tu galería" : "Guardado en Descargas", Toast.LENGTH_SHORT).show());
    }
  }
}
