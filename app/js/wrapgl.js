// 把纸和丝带画出来（WebGL2）。画在一张透明的画布上，再贴进花束那一层。
import { N, NV, parts, unroll } from './wrapgeo.js';
import { slowly, atOnce } from './idle.js';
import { RW, C } from './wrapsim.js';
import { SRC, paint, spline } from './curl.js';
const lin = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const LIB = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
const vec3 SUN=vec3(-.674,.539,.505);
vec3 enc(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float sieve(vec2 p){return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715))));} // 细筛子：一张纸落定的时候，它投的影子一点点变稀，不是一下子没了
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
uniform mat4 uL;
`;
const SHD = `uniform sampler2DShadow uSh; uniform float uShOn;
float shade(vec3 p,vec3 n,float soft){vec3 q=(uL*vec4(p+n*.03,1.)).xyz*.5+.5;float s=0.;float a=hash(gl_FragCoord.xy)*6.283;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
 const vec2 K[8]=vec2[8](vec2(.0,.35),vec2(.62,.1),vec2(-.45,.5),vec2(-.72,-.2),vec2(.2,-.68),vec2(.72,-.62),vec2(-.3,-.95),vec2(.35,.92));
 for(int i=0;i<8;i++)s+=texture(uSh,vec3(q.xy+R*K[i]*soft,q.z-.0016));return mix(1.,s/8.,uShOn);}
