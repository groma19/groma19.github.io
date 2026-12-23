const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const smoother = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const backOut = t => { t = clamp(t) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t; };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const quat = (ax, ay, az, a) => { const s = Math.sin(a / 2); return [ax * s, ay * s, az * s, Math.cos(a / 2)]; };
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const Q0 = [0, 0, 0, 1];

const MAT = { bg: 0, line: 1, hatch: 2, paper: 3, dark: 4, a: 5, b: 6, c: 7, dim: 8, grid: 9, ray: 10, edge: 11, pen: 12 };

const Render = (() => {
  const STRIDE = 16, WORLDS = 8, SHADOW = 2048;
  const meshes = {};
  let gl, canvas, progs = {}, fbo = {}, tex = {}, vaoFull, W = 1, H = 1, cs = 1, gw = 1, gh = 1, quality = 0;
  let palette = new Uint8Array(16 * WORLDS * 4), paletteDirty = true;

  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aP;
  layout(location=1) in vec4 aN;
  layout(location=2) in vec4 aL;
  layout(location=3) in vec4 r0;
  layout(location=4) in vec4 r1;
  layout(location=5) in vec4 r2;
  layout(location=6) in vec4 aE;
  uniform mat4 uVP,uSM;
  out vec3 vW,vN,vS;
  flat out vec4 vE;
  void main(){
    vec3 p=aP;
  #ifdef LETTER
    p.xy=aE.z<1.?mix(aL.xy,aP.xy,aE.z):mix(aP.xy,aL.zw,aE.z-1.);
  #endif
    vec4 h=vec4(p,1.);
    vW=vec3(dot(r0,h),dot(r1,h),dot(r2,h));
    vec3 a=vec3(r0.x,r1.x,r2.x),b=vec3(r0.y,r1.y,r2.y),c=vec3(r0.z,r1.z,r2.z);
    vN=a*(aN.x/max(dot(a,a),1e-9))+b*(aN.y/max(dot(b,b),1e-9))+c*(aN.z/max(dot(c,c),1e-9));
    vE=vec4(aE.x,fract(aE.y+aN.w*.381),aE.zw);
  #ifdef SHADOW
    gl_Position=uSM*vec4(vW,1.);
  #else
    gl_Position=uVP*vec4(vW,1.);
    vS=(uSM*vec4(vW,1.)).xyz*.5+.5;
  #endif
  }`;

  const FS_DEPTH = `#version 300 es
  precision mediump float;
  void main(){}`;

  const FS_G = `#version 300 es
  precision highp float;
  precision highp sampler2DShadow;
  in vec3 vW,vN,vS;
  flat in vec4 vE;
  uniform sampler2DShadow uShadow;
  uniform vec3 uEye,uSun,uVX,uVY;
  uniform float uTexel;
  layout(location=0) out vec4 o0;
  layout(location=1) out vec4 o1;
  void main(){
  #ifdef LETTER
    vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));
  #else
    vec3 n=normalize(vN);
  #endif
    if(dot(n,uEye-vW)<0.)n=-n;
    float d=dot(n,uSun),s=0.;
    vec3 q=vS;q.z-=.0009+.0022*(1.-clamp(d,0.,1.));
    if(any(lessThan(q.xy,vec2(.002)))||any(greaterThan(q.xy,vec2(.998)))||q.z>1.)s=1.;
    else for(int i=0;i<4;i++)s+=.25*texture(uShadow,vec3(q.xy+(vec2(i&1,i>>1)-.5)*uTexel*1.6,q.z));
    float lit=clamp(d*1.25,0.,1.)*s;
    float shade=1.-lit*.92-.12*(n.y*.5+.5);
  #ifdef GROUND
    shade=(1.-s)*.8;
    o0=vec4(.5,.5,0.,shade*vE.w);
  #else
    o0=vec4(dot(n,uVX)*.5+.5,dot(n,uVY)*.5+.5,vE.y*.98+.02,clamp(shade+vE.w,0.,1.));
  #endif
    o1=vec4(vE.x/16.,0.,0.,1.);
  }`;

  const VS_FULL = `#version 300 es
  void main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}`;

  const FS_INK = `#version 300 es
  precision highp float;
  uniform sampler2D uA,uB,uPal;
  uniform vec2 uR,uSlip,uRay;
  uniform float uS,uT,uScroll,uRev,uLine,uTurn;
  uniform float uY[${WORLDS}];
  uniform vec4 uStyle[${WORLDS}];
  out vec4 o;
  int world=0;
  vec3 pal(int m){return texelFetch(uPal,ivec2(m,world),0).rgb;}
  float h1(float n){return fract(sin(n*91.345)*47453.5453);}
  float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
  vec2 rack(float x){
    float f=abs(fract(x/56.)-.5)*56.,a=9.,b=19.,h=17.;
    return vec2(clamp((f-a)/(b-a),0.,1.)*h,f>a&&f<b?h/(b-a):0.);}
  float stripes(vec2 p,float ang,float pitch,float th){
    float f=abs(fract(dot(p,vec2(cos(ang),sin(ang)))/pitch)-.5)*2.,aa=1.6/(pitch*uS);
    return 1.-smoothstep(th-aa,th+aa,f);}
  float rule(float v,float pitch,float w){float d=abs(fract(v/pitch+.5)-.5)*pitch;return 1.-smoothstep(w*.5,w*.5+1./uS,d);}
  vec3 ground(vec2 p){
    vec3 c=pal(0),g=pal(9);
    vec4 st=uStyle[world];
    vec2 q=vec2(p.x,p.y+uScroll);
    if(st.y==1.){
      c=mix(c,g,max(rule(q.x,24.,1.),rule(q.y,24.,1.))*.35);
      c=mix(c,g,max(rule(q.x,120.,1.),rule(q.y,120.,1.))*.75);
    }else if(st.y==2.){
      float n=vn(q*.004+3.)*.6+vn(q*vec2(.03,.006))*.4;
      c=mix(c,g,smoothstep(.35,.85,n)*.55);
      c+=(vn(q*1.7)-.5)*.018;
    }else if(st.y==3.){
      vec2 d=abs(fract(q/28.)-.5)*28.;
      c=mix(c,g,1.-smoothstep(.9,.9+1./uS,length(d)));
    }else if(st.y==4.){
      c=mix(c,g,max(rule(q.x,14.,1.),rule(q.y,14.,1.))*.4);
      c=mix(c,g,max(rule(q.x,70.,1.2),rule(q.y,70.,1.2)));
    }
    if(st.z>0.){
      vec2 d=p-uRay;float a=atan(d.y,d.x)+uTurn,l=length(d);
      float k=fract(a*${(14 / Math.PI / 2).toFixed(6)})-.5,w=l*${(Math.PI * 2 / 14).toFixed(6)};
      float r=clamp((.25-abs(k))*w*uS+.5,0.,1.);
      c=mix(c,pal(10),r*st.z);
    }
    return c;}
  vec3 fill(vec2 p,vec2 uv){
    int m=int(texture(uB,uv).r*16.+.5);
    return m==0?ground(p):pal(m);}
  void main(){
    vec2 p=vec2(gl_FragCoord.x,uR.y-gl_FragCoord.y)/uS,uv=gl_FragCoord.xy/uR,px=uS/uR;
    float cut=1e5;
    for(int i=1;i<${WORLDS};i++){
      vec2 r=rack(p.x+uScroll*.22*(i%2==0?1.:-1.));
      float d=(p.y-uY[i]-r.x)/sqrt(1.+r.y*r.y);
      if(d>0.)world=i;
      if(abs(d)<abs(cut))cut=d;
    }
    vec4 st=uStyle[world];
    vec4 c=texture(uA,uv);
    float rad=uLine,sil=0.,cre=0.;
    for(int i=0;i<12;i++){
      float a=float(i)*.523599+.26;
      vec2 e=vec2(cos(a),sin(a));
      vec4 s=texture(uA,uv+e*rad*px);
      if(abs(s.z-c.z)>.0021)sil+=1.;
      vec4 k=texture(uA,uv+e*rad*.72*px);
      if(abs(k.z-c.z)<.0021&&c.z>.01&&distance(k.xy,c.xy)>.17)cre+=1.;
    }
    sil=smoothstep(.04,.27,sil/12.);
    cre=smoothstep(.06,.36,cre/12.);
    int m=int(texture(uB,uv).r*16.+.5);
    vec3 col=vec3(0.);
    vec2 slip=uSlip*px;
    for(int i=0;i<4;i++){
      vec2 j=(vec2(i&1,i>>1)-.5)*.5/uS;
      col+=.25*fill(p+j,uv+slip+j*px*vec2(1.,-1.));
    }
    float sh=c.w,pitch=st.w;
    float t1=smoothstep(.46,1.,sh);
    bool lit=m==3||m==5;
    vec3 hc=m==4?mix(pal(4),pal(8),.34):lit?pal(12):pal(2);
    col=mix(col,hc,stripes(p,.82,pitch,t1*.62)*step(.02,t1));
    col=mix(col,hc,stripes(p,-.7,pitch,smoothstep(.9,1.05,sh)*.42)*step(.9,sh));
    vec3 ink=pal(1);
    float chalk=1.;
    if(st.x>0.){float g=vn(p*1.35+7.)*.65+vn(p*3.1)*.35;chalk=mix(1.,smoothstep(.2,.52,g),st.x);}
    col=mix(col,m==4?mix(pal(4),pal(8),.8):lit?pal(12):ink,cre*.9*chalk);
    col=mix(col,lit?pal(12):ink,sil*chalk);
    if(uRev>.01&&st.z>0.){
      vec2 d=p-uRay;d.y*=1.5;float a=atan(d.y,d.x)*26.,l=length(d)/length(uR/uS)*2.;
      float id=floor(a),n=h1(id+floor(uT*18.)*17.);
      float w=1.-abs(fract(a)-.5)*2.;
      float k=smoothstep(1.4-uRev*.4+n*.7,2.2,l+w*.12)*step(.4,n);
      col=mix(col,ink,step(1.-k*1.6,w)*step(.001,k));
    }
    col=mix(pal(11),col,smoothstep(1.4,1.4+1./uS,abs(cut)));
    col+=(h2(gl_FragCoord.xy+fract(uT)*61.)-.5)*.022;
    o=vec4(col,1.);
  }`;

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs, def = '') {
    const p = gl.createProgram(), put = s => s.replace('#version 300 es', '#version 300 es\n' + def), u = {};
    gl.attachShader(p, shader(gl.VERTEX_SHADER, put(vs)));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, put(fs)));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  function upload(m) {
    m.vao = gl.createVertexArray();
    gl.bindVertexArray(m.vao);
    const vb = gl.createBuffer(), bytes = (m.letter ? 11 : 7) * 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, m.verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, bytes, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, bytes, 12);
    if (m.letter) { gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, bytes, 28); }
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW);
    m.ibuf = gl.createBuffer();
    m.room = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.ibuf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(3 + i);
      gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(3 + i, 1);
    }
    gl.bindVertexArray(null);
  }

  function define(name, verts, index, letter = false) {
    const m = meshes[name] = { verts: new Float32Array(verts), index: new Uint16Array(index), letter, data: new Float32Array(STRIDE * 16), n: 0 };
    if (gl) upload(m);
    return m;
  }

  function add(name, x, y, z, q, sx, sy, sz, mat, id = 0, width = 0, bias = 0) {
    const m = meshes[name], qx = q[0], qy = q[1], qz = q[2], qw = q[3];
    let o = m.n++ * STRIDE;
    if (o + STRIDE > m.data.length) { const d = new Float32Array(m.data.length * 2); d.set(m.data); m.data = d; }
    const d = m.data;
    d[o++] = (1 - 2 * (qy * qy + qz * qz)) * sx; d[o++] = 2 * (qx * qy - qz * qw) * sy; d[o++] = 2 * (qx * qz + qy * qw) * sz; d[o++] = x;
    d[o++] = 2 * (qx * qy + qz * qw) * sx; d[o++] = (1 - 2 * (qx * qx + qz * qz)) * sy; d[o++] = 2 * (qy * qz - qx * qw) * sz; d[o++] = y;
    d[o++] = 2 * (qx * qz - qy * qw) * sx; d[o++] = 2 * (qy * qz + qx * qw) * sy; d[o++] = (1 - 2 * (qx * qx + qy * qy)) * sz; d[o++] = z;
    d[o++] = mat; d[o++] = id; d[o++] = width; d[o] = bias;
  }

  function texture(internal, w, h, format, type, filter, compare) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (compare) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    return t;
  }

  function targets() {
    if (fbo.g) { gl.deleteFramebuffer(fbo.g); gl.deleteTexture(tex.a); gl.deleteTexture(tex.b); gl.deleteRenderbuffer(fbo.d); }
    tex.a = texture(gl.RGBA8, gw, gh, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
    tex.b = texture(gl.RGBA8, gw, gh, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
    fbo.d = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, fbo.d);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gw, gh);
    fbo.g = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.g);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.a, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, tex.b, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, fbo.d);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  }

  function init(cv) {
    canvas = cv;
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    fbo = {}; tex = {};
    progs = {
      g: program(VS, FS_G), gl: program(VS, FS_G, '#define LETTER'), gg: program(VS, FS_G, '#define GROUND'),
      s: program(VS, FS_DEPTH, '#define SHADOW'), sl: program(VS, FS_DEPTH, '#define SHADOW\n#define LETTER'),
      ink: program(VS_FULL, FS_INK)
    };
    vaoFull = gl.createVertexArray();
    tex.s = texture(gl.DEPTH_COMPONENT24, SHADOW, SHADOW, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR, true);
    fbo.s = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.s);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex.s, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    tex.p = texture(gl.RGBA8, 16, WORLDS, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
    paletteDirty = true;
    Object.values(meshes).forEach(upload);
    W = 0;
    return true;
  }

  const LEVELS = [[2, 1.5, 9.5e6], [1.5, 1.25, 6e6], [1.25, 1, 3.2e6], [1, 1, 2e6], [.75, 1, 1.2e6]];
  function resize(w, h) {
    const [maxDpr, over, cap] = LEVELS[quality];
    let s = Math.min(devicePixelRatio || 1, maxDpr);
    s *= Math.min(1, Math.sqrt(8.4e6 / (w * h * s * s)));
    if (quality > 2) s *= Math.min(1, Math.sqrt(cap / (w * h * s * s)));
    const cw = Math.round(w * s), ch = Math.round(h * s);
    let k = s < 1.75 ? over : 1;
    k = Math.max(quality > 2 ? .8 : 1, Math.min(k, Math.sqrt(cap / (cw * ch))));
    if (cw === canvas.width && ch === canvas.height && Math.round(cw * k) === gw && w === W && h === H) return;
    W = w; H = h; cs = s;
    canvas.width = cw; canvas.height = ch;
    gw = Math.round(cw * k); gh = Math.round(ch * k);
    targets();
  }

  function draw(f, reuse) {
    if (!reuse) scene(f);
    ink(f);
  }

  function scene(f) {
    const run = Object.values(meshes).filter(m => m.n);
    for (const m of run) {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.ibuf);
      if (m.room < m.data.length) { gl.bufferData(gl.ARRAY_BUFFER, m.data.byteLength, gl.DYNAMIC_DRAW); m.room = m.data.length; }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data, 0, m.n * STRIDE);
    }
    const pass = (plain, letter, sm) => {
      for (const pr of [plain, letter]) {
        gl.useProgram(pr.p);
        gl.uniformMatrix4fv(pr.u.uSM, false, f.sm);
        if (!sm) {
          gl.uniformMatrix4fv(pr.u.uVP, false, f.vp);
          gl.uniform3fv(pr.u.uEye, f.eye); gl.uniform3fv(pr.u.uSun, f.sun);
          gl.uniform3fv(pr.u.uVX, f.vx); gl.uniform3fv(pr.u.uVY, f.vy);
          gl.uniform1f(pr.u.uTexel, 1 / SHADOW); gl.uniform1i(pr.u.uShadow, 0);
        }
        for (const m of run) if (m.letter === (pr === letter) && m !== meshes.ground) {
          gl.bindVertexArray(m.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, m.index.length, gl.UNSIGNED_SHORT, 0, m.n);
        }
      }
    };
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.s);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    pass(progs.s, progs.sl, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.g);
    gl.viewport(0, 0, gw, gh);
    gl.clearBufferfv(gl.COLOR, 0, [.5, .5, 0, 0]);
    gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
    gl.clearBufferfv(gl.DEPTH, 0, [1]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex.s);
    pass(progs.g, progs.gl, false);
    if (meshes.ground.n) {
      const pr = progs.gg;
      gl.useProgram(pr.p);
      gl.uniformMatrix4fv(pr.u.uSM, false, f.sm); gl.uniformMatrix4fv(pr.u.uVP, false, f.vp);
      gl.uniform3fv(pr.u.uEye, f.eye); gl.uniform3fv(pr.u.uSun, f.sun);
      gl.uniform1f(pr.u.uTexel, 1 / SHADOW); gl.uniform1i(pr.u.uShadow, 0);
      gl.bindVertexArray(meshes.ground.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, meshes.ground.index.length, gl.UNSIGNED_SHORT, 0, meshes.ground.n);
    }
  }

  function ink(f) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
    const k = progs.ink, u = k.u;
    gl.useProgram(k.p);
    gl.bindTexture(gl.TEXTURE_2D, tex.a); gl.uniform1i(u.uA, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.b); gl.uniform1i(u.uB, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex.p); gl.uniform1i(u.uPal, 2);
    if (paletteDirty) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 16, WORLDS, gl.RGBA, gl.UNSIGNED_BYTE, palette); paletteDirty = false; }
    gl.uniform2f(u.uR, canvas.width, canvas.height);
    gl.uniform2fv(u.uSlip, f.slip); gl.uniform2fv(u.uRay, f.ray);
    gl.uniform1f(u.uS, cs); gl.uniform1f(u.uT, f.time); gl.uniform1f(u.uScroll, f.scroll);
    gl.uniform1f(u.uRev, f.rev); gl.uniform1f(u.uLine, f.line); gl.uniform1f(u.uTurn, f.turn);
    gl.uniform1fv(u.uY, f.tops); gl.uniform4fv(u.uStyle, f.style);
    gl.bindVertexArray(vaoFull);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
  }

  function reset() { for (const k in meshes) meshes[k].n = 0; }
  function setPalette(rows) {
    rows.forEach((row, w) => row.forEach((c, i) => {
      const n = parseInt(c.slice(1), 16), o = (w * 16 + i) * 4;
      palette[o] = n >> 16 & 255; palette[o + 1] = n >> 8 & 255; palette[o + 2] = n & 255; palette[o + 3] = 255;
    }));
    paletteDirty = true;
  }

  return {
    init, resize, draw, reset, define, add, setPalette, meshes, WORLDS,
    get quality() { return quality; }, set quality(q) { quality = clamp(q, 0, LEVELS.length - 1); W = 0; },
    get levels() { return LEVELS.length; }, get size() { return [canvas.width, canvas.height, gw, gh]; }
  };
})();
