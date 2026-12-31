/* Motor de imagen de Lueur (WebGL2). Sirve para fotos y para cada cuadro de un video.
   Etapas: color -> suavidad -> movimiento -> resplandor -> composición con grano.
   Todos los tamaños son relativos a la foto, así la vista previa y el archivo final coinciden. */
(function () {
  'use strict';

  const VERT = `#version 300 es
  in vec2 p; out vec2 uv; out vec2 uvE; uniform float voltear;
  void main(){ uv = p*.5+.5; if(voltear>.5) uv.y = 1.-uv.y; uvE = uv; gl_Position = vec4(p,0.,1.); }`;

  const CAB = `#version 300 es
  precision highp float; precision highp sampler3D;
  in vec2 uv, uvE; out vec4 sal;
  const vec3 LUMA = vec3(.2126,.7152,.0722);
  `;

  const COLOR = CAB + `
  uniform sampler2D foto, curva; uniform sampler3D lut;
  uniform float lutN, lutMezcla;
  uniform vec4 corte; uniform int giro; uniform float espejo, reflejo, reflejoEje, doble;
  uniform float exposicion, contraste, luces, sombras, blancos, negros, temperatura, tinte, intensidad, saturacion, densidad;
  uniform vec3 hsl[8];
  uniform vec3 tonoSombras, tonoMedios, tonoLuces;

  float tono(vec3 c, float mx, float d){
    float h = mx==c.r ? mod((c.g-c.b)/d,6.) : mx==c.g ? (c.b-c.r)/d+2. : (c.r-c.g)/d+4.;
    return h*60.;
  }
  vec3 puro(float h){ return clamp(abs(mod(h/60.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }

  void main(){
    vec2 z = uv; float cielo = 1.;
    if(reflejo>0.){
      // La mitad de arriba repite la de abajo, puesta de cabeza
      float d = abs(uv.y-.5);
      z.y = doble>.5 ? d*2. : reflejoEje*.5+d;
      if(uv.y<.5) cielo = .3+.7*reflejo;
    }
    vec2 q = corte.xy + z*corte.zw;
    if(espejo>.5) q.x = 1.-q.x;
    if(giro==1) q = vec2(q.y,1.-q.x); else if(giro==2) q = 1.-q; else if(giro==3) q = vec2(1.-q.y,q.x);
    vec3 c = pow(texture(foto,q).rgb, vec3(2.2))*cielo*cielo;
    c *= vec3(1.+.35*temperatura+.08*tinte, 1.-.18*tinte, 1.-.35*temperatura+.08*tinte);
    c *= exp2(exposicion);
    c = mix(c, 1.-exp(-c*1.6), smoothstep(.0,2.,exposicion)*smoothstep(.4,1.5,c));
    vec3 g = pow(clamp(c,0.,1.), vec3(1./2.2));

    float l = dot(g,LUMA);
    float d = sombras*1.1*l*(1.-l)*(1.-l)*(1.-l) + luces*.28*smoothstep(.35,1.,l);
    g *= (l+d)/max(l,1e-3);
    g += contraste*1.5*(g-.5)*g*(1.-g);
    l = clamp(dot(g,LUMA),0.,1.);
    g *= 1.+blancos*.22*l;
    g += negros*.14*pow(1.-l,3.);
    g = clamp(g,0.,1.);

    float mx = max(g.r,max(g.g,g.b)), mn = min(g.r,min(g.g,g.b)), dif = mx-mn;
    float s = dif/max(mx,1e-3);
    if(dif>1e-4){
      float h = tono(g,mx,dif);
      float centros[9] = float[9](0.,30.,60.,120.,180.,240.,285.,325.,360.);
      vec3 a = vec3(0.);
      for(int i=0;i<8;i++) if(h>=centros[i] && h<=centros[i+1]){
        float t = (h-centros[i])/(centros[i+1]-centros[i]);
        a = mix(hsl[i], hsl[i==7?0:i+1], smoothstep(0.,1.,t)); break;
      }
      float s2 = clamp(s*(1.+a.y),0.,1.), v2 = clamp(mx*(1.+a.z*.5*s),0.,1.);
      vec3 n = v2*mix(vec3(1.), puro(mod(h+a.x*30.+360.,360.)), s2);
      g = mix(g, n, step(1e-5, dot(abs(a),vec3(1.))));
    }
    l = dot(g,LUMA);
    g = mix(vec3(l), g, max(0., 1.+saturacion+intensidad*(1.-s)*.9));
    g = clamp(g,0.,1.);
    // Densidad: los colores fuertes se oscurecen como en los tintes de una película
    float mx2 = max(g.r,max(g.g,g.b)), s3 = (mx2-min(g.r,min(g.g,g.b)))/max(mx2,1e-3);
    g = pow(max(g,0.), vec3(1.+densidad*.75*smoothstep(.1,1.,s3)*(1.-mx2*.45)));

    g = vec3(texture(curva,vec2((g.r*255.+.5)/256.,.5)).r,
             texture(curva,vec2((g.g*255.+.5)/256.,.5)).g,
             texture(curva,vec2((g.b*255.+.5)/256.,.5)).b);

    l = dot(g,LUMA);
    float ws = pow(1.-l,2.), wl = l*l, wm = 1.-ws-wl;
    vec3 t = vec3(0.);
    t += (puro(tonoSombras.x)-dot(puro(tonoSombras.x),LUMA))*tonoSombras.y*ws;
    t += (puro(tonoMedios.x)-dot(puro(tonoMedios.x),LUMA))*tonoMedios.y*wm;
    t += (puro(tonoLuces.x)-dot(puro(tonoLuces.x),LUMA))*tonoLuces.y*wl;
    g = clamp(g + t*.32*smoothstep(0.,.12,l)*(1.-smoothstep(.93,1.,l)*.6), 0.,1.);

    if(lutMezcla>0.) g = mix(g, texture(lut, (g*(lutN-1.)+.5)/lutN).rgb, lutMezcla);
    sal = vec4(g,1.);
  }`;

  // Desenfoque gaussiano en una dirección
  const BLUR = CAB + `
  uniform sampler2D t; uniform vec2 paso;
  void main(){
    vec3 a = vec3(0.); float w = 0.;
    for(int i=-12;i<=12;i++){ float x = float(i)/12.; float k = exp(-x*x*4.5)-.0111; a += texture(t,uv+paso*x).rgb*k; w += k; }
    sal = vec4(a/w,1.);
  }`;

  const MOVER = CAB + `
  uniform sampler2D t; uniform vec2 paso;
  void main(){
    vec3 a = vec3(0.);
    for(int i=0;i<32;i++) a += pow(texture(t,uv+paso*((float(i)+.5)/32.-.5)).rgb, vec3(2.2));
    sal = vec4(pow(a/32.,vec3(1./2.2)),1.);
  }`;

  // Larga exposición: lo de abajo queda barrido de lado y lo de arriba, nítido
  const ESTELA = CAB + `
  uniform sampler2D t; uniform float largo, borde, quieto; uniform int n;
  void main(){
    vec3 c = texture(t,uv).rgb;
    float k = smoothstep(borde-.05, borde+.09, uv.y);
    if(k<=0.){ sal = vec4(c,1.); return; }
    vec3 a = vec3(0.); float p = 0.;
    for(int i=0;i<n;i++){ float x = (float(i)+.5)/float(n)*2.-1., w = 1.-.55*x*x; a += pow(texture(t,uv+vec2(x*.5*largo*k,0.)).rgb, vec3(2.2))*w; p += w; }
    // Queda un poco de la imagen quieta, como el piso que se ve a través de la gente
    a = mix(a/p, pow(c,vec3(2.2)), mix(1.,quieto,k));
    sal = vec4(pow(a,vec3(1./2.2)),1.);
  }`;

  const BRILLO = CAB + `
  uniform sampler2D t; uniform float umbral; uniform vec2 px;
  void main(){
    vec3 a = vec3(0.);
    for(int y=0;y<4;y++) for(int x=0;x<4;x++){
      vec3 c = texture(t, uv+(vec2(x,y)-1.5)*px).rgb;
      float m = max(c.r,max(c.g,c.b));
      a += vec3(smoothstep(umbral, min(umbral+.3,1.02), m)*m*m);
    }
    sal = vec4(a/16.,1.);
  }`;

  const FINAL = CAB + `
  uniform sampler2D t, h1, h2, h3, d, s;
  uniform float tiempo, polvo, rayas, vhs, fuga, fugaTono, brillo;
  uniform float nitidez, claridad, difusion, destello, destelloTono, aberracion, mono;
  uniform float halo, tonoHalo, lavado, vineta, grano, granoTam, granoColor, semilla; uniform vec2 tam;
  vec3 puro(float h){ return clamp(abs(mod(h/60.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }
  float azar(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float gauss(vec2 p){ return azar(p)+azar(p+71.7)+azar(p+139.3)-1.5; }
  float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(gauss(i),gauss(i+vec2(1,0)),f.x), mix(gauss(i+vec2(0,1)),gauss(i+vec2(1,1)),f.x), f.y); }
  // Motas y pelos que caen sobre la película; cada uno dura unos cuadros
  float mota(vec2 q, vec2 ext, float i){
    float s = mod(floor(tiempo*7.+i*.37)*1.7+i*13.1, 991.);
    if(azar(vec2(s+4.,i+2.)) > .12+polvo*.75) return 0.;
    float ang = azar(vec2(i+3.,s+5.))*6.283, r = mix(.0016,.0085,pow(azar(vec2(i+11.,s)),2.5));
    vec2 d = q-vec2(azar(vec2(i,s)),azar(vec2(s,i+7.)))*ext;
    d = vec2(d.x*cos(ang)+d.y*sin(ang), d.y*cos(ang)-d.x*sin(ang));
    if(azar(vec2(s+2.,i)) < .34){
      float L = max(r,.003)*7.; d.y -= sin(d.x/L*2.3+i)*L*.35;
      return (1.-smoothstep(.0005,.0013,abs(d.y)))*(1.-smoothstep(L*.8,L,abs(d.x)))*.8;
    }
    d.x *= mix(.4,1.,azar(vec2(i,s+9.))); d += ruido(q*240.+i)*.3*r;
    return 1.-smoothstep(r*.7,r*1.05,length(d));
  }
  void main(){
    vec2 uv = uvE;
    if(vhs>0.){
      float f = floor(uv.y*260.), b = fract(uv.y*.7-tiempo*.13);
      uv.x += (azar(vec2(f,mod(floor(tiempo*24.),719.)))-.5)*.0026*vhs;
      uv.x += smoothstep(0.,.03,b)*smoothstep(.07,.03,b)*(azar(vec2(f,mod(floor(tiempo*24.),719.)+3.))-.5)*.06*vhs;
    }
    vec2 centro = uv-.5, corr = centro*dot(centro,centro)*aberracion*.028;
    vec3 a = vec3(texture(t,uv-corr).r, texture(t,uv).g, texture(t,uv+corr).b);
    if(vhs>0.){
      vec3 cr = vec3(0.); for(int i=-3;i<=3;i++) cr += texture(t,uv+vec2(float(i)*.0035+.004,0.)).rgb; cr /= 7.;
      a = mix(a, vec3(dot(a,LUMA))+(cr-dot(cr,LUMA))*1.15, vhs);
      a *= 1.-.09*vhs*(.5+.5*sin(uv.y*260.*6.283))*step(500.,tam.y);
    }
    if(nitidez>0.){
      vec2 e = max(vec2(max(tam.x,tam.y)/2200.),1.)/tam;
      vec3 v = (texture(t,uv+vec2(e.x,0.)).rgb+texture(t,uv-vec2(e.x,0.)).rgb+texture(t,uv+vec2(0.,e.y)).rgb+texture(t,uv-vec2(0.,e.y)).rgb)*.25;
      a += clamp(dot(texture(t,uv).rgb-v,LUMA),-.12,.12)*nitidez*1.6;
    }
    vec3 bor = texture(d,uv).rgb;
    if(claridad!=0.){ float la = dot(a,LUMA); a += (la-dot(bor,LUMA))*claridad*.55*smoothstep(0.,.25,la)*(1.-smoothstep(.75,1.,la)); }
    a = clamp(a,0.,1.);
    if(difusion>0.){
      vec3 nie = pow(bor,vec3(1.25));
      a = mix(a, 1.-(1.-a)*(1.-nie*.85), difusion*.62);
      a = mix(a, bor, difusion*.10);
    }
    vec3 c = pow(a, vec3(2.2))*brillo;
    if(fuga>0.){
      vec2 z = vec2(uv.x,uv.y);
      float f = smoothstep(.85,0.,length((z-vec2(1.08+.12*sin(tiempo*.53),.3+.28*sin(tiempo*.37)))*vec2(1.25,.75)))
              + .7*smoothstep(.5,0.,length((z-vec2(-.08+.08*sin(tiempo*.41+2.),.75+.2*sin(tiempo*.29)))*vec2(1.4,.8)));
      c = 1.-(1.-clamp(c,0.,1.))*exp(-(puro(fugaTono)*.9+.1)*f*f*fuga*1.7);
    }
    if(destello>0.) c = 1.-(1.-clamp(c,0.,1.))*exp(-texture(s,uv).rgb*(puro(destelloTono)*.85+.15)*destello*2.6);
    if(halo>0.){
      vec3 k = pow(puro(tonoHalo),vec3(1.6))*vec3(1.,.8,.8)+vec3(0.,.02,.01);
      k = mix(k, vec3(.62), mono);
      vec3 b = texture(h1,uv).rgb*.55 + texture(h2,uv).rgb*.75 + texture(h3,uv).rgb*.9;
      c = 1.-(1.-clamp(c,0.,1.))*exp(-b*k*halo*1.5);
    }
    vec3 g = pow(clamp(c,0.,1.), vec3(1./2.2));
    float l = max(g.r,max(g.g,g.b));
    g = g*(1.-.06*lavado) + pow(1.-l,2.5)*lavado*vec3(.075,.105,.1);
    vec2 v = uv-.5; v.x *= mix(1., tam.x/tam.y, .5); float r = smoothstep(.25,.95,length(v)*1.25);
    g = vineta<0. ? g*(1.+vineta*.85*r) : mix(g, vec3(1.), vineta*.7*r);
    if(grano>0.){
      float lado = max(tam.x,tam.y), celdas = mix(1900.,620.,granoTam);
      vec2 p = uv*tam/lado*celdas+semilla;
      float visible = clamp(lado/celdas,.3,1.); // en vistas pequeñas el grano se promedia
      float n = ruido(p)*.8 + ruido(p*.47+9.)*.45*granoColor;
      vec3 cr = vec3(ruido(p+31.), ruido(p+57.), ruido(p+83.))*.28*granoColor;
      g += (n+cr)*grano*visible*.17*(1.15-.75*l);
    }
    if(polvo>0. || rayas>0.){
      vec2 ext = tam/max(tam.x,tam.y), q = uvE*ext;
      if(polvo>0.) for(int i=0;i<9;i++){ float m = mota(q,ext,float(i)); g = i==4 ? mix(g, max(g,vec3(.78,.77,.74)), m*.7) : mix(g, vec3(.055,.05,.055), m*.86); }
      if(rayas>0.) for(int i=0;i<4;i++){
        float s = mod(floor(tiempo*(3.+float(i)))+float(i)*17., 883.);
        if(azar(vec2(s,3.+float(i))) < rayas*.8){ float x = azar(vec2(s*.5+float(i),8.))+.0012*sin(uvE.y*9.+s); g += (1.-smoothstep(.0003,.0011,abs(uvE.x-x)))*rayas*.3*(.6+.4*ruido(vec2(s,uvE.y*30.))); }
      }
    }
    sal = vec4(clamp(g,0.,1.),1.);
  }`;

  class Motor {
    constructor(lienzo) {
      const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
      if (!gl) throw new Error('Este navegador no tiene WebGL 2. Actualízalo o prueba con Safari o Chrome.');
      this.gl = gl; this.lienzo = lienzo;
      this.flotante = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      // En computadoras se trabaja hasta 6144 px; en celulares, 4096 para no agotar la memoria
      this.maximo = Math.min(matchMedia('(pointer: coarse)').matches ? 4096 : 6144, gl.getParameter(gl.MAX_TEXTURE_SIZE));
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.prog = {};
      for (const [n, f] of Object.entries({ COLOR, BLUR, MOVER, ESTELA, BRILLO, FINAL })) this.prog[n] = this.compilar(f);
      this.destinos = {}; this.luts = new Map();
      this.texCurva = this.textura(gl.TEXTURE_2D);
      this.lutVacia = this.subirLut({ n: 2, datos: new Float32Array(24) });
    }

    compilar(frag) {
      const gl = this.gl, p = gl.createProgram();
      for (const [tipo, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
        const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = { loc: gl.getUniformLocation(p, a.name), tipo: a.type };
      }
      return { p, u };
    }

    textura(tipo) {
      const gl = this.gl, t = gl.createTexture(); gl.bindTexture(tipo, t);
      for (const e of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(tipo, e, gl.CLAMP_TO_EDGE);
      gl.texParameteri(tipo, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(tipo, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    }

    ponerFoto(fuente, ancho, alto) {
      const gl = this.gl;
      if (this.foto) gl.deleteTexture(this.foto.t);
      const t = this.textura(gl.TEXTURE_2D);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, fuente);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      this.foto = { t, ancho, alto };
    }

    // Cuadro de video: reutiliza la textura para no perder tiempo en cada cuadro
    ponerCuadro(fuente, ancho, alto) {
      const gl = this.gl, f = this.foto;
      if (!f || !f.video) { if (f) gl.deleteTexture(f.t); this.foto = { t: this.textura(gl.TEXTURE_2D), video: true }; }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.foto.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, fuente);
      this.foto.ancho = ancho; this.foto.alto = alto;
    }

    subirLut({ n, datos }) {
      const gl = this.gl, t = this.textura(gl.TEXTURE_3D), v = new Float32Array(n * n * n * 4);
      for (let i = 0, j = 0; i < datos.length; i += 3) { v[j++] = datos[i]; v[j++] = datos[i + 1]; v[j++] = datos[i + 2]; v[j++] = 1; }
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, n, n, n, 0, gl.RGBA, gl.FLOAT, v);
      return { t, n };
    }

    destino(nombre, w, h) {
      const gl = this.gl; let d = this.destinos[nombre];
      w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
      if (d && d.w === w && d.h === h) return d;
      if (d) { gl.deleteTexture(d.t); gl.deleteFramebuffer(d.f); }
      const t = this.textura(gl.TEXTURE_2D);
      if (this.flotante) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return (this.destinos[nombre] = { t, f, w, h });
    }

    // Suelta la memoria de los tamaños grandes que se usan al exportar
    liberar() {
      for (const d of Object.values(this.destinos)) { this.gl.deleteTexture(d.t); this.gl.deleteFramebuffer(d.f); }
      this.destinos = {};
    }

    pasar(nombre, dest, vals, texs) {
      const gl = this.gl, { p, u } = this.prog[nombre];
      gl.useProgram(p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dest ? dest.f : null);
      gl.viewport(0, 0, dest ? dest.w : this.lienzo.width, dest ? dest.h : this.lienzo.height);
      if (u.voltear) gl.uniform1f(u.voltear.loc, dest ? 0 : 1);
      let n = 0;
      for (const [k, t] of Object.entries(texs)) {
        if (!u[k]) continue;
        gl.activeTexture(gl.TEXTURE0 + n);
        gl.bindTexture(u[k].tipo === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, t);
        gl.uniform1i(u[k].loc, n++);
      }
      for (const [k, v] of Object.entries(vals)) {
        const q = u[k]; if (!q) continue;
        if (q.tipo === gl.FLOAT) gl.uniform1f(q.loc, v);
        else if (q.tipo === gl.INT) gl.uniform1i(q.loc, v);
        else if (q.tipo === gl.FLOAT_VEC2) gl.uniform2fv(q.loc, v);
        else if (q.tipo === gl.FLOAT_VEC3) gl.uniform3fv(q.loc, v);
        else if (q.tipo === gl.FLOAT_VEC4) gl.uniform4fv(q.loc, v);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    /* v: valores efectivos, geo: recorte, curva: Float32Array(1024), lut: {t,n} */
    dibujar(w, h, v, geo, curva, lut, lutMezcla, tiempo = 0) {
      const gl = this.gl, paso = Math.floor(tiempo * 24) % 4096;
      const onda = (a, b) => Math.sin(paso * a) * .6 + Math.sin(paso * b + 1.3) * .4;
      let corte = geo.corte;
      if (v.vibracion > 0 && tiempo > 0) {
        // La película tiembla en el proyector: se acerca apenas para no mostrar el borde
        const k = v.vibracion / 100 * .012, [x, y, cw, ch] = corte;
        corte = [x + cw * (k + k * .45 * onda(.9, 2.3)), y + ch * (k + k * .9 * onda(1.7, .61)), cw * (1 - 2 * k), ch * (1 - 2 * k)];
      }
      if (this.lienzo.width !== w) this.lienzo.width = w;
      if (this.lienzo.height !== h) this.lienzo.height = h;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texCurva);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 256, 1, 0, gl.RGBA, gl.FLOAT, curva);
      const L = lut || this.lutVacia, P = 100, lado = Math.max(w, h);
      const hsl = new Float32Array(24);
      for (let i = 0; i < 8; i++) { hsl[i * 3] = v['tono' + i] / P; hsl[i * 3 + 1] = v['sat' + i] / P; hsl[i * 3 + 2] = v['lum' + i] / P; }

      let a = this.destino('a', w, h), b = this.destino('b', w, h);
      this.pasar('COLOR', a, {
        corte, giro: geo.giro, espejo: geo.espejo ? 1 : 0, reflejo: v.reflejo / P, reflejoEje: v.reflejoEje / P, doble: geo.doble ? 1 : 0,
        exposicion: v.exposicion, contraste: v.contraste / P, luces: v.luces / P, sombras: v.sombras / P,
        blancos: v.blancos / P, negros: v.negros / P, temperatura: v.temperatura / P, tinte: v.tinte / P,
        intensidad: v.intensidad / P, saturacion: v.saturacion / P, densidad: v.densidad / P, hsl,
        tonoSombras: [v.gsTono, v.gsSat / P, 0], tonoMedios: [v.gmTono, v.gmSat / P, 0], tonoLuces: [v.glTono, v.glSat / P, 0],
        lutN: L.n, lutMezcla: lut ? lutMezcla : 0
      }, { foto: this.foto.t, curva: this.texCurva, lut: L.t });

      if (v.suavidad > 0) {
        const r = v.suavidad / P * lado * .007;
        this.pasar('BLUR', b, { paso: [r / w, 0] }, { t: a.t });
        this.pasar('BLUR', a, { paso: [0, r / h] }, { t: b.t });
      }
      if (v.movimiento > 0) {
        const r = v.movimiento / P * lado * .06, g = v.angulo * Math.PI / 180;
        this.pasar('MOVER', b, { paso: [Math.cos(g) * r / w, -Math.sin(g) * r / h] }, { t: a.t });
        [a, b] = [b, a];
      }
      if (v.estela > 0) {
        const largo = v.estela / P * lado * .2 / w, borde = 1 - v.estelaAlto / P;
        this.pasar('ESTELA', b, { largo, borde, quieto: .26, n: 36 }, { t: a.t });
        this.pasar('ESTELA', a, { largo: largo / 18, borde, quieto: 0, n: 8 }, { t: b.t });
      }

      const q = { d: a.t, s: a.t }, eb = Math.min(1, 480 / lado), bw = w * eb, bh = h * eb;
      if (v.difusion > 0 || v.claridad) {
        const d1 = this.destino('d1', bw, bh), d2 = this.destino('d2', bw, bh), r = .035 * lado;
        this.pasar('BLUR', d1, { paso: [r / w, 0] }, { t: a.t });
        this.pasar('BLUR', d2, { paso: [0, r / h] }, { t: d1.t }); q.d = d2.t;
      }
      if (v.destello > 0) {
        const s0 = this.destino('s0', bw, bh), s1 = this.destino('s1', bw, bh);
        this.pasar('BRILLO', s0, { umbral: Math.min(.9, v.umbral / P + .14), px: [1 / bw / 4, 1 / bh / 4] }, { t: a.t });
        this.pasar('BLUR', s1, { paso: [.26 * lado / w, 0] }, { t: s0.t });
        this.pasar('BLUR', s0, { paso: [.03 * lado / w, 0] }, { t: s1.t }); q.s = s0.t;
      }
      const usar = v.halo > 0;
      if (usar) {
        const e = Math.min(1, 480 / lado), hw = w * e, hh = h * e;
        const h0 = this.destino('h0', hw, hh);
        this.pasar('BRILLO', h0, { umbral: v.umbral / P, px: [1 / hw / 4, 1 / hh / 4] }, { t: a.t });
        let entrada = h0;
        [.012, .04, .13].forEach((k, i) => {
          const r = k * lado * (.4 + v.haloTam / P * 1.2), x = this.destino('x' + i, hw, hh), y = this.destino('y' + i, hw, hh);
          this.pasar('BLUR', x, { paso: [r / w, 0] }, { t: entrada.t });
          this.pasar('BLUR', y, { paso: [0, r / h] }, { t: x.t });
          entrada = y; q['h' + (i + 1)] = y.t;
        });
      } else q.h1 = q.h2 = q.h3 = a.t;

      this.pasar('FINAL', null, {
        halo: usar ? v.halo / P * 2.4 : 0, tonoHalo: v.haloTono, nitidez: v.nitidez / P, claridad: v.claridad / P, difusion: v.difusion / P,
        destello: v.destello / P, destelloTono: v.destelloTono, aberracion: v.aberracion / P, mono: v.saturacion <= -99 ? 1 : 0,
        lavado: v.lavado / P, vineta: v.vineta / P,
        grano: v.grano / P, granoTam: v.granoTam / P, granoColor: (v.granoColor ?? 100) / P, semilla: 17 + (paso * 37.31) % 613, tam: [w, h],
        tiempo: tiempo % 600, polvo: v.polvo / P, rayas: v.rayas / P, vhs: v.vhs / P, fuga: v.fuga / P, fugaTono: v.fugaTono,
        brillo: tiempo > 0 ? 1 + v.parpadeo / P * .3 * onda(2.9, 4.7) : 1
      }, { t: a.t, ...q });
    }
  }

  window.Motor = Motor;
})();