`;
const PV = LIB + `
layout(location=0) in vec3 a; layout(location=1) in vec2 b; uniform sampler2D uC; uniform int uRow; uniform vec4 uS; uniform vec4 uView; uniform float uWS; uniform int uPass; uniform float uR0,uLean;
out vec3 vP; out vec3 vN; out vec2 vUV; out vec2 vF; out float vV,vB; flat out float vR;
void main(){ int i=int(a.x+.5); vec4 A=texelFetch(uC,ivec2(i,uRow*2),0),B=texelFetch(uC,ivec2(i,uRow*2+1),0); float r=mix(uR0*uS.x*.72,A.w,pow(a.y,1.05)); vec3 n=B.xyz*uS.w,T=cross(B.xyz,A.xyz);
 vec3 P=A.xyz*r+n*a.z; P.y=(P.y-uS.x)*uS.y; P.z+=uS.z; if(P.z<-.396) P.z=-.396+(P.z+.396)*.02; vec3 m=normalize(n-T*(b.x/max(r,.2))-A.xyz*b.y); m.y*=uS.y;
 vP=P*uWS; vN=m; vB=n.z; vV=a.y; vR=A.w; vUV=vec2(a.x/${N}.,a.y); vF=vec2(r*sin(B.w),r*cos(B.w));
 gl_Position = uPass==2 ? uL*vec4(vP,1.) : vec4(vP.xy*uView.xy+uView.zw,-vP.z*.12+a.x*uLean,1.); }`;
const PF = LIB + SHD + `
in vec3 vP; in vec3 vN; in vec2 vUV; in vec2 vF; in float vV,vB; flat in float vR; out vec4 o;
uniform vec3 uA,uB; uniform sampler2D uFo; uniform float uMat; uniform vec2 uRnd; uniform float uFold,uKind,uHem,uFF,uSet,uFade,uGrain; uniform int uPass; uniform sampler2D uAt; uniform vec4 uCell,uCell2; uniform float uHasL;
void main(){ bool outer=uSet<.5&&vV<.75?vB>.04:gl_FrontFacing==(uFF>0.); /* 还没折好的时候，扎口边上的褶子很密，按整张纸朝哪边算，不让反过来的褶尖穿到花前面 */ if(uPass==0&&outer) discard; if(uPass==1&&!outer) discard; if(uPass==2){if(uSet>sieve(gl_FragCoord.xy)) discard;o=vec4(1);return;}
 vec3 n=normalize(vN)*(outer?1.:-1.); vec3 col=outer?uA:uB; float edge=(1.-vV)*vR; // 离纸边多远
 float hem=0.; if(uHem>0.&&outer){ float h=uHem*(1.+.16*sin(vUV.x*9.)); float aa=max(fwidth(vV)*vR,.004); hem=1.-smoothstep(h-aa,h+aa,edge); col=mix(col,uB,hem); }
 float sc=uMat>1.5?.17:uMat>.5?.15:.125; vec2 q=fract(vF*sc+uMat*.31+uRnd)*.996+.002; vec2 gr=vec2(textureGrad(uFo,vec2(q.x*.5,(uMat+q.y)/3.),dFdx(vF*sc*.5),dFdy(vF*sc*.5)).r,textureGrad(uFo,vec2(q.x*.5+.5,(uMat+q.y)/3.),dFdx(vF*sc*.5),dFdy(vF*sc*.5)).r)*2.-1.;
 vec3 px=dFdx(vP),py=dFdy(vP); vec2 fx=dFdx(vF),fy=dFdy(vF); float dt=fx.x*fy.y-fx.y*fy.x; vec3 Tu=normalize(px*fy.y-py*fx.y+1e-9)*sign(dt),Tv=normalize(py*fx.x-px*fy.x+1e-9)*sign(dt); float ks=(outer?-1.:1.)*uFold; vec3 n2=normalize(n+(Tu*gr.x+Tv*gr.y)*ks);
 float g=noise(vF*92.)*.6+noise(vF*210.)*.4, f=noise(vec2(vF.x*46.,vF.y*5.))*.5+noise(vec2(vF.y*52.+9.,vF.x*6.))*.5;
 col*=mix(1.,mix(.955+.09*g,(.86+.13*g)*(.90+.22*f),uGrain),1.);
 float ndl=dot(n2,SUN), sh=shade(vP,n,.006); float L=.40+.16*n2.z+max(ndl,0.)*1.02*sh+max(-ndl,0.)*.16;
 if(uHasL>0.){ vec4 cl=outer?uCell:uCell2; if(cl.z>0.){ float B=texture(uAt,cl.xy+clamp(vUV,.004,.996)*cl.zw).r; B=B*B*1.35*1.16; B=max(B,.42*(1.-smoothstep(.02,.30,vV))); B*=clamp((.42+max(ndl,0.))/(.42+max(dot(n,SUN),0.)),.55,1.6); L=mix(L,B*mix(.45,1.,sh),uSet); } }
 if(uHem>0.&&outer){ float h=uHem*(1.+.16*sin(vUV.x*9.)); L*=1.-.30*smoothstep(.10,.0,edge-h)*(1.-hem); L*=1.+.05*hem; }
 L*=1.+.16*smoothstep(.030,.0,edge); 
 float al=1.; if(uKind>.5){ float fr=1.-abs(n.z); al=mix(.74,.97,clamp(fr*1.6+.25*(g-.5),0.,1.)); L=mix(L,.92,.34); }
 col=enc(col*L*mix(vec3(1.05,.99,.93),vec3(1.),clamp(L*1.05,0.,1.))); al*=uFade; o=vec4(col*al,al); }`;
const RV = LIB + `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 t; uniform vec4 uView; uniform int uPass; out vec3 vP; out vec3 vN; out vec4 vT;
void main(){ vP=p; vN=n; vT=t; gl_Position = uPass==2 ? uL*vec4(p,1.) : vec4(p.xy*uView.xy+uView.zw,-p.z*.12,1.); }`;
const RF = LIB + SHD + `
in vec3 vP; in vec3 vN; in vec4 vT; out vec4 o; uniform vec3 uA; uniform float uFade; uniform int uPass; uniform float uLen;
void main(){ float e=abs(vT.y)*2., fr=noise(vec2(vT.x*38.,vT.y*3.+7.))*.6+noise(vec2(vT.x*95.,3.))*.4; float al=1.-smoothstep(.955+.045*fr,.985+.06*fr,e); // 手撕的毛边
 float end=uLen-vT.x; if(vT.w>.5) al*=smoothstep(.0,.05,end-.10*noise(vec2(vT.y*70.,1.))); if(uPass==2){ if(al<.5) discard; o=vec4(1); return; }
 vec3 n=normalize(vN); if(n.z<0.) n=-n; vec3 T=normalize(dFdx(vP)*dFdy(vT.x)-dFdy(vP)*dFdx(vT.x)); 
 float w1=noise(vec2(vT.x*2.2,vT.y*17.))-.5,w2=noise(vec2(vT.x*5.+4.,vT.y*42.))-.5,weave=noise(vec2(vT.x*240.,vT.y*150.))-.5; vec3 B=normalize(cross(n,vec3(.2,.9,.1)));
 vec3 side=normalize(cross(n,normalize(cross(n,T)+1e-5))); n=normalize(n+side*0.+B*(w1*.34*(.35+vT.z)+w2*.16)+vec3(weave*.05));
 float ndl=dot(n,SUN),sh=shade(vP,n,.0035); vec3 H=normalize(SUN+vec3(0,0,1)); float nh=max(dot(n,H),0.), sp=pow(nh,22.)*.22+pow(nh,90.)*.16, rim=pow(1.-n.z,3.);
 float dif=max(ndl,0.)*.60+max(ndl*.5+.5,0.)*.36; float L=.22+.15*n.z+dif*.86*mix(.22,1.,sh)+max(-ndl,0.)*.10; vec3 c=uA*L; c+=(uA*.55+.10)*(sp*sh+rim*.20); c*=1.-.10*vT.z*(.5-w1);
 al*=uFade; o=vec4(enc(c)*al,al); }`;
/** 光照方向的正交投影 */
function sunMat() { const S = [-.674, .539, .505], up = [0, 0, 1], c = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], u = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, x = u(c(up, S)), y = c(S, x), k = 1 / 8.6, o = [0, 1, 0], d = v => v[0] * o[0] + v[1] * o[1] + v[2] * o[2]; return new Float32Array([x[0] * k, y[0] * k, -S[0] * k, 0, x[1] * k, y[1] * k, -S[1] * k, 0, x[2] * k, y[2] * k, -S[2] * k, 0, -d(x) * k, -d(y) * k, d(S) * k, 1]); }
/** 丝带横着插细：每一点取哪四个、各占几成 */
const ACROSS = Array.from({ length: 25 }, (_, j) => { const y = j / 24 * (C - 1), m = Math.min(C - 2, y | 0); return [...spline(y - m), Math.max(0, m - 1) * 3, m * 3, (m + 1) * 3, Math.min(C - 1, m + 2) * 3]; });
/** 每一点朝哪边：前后、左右两条边的叉积 */
function facing(P, O, n, W) { for (let i = 0, k = 0; i < n; i++) { const r = i * W * 3, up = i ? r - W * 3 : r, dn = i < n - 1 ? r + W * 3 : r; for (let j = 0; j < W; j++, k += 3) { const q = j * 3, a = up + q, b = dn + q, c = j ? r + q - 3 : r, d = j < W - 1 ? r + q + 3 : r + q, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[d] - P[c], v = P[d + 1] - P[c + 1], w = P[d + 2] - P[c + 2], X = y * w - z * v, Y = z * u - x * w, Z = x * v - y * u, l = Math.sqrt(X * X + Y * Y + Z * Z) || 1; O[k] = X / l; O[k + 1] = Y / l; O[k + 2] = Z / l; } } }
export class WrapGL {
  constructor() {
    const cv = this.cv = document.createElement('canvas'); cv.width = cv.height = 8; const gl = this.gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: false }); if (!gl) throw Error('no webgl2');
    this.par = gl.getExtension('KHR_parallel_shader_compile'); this.raw = [this.prog(PV, PF), this.prog(RV, RF)]; this.L = sunMat(); this.styles = {}; const S = this.SM = 1536, t = this.sh = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.rib = {};
    this.blank = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 200, 200, 255]));
  }
  /** 着色器让显卡在后台编译，编好了再用，不卡页面 */
  prog(v, f) { const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); } gl.linkProgram(p); return p; }
  async compiled() { const { gl, par } = this; if (this.pp) return; for (let i = 0; par && i < 400 && !this.raw.every(p => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)); i++) await new Promise(r => setTimeout(r, 16)); this.pp ??= this.use(this.raw[0]); this.rp ??= this.use(this.raw[1]); }
  /** 卷边白纸有自己的一套着色器，用到了才编译 */
  async whiten() { const { gl, par } = this; if (this.white) return; const raw = (this.whiteRaw ??= SRC.map(s => this.prog(...s))); for (let i = 0; par && i < 400 && !raw.every(p => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)); i++) await new Promise(r => setTimeout(r, 16)); this.white ??= raw.map(p => this.use(p)); }
  use(p) { const gl = this.gl; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('着色器没编过：' + (gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map(o => gl.getShaderInfoLog(o)).join(''))); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } gl.useProgram(p); for (const [k, v] of [['uC', 0], ['uSh', 1], ['uAt', 2], ['uFo', 3], ['uGt', 4]]) if (u[k]) gl.uniform1i(u[k], v); return { p, u }; }
  /** 准备一种包法的网格：马上要，或者一张纸一张纸慢慢备 */
  style(id) { return (this.styles[id] ??= atOnce(this.make(id))); }
  async soon(id) { if (!this.styles[id]) { const st = await slowly(this.make(id)); this.styles[id] ??= st; } }
  *make(id) {
    const gl = this.gl, S = {}, W = N + 1, idx = new Uint16Array(N * NV * 6); for (let j = 0, k = 0; j < NV; j++) for (let i = 0; i < N; i++) { const a = j * W + i; idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + W; idx[k++] = a + 1; idx[k++] = a + W + 1; idx[k++] = a + W; }
    for (const [name, sheet] of parts(id)) { yield; S[name] = sheet(); } const list = Object.values(S);
    const ib = gl.createBuffer(); 
    for (const [row, sh] of list.entries()) { yield;
      const V = new Float32Array(W * (NV + 1) * 5), d = new Float32Array(W * (NV + 1)), r0 = sh.a * .72, rad = (i, j) => r0 + (sh.R[i] - r0) * (j / NV) ** 1.05; for (let j = 0; j <= NV; j++) { for (let i = 0; i <= N; i++) d[j * W + i] = sh.dent(sh.s[i], rad(i, j), sh.R[i]); yield; }
      for (let j = 0; j <= NV; j++, yield) for (let i = 0; i <= N; i++) { const k = (j * W + i) * 5, a = Math.max(0, i - 1), b = Math.min(N, i + 1), c = Math.max(0, j - 1), e = Math.min(NV, j + 1); V[k] = i; V[k + 1] = j / NV; V[k + 2] = d[j * W + i]; V[k + 3] = (d[j * W + b] - d[j * W + a]) / (sh.s[b] - sh.s[a]); V[k + 4] = (d[e * W + i] - d[c * W + i]) / (rad(i, e) - rad(i, c)); }
      sh.vao = gl.createVertexArray(); gl.bindVertexArray(sh.vao); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); if (!row) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null); sh.row = row; sh.out = { D: new Float32Array(W * 3), N: new Float32Array(W * 3) };
    }
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W, list.length * 2); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { S, list, tex, count: idx.length, data: new Float32Array(W * list.length * 8), W };
  }
  /** 灰度图 → 贴图 */
  tex(img, mip = false) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); img.close?.(); return t; }
  /** 更新一张纸现在的弯法。q(i)：弯了几成，lay：贴着台面多少 */
  bend(st, sh, q, lay, more) { unroll(sh, q, sh.out, lay, more); this.lay(st, sh); }
  /** 算好的弯法交给显卡 */
  lay(st, sh) { const { data, W } = st, o = sh.out, a = sh.row * 2 * W * 4, b = a + W * 4; for (let i = 0; i < W; i++) { data[a + i * 4] = o.D[i * 3]; data[a + i * 4 + 1] = o.D[i * 3 + 1]; data[a + i * 4 + 2] = o.D[i * 3 + 2]; data[a + i * 4 + 3] = sh.R[i]; data[b + i * 4] = o.N[i * 3]; data[b + i * 4 + 1] = o.N[i * 3 + 1]; data[b + i * 4 + 2] = o.N[i * 3 + 2]; data[b + i * 4 + 3] = sh.s[i] - sh.S / 2; } st.dirty = true; }
  /** 一条丝带的网格：把模拟的点插细，结附近加上收拢的细褶。飘着的时候每一帧都要算，所以不现造东西、不重复算 */
  ribbon(key, s) {
    const gl = this.gl, F = 5, U = 24, W = U + 1, n = (s.n - 1) * F + 1; let R = this.rib[key]; if (!R || R.n !== n) { const idx = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < U; j++) { const a = i * W + j; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); } R = this.rib[key] = { n, P: new Float32Array(n * W * 3), A: new Float32Array(n * W * 3), V: new Float32Array(n * W * 10), row: new Float32Array(C * 3), count: idx.length, vao: gl.createVertexArray(), vb: gl.createBuffer() }; gl.bindVertexArray(R.vao); gl.bindBuffer(gl.ARRAY_BUFFER, R.vb); gl.bufferData(gl.ARRAY_BUFFER, R.V.byteLength, gl.DYNAMIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 40, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
      R.fs = new Float64Array(W); R.fc = new Float64Array(W); [1.6, 2.7, 3.9].forEach((f, k) => { for (let j = 0; j <= U; j++) { const q = (j / U - .5) * Math.PI * 2 * f + s.seed * 2.1 + k * 1.7, a = .7 - k * .12; R.fs[j] += a * Math.sin(q); R.fc[j] += a * Math.cos(q); } }); } // 细褶：横着那一半先算好
    if (s.still && R.src === s) return R; R.src = s; // 结和扎口那两圈不动，算一次就够
    const p = s.p, { P, A, V, row } = R, near = x => (s.tight ? 0 : s.loop ? Math.min(x, s.len - x) : x);
    for (let i = 0; i < n; i++) { const k = Math.min(s.n - 2, i / F | 0), [w0, w1, w2, w3] = spline(i / F - k), a = Math.max(0, k - 1) * C * 3, b = k * C * 3, c = b + C * 3, d = Math.min(s.n - 1, k + 2) * C * 3; for (let j = 0; j < C * 3; j++) row[j] = p[a + j] * w0 + p[b + j] * w1 + p[c + j] * w2 + p[d + j] * w3; for (let j = 0, e = i * W * 3; j <= U; j++) { const t = ACROSS[j], u = t[4], v = t[5], x = t[6], y = t[7]; for (let q = 0; q < 3; q++) P[e++] = row[u + q] * t[0] + row[v + q] * t[1] + row[x + q] * t[2] + row[y + q] * t[3]; } }
    facing(P, A, n, W); for (let i = 0, k = 0; i < n; i++) { const x = i / (n - 1) * s.len, m = .050 * Math.exp(-near(x) / .75) + .006, sx = Math.sin(x * .4) * m, cx = Math.cos(x * .4) * m; for (let j = 0; j <= U; j++, k += 3) { const h = R.fs[j] * cx + R.fc[j] * sx; P[k] += Math.fround(A[k] * h); P[k + 1] += Math.fround(A[k + 1] * h); P[k + 2] += Math.fround(A[k + 2] * h); } }
    if (s.cut) for (let i = Math.max(0, n - 14); i < n; i++) { const g = (i - (n - 14)) / 13; for (let j = 0; j <= U; j++) { const k = (i * W + j) * 3, l = k - W * 3, dx = P[k] - P[l], dy = P[k + 1] - P[l + 1], dz = P[k + 2] - P[l + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, sft = s.cut * (j / U - .5) * 2 * g; P[k] += Math.fround(dx / d * sft); P[k + 1] += Math.fround(dy / d * sft); } }
    facing(P, A, n, W); for (let i = 0, k = 0, v = 0; i < n; i++) { const x = i / (n - 1) * s.len, m = Math.exp(-near(x) / .7); for (let j = 0; j <= U; j++, k += 3, v += 10) { V[v] = P[k]; V[v + 1] = P[k + 1]; V[v + 2] = P[k + 2]; V[v + 3] = A[k]; V[v + 4] = A[k + 1]; V[v + 5] = A[k + 2]; V[v + 6] = x; V[v + 7] = j / U - .5; V[v + 8] = m; V[v + 9] = s.cut ? 1 : 0; } }
    gl.bindBuffer(gl.ARRAY_BUFFER, R.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, V); R.len = s.len; return R;
  }
  /** 画布一次开够，整块整块地加。差几个像素就重开一次的话，纸铺进来那一秒每一帧都在重开，手机上会一闪一闪 */
  room(w, h) { const cv = this.cv, up = v => Math.ceil(v / 256) * 256; if (cv.width < w) cv.width = up(w); if (cv.height < h) cv.height = up(h); }
  /** pass 0：花后面的一层；1：花前面的一层。view 把 1 单位换成画布坐标 */
  draw(pass, o) {
    if (o.white) return paint(this, pass, o);
    const { gl, pp, rp } = this, { w, h, z, ox, oy, st, ws = 1.2, mat, fade = 1, ribs = [], ribCol, atlas, cells = {}, set = {} } = o, cv = this.cv;
    this.room(w, h); if (st?.dirty) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, st.W, st.list.length * 2, gl.RGBA, gl.FLOAT, st.data); st.dirty = false; o.shadow = true; }
    const kx = 2 * 100 * z / cv.width, ky = 2 * 100 * z / cv.height, view = [kx, ky, 2 * ox / cv.width - 1, 1 - 2 * oy / cv.height]; gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    let layer = 0; const paper = (sh, ps) => { const c = mat, T = sh.kind === 'tissue', A = T ? c.tis : sh.face === 1 ? c.a : c.b, B = T ? c.tis : sh.kind !== 'flap' ? A : sh.face === 1 ? c.b : c.a, u = pp.u; gl.uniform1i(u.uRow, sh.row); gl.uniform4f(u.uS, sh.a, sh.sgn, sh.z0, sh.flip); gl.uniform1f(u.uR0, sh.r0k ?? 1); gl.uniform1f(u.uLean, sh.kind === 'skirt' ? .08 / sh.n : 0); gl.uniform1f(u.uSet, atlas ? set[sh.name] ?? 1 : 0); if (ps !== 2) { gl.uniform3fv(u.uA, A); gl.uniform3fv(u.uB, B); gl.uniform1f(u.uKind, T ? 1 : 0); gl.uniform1f(u.uMat, T ? 2 : c.grain ? 1 : 0); gl.uniform1f(u.uFold, T ? .16 : c.grain ? .17 : .12); gl.uniform2f(u.uRnd, sh.row * .37, sh.row * .61); gl.uniform1f(u.uHem, sh.hem || 0); gl.uniform1f(u.uGrain, c.grain || 0); gl.uniform1f(u.uFade, fade); const q = cells[sh.name + '+'], q2 = cells[sh.name + '-']; gl.uniform1f(u.uHasL, atlas && (q || q2) ? 1 : 0); gl.uniform4fv(u.uCell, q || [0, 0, 0, 0]); gl.uniform4fv(u.uCell2, q2 || [0, 0, 0, 0]); } gl.uniform1f(u.uFF, sh.flip * sh.sgn < 0 ? 1 : -1); gl.uniform1i(u.uPass, ps); gl.bindVertexArray(sh.vao); if (ps !== 2) { const k = layer++; gl.depthRange(1 - (k + 1) / 16, 1 - k / 16); } gl.drawElements(gl.TRIANGLES, st.count, gl.UNSIGNED_SHORT, 0); };
    const band = (R, ps) => { const u = rp.u; gl.uniform1i(u.uPass, ps); gl.uniform1f(u.uLen, R.len); if (ps < 2) { gl.uniform3fv(u.uA, ribCol); gl.uniform1f(u.uFade, o.tieFade ?? 1); } gl.bindVertexArray(R.vao); gl.drawElements(gl.TRIANGLES, R.count, gl.UNSIGNED_SHORT, 0); };
    const rview = [kx, ky, view[2], 1 - 2 * (o.ry ?? oy) / cv.height]; const use = (p, ps) => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uL, false, this.L); if (ps < 2) { gl.uniform4fv(p.u.uView, p === rp ? rview : view); gl.uniform1f(p.u.uShOn, 1); } if (p === pp) { gl.uniform1f(p.u.uWS, ws); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.tex); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, atlas || this.blank); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.fold || this.blank); } };
    if (o.shadow !== false) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.SM, this.SM); gl.clear(gl.DEPTH_BUFFER_BIT); if (st) { use(pp, 2); for (const s of st.list) if ((set[s.name] ?? 1) < 1 || !atlas) paper(s, 2); } if (ribs.length) { use(rp, 2); ribs.forEach(r => band(r, 2)); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); o.shadow = false; }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sh); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (st) { use(pp, pass); const L = st.list; if (pass === 0) { L.filter(s => s.kind === 'back' || s.kind === 'skirt').forEach(s => { if (s.kind === 'back') return paper(s, 3); paper(s, 0); paper(s, 1); }); /* 下摆的褶子分两遍：夹在里面的那层总在底下；uLean 让靠左的一层压着靠右的，都不从褶缝里透出来 */ L.filter(s => s.kind === 'flap').forEach(s => paper(s, 0)); L.filter(s => s.kind === 'tissue').forEach(s => paper(s, s.flap ? 0 : 3)); } else { L.filter(s => s.kind === 'tissue' && s.flap).forEach(s => paper(s, 1)); L.filter(s => s.kind === 'flap').forEach(s => paper(s, 1)); } }
    gl.depthRange(0, 1 / 16); if (pass === 1 && ribs.length) { use(rp, 1); ribs.forEach(r => band(r, 1)); } gl.depthRange(0, 1); return cv;
  }
}
export { lin };
