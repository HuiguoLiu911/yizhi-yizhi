// 卷边白纸和它自带的白绳：一整张压纹厚纸，右上角往后卷一道，再从右边绕到前面；细棉绳绕六圈，打个小结，绳尾留长。
// 只有这张纸用得到。别的纸和丝带在 wrapgl.js、wrapsim.js 里，和这里互不相干。
import { N, posed } from './wrapgeo.js';
import { TOP, curve, even } from './wrapsim.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), PI = Math.PI;

/* ---------- 画 ---------- */
const LIB = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
const vec3 SUN=vec3(-.59,.51,.626);
vec3 enc(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float sieve(vec2 p){return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715))));}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
uniform mat4 uL;
`;
const SHD = `uniform sampler2DShadow uSh; uniform float uShOn; uniform int uTaps;
// 在一个圆盘里均匀取点，再按像素转一个小角度：细绳的影子也是软的，没有颗粒
float shade(vec3 p,vec3 n,float soft){vec3 q=(uL*vec4(p+n*.03,1.)).xyz*.5+.5;float s=0.,a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283,k=1./float(uTaps);vec2 v=vec2(cos(a),sin(a));const mat2 G=mat2(-.7373688,.6754903,-.6754903,-.7373688);
 for(int i=0;i<uTaps;i++){v=G*v;s+=texture(uSh,vec3(q.xy+v*sqrt((float(i)+.5)*k)*soft,q.z-.0016));}return mix(1.,s*k,uShOn);}
`;
const PV = LIB + `
layout(location=0) in vec3 a; layout(location=1) in vec2 b; uniform sampler2D uC; uniform int uRow; uniform vec4 uS; uniform vec4 uView; uniform float uWS; uniform int uPass; 
out vec2 vD; out vec3 vP; out vec3 vN; out vec2 vUV; out vec2 vF; out float vV; flat out float vR;
void main(){ int i=int(a.x+.5); vec4 A=texelFetch(uC,ivec2(i,uRow*2),0),B=texelFetch(uC,ivec2(i,uRow*2+1),0); float r=mix(uS.x*.72,A.w,pow(a.y,1.05)); vec3 n=B.xyz*uS.w,T=cross(B.xyz,A.xyz);
 vec3 P=A.xyz*r+n*a.z; P.y=(P.y-uS.x)*uS.y; P.z+=uS.z; if(P.z<-.396) P.z=-.396+(P.z+.396)*.02; vec3 m=normalize(n-T*(b.x/max(r,.2))-A.xyz*b.y); m.y*=uS.y;
 vP=P*uWS; vN=m; vV=a.y; vR=A.w; vUV=vec2(a.x/${N}.,a.y); vD=vec2(vUV.x,A.z); vF=vec2(r*sin(B.w),r*cos(B.w));
 gl_Position = uPass==2 ? uL*vec4(vP,1.) : vec4(vP.xy*uView.xy+uView.zw,-vP.z*.12,1.); }`;
const PF = LIB + SHD + `
in vec2 vD; in vec3 vP; in vec3 vN; in vec2 vUV; in vec2 vF; in float vV; flat in float vR; out vec4 o; uniform float uTurn,uTop,uFF,uSet,uFade; uniform int uPass;
uniform vec3 uA; uniform vec2 uRnd; uniform sampler2D uFo,uAt,uGt; uniform vec4 uCell,uCell2,uCellI,uCellI2;
float curve(float x){return x<.74?x:.74+.27*(1.-exp(-(x-.74)/.27));}
float at2(vec4 c){float b=texture(uAt,c.xy+clamp(vUV,.002,.998)*c.zw).r;return b*b*2.2;}
void main(){ bool outer=gl_FrontFacing==(uFF>0.); if(uPass==0&&outer) discard; if(uPass==1&&!outer&&uTop>1.) discard; if(uPass>3&&(vD.x>uTurn&&vD.y>.20)!=(uPass==5)) discard; if(vP.y>uTop) discard; if(uPass==2){if(uSet>sieve(gl_FragCoord.xy)) discard;o=vec4(1);return;}
 vec3 n=normalize(vN)*(outer?1.:-1.); vec3 col=uA; float edge=(1.-vV)*vR; // 离纸边多远
 const float sc=.125; vec2 q=fract(vF*sc+uRnd)*.996+.002; vec2 gr=vec2(textureGrad(uFo,vec2(q.x*.5,q.y/3.),dFdx(vF*sc*.5),dFdy(vF*sc*.5)).r,textureGrad(uFo,vec2(q.x*.5+.5,q.y/3.),dFdx(vF*sc*.5),dFdy(vF*sc*.5)).r)*2.-1.;
 vec3 px=dFdx(vP),py=dFdy(vP); vec2 fx=dFdx(vF),fy=dFdy(vF); float dt=fx.x*fy.y-fx.y*fy.x; vec3 Tu=normalize(px*fy.y-py*fx.y+1e-9)*sign(dt),Tv=normalize(py*fx.x-px*fy.x+1e-9)*sign(dt); float ks=(outer?-1.:1.)*.035; vec2 gg; { vec2 q=vF*.42553+uRnd,dx=dFdx(q)*vec2(.5,1.),dy=dFdy(q)*vec2(.5,1.); q=fract(q)*.996+.002; gg=vec2(textureGrad(uGt,vec2(q.x*.5,q.y),dx,dy).r,textureGrad(uGt,vec2(q.x*.5+.5,q.y),dx,dy).r)*2.-1.; }
 vec3 bump=(Tu*gg.x+Tv*gg.y)*(outer?-1.:1.)*.36, n2=normalize(n+(Tu*gr.x+Tv*gr.y)*ks+bump*smoothstep(.10,.55,n.z)*smoothstep(.0,.10,vV));
 float g=noise(vF*92.)*.6+noise(vF*210.)*.4;
 col*=.965+.07*g;
 float ndl=dot(n2,SUN), sh=shade(vP,n,.0085); float L=.40+.16*n2.z+max(ndl,0.)*1.02*sh+max(-ndl,0.)*.16; vec3 tone=vec3(1.);
 { vec4 cd=outer?uCell:uCell2,ci=outer?uCellI:uCellI2; if(cd.z>0.){ float nd=max(dot(n,SUN),0.),dn=dot(n2-n,vec3(-.42,.62,.40)),D0=at2(cd)*.95,D=D0*clamp(1.+((max(ndl,0.)-nd)/(nd+.42)+.45*dn)*smoothstep(.02,.60,D0),.5,1.6)*mix(.34,1.,sh),I=max(at2(ci)*1.24,.50*(1.-smoothstep(.55,1.45,vV*vR)))*(1.+.75*dn)*mix(.80,1.,sh); vec3 H=normalize(SUN+vec3(0.,0.,1.)); float sp=pow(max(dot(n2,H),0.),26.)*.10*min(D*1.6,1.); float B=D+I; L=mix(L,B+sp,uSet); tone=mix(vec3(1.),(vec3(1.03,1.,.965)*D+vec3(.985,.99,1.02)*I)/max(B,.001),uSet); } }
 if(uPass==1&&vP.y<0.) L=max(L,outer?.56:.62); /* 下摆的褶子叠在一起，缝里看得到纸的背面，不是一条黑口子 */ L*=1.+.16*smoothstep(.030,.0,edge); L=curve(L);
 o=vec4(enc(col*L*tone)*uFade,uFade); }`;
const RV = LIB + `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 t; uniform vec4 uView; uniform int uPass; out vec3 vP; out vec3 vN; out vec4 vT;
void main(){ vP=p; vN=n; vT=t; gl_Position = uPass==2 ? uL*vec4(p,1.) : vec4(p.xy*uView.xy+uView.zw,-p.z*.12,1.); }`;
const CF = LIB + SHD + `
in vec3 vP; in vec3 vN; in vec4 vT; out vec4 o; uniform vec3 uA; uniform float uFade; uniform int uPass;
// 棉绳：三股拧在一起，匀、软、不反光
void main(){ float y=vT.y*2.; if(uPass==2){ o=vec4(1); return; } vec3 T=normalize(dFdx(vP)*dFdy(vT.x)-dFdy(vP)*dFdx(vT.x)+1e-9); float yy=clamp(y,-1.,1.),z=sqrt(max(1.-yy*yy,.02)); vec3 n=normalize(vN*vec3(1.,1.,0.)+vec3(0.,0.,z+.05)); float ang=asin(yy)/3.14159,ph=vT.x*78.+ang*2.8,g=abs(sin(ph)); n=normalize(n+T*cos(ph)*sign(sin(ph))*.16);
 float ndl=dot(n,SUN),sh=shade(vP,n,.004),fz=noise(vec2(vT.x*90.+ang*20.,ang*40.)); vec3 H=normalize(SUN+vec3(0,0,1)),c=uA*(.93+.14*fz)*(.22+.17*n.z+(max(ndl,0.)*.62+max(ndl*.5+.5,0.)*.30)*mix(.30,1.,sh))*mix(.86,1.02,smoothstep(.0,.60,g))+(uA*.5+.10)*pow(max(dot(n,H),0.),18.)*.08*sh; o=vec4(enc(c)*uFade,uFade); }`;
export const SRC = [[PV, PF], [RV, CF]];
const spline = f => { const f2 = f * f, f3 = f2 * f; return [.5 * (2 * f2 - f - f3), .5 * (2 - 5 * f2 + 3 * f3), .5 * (f + 4 * f2 - 3 * f3), .5 * (f3 - f2)]; }, RING = Float32Array.from({ length: 18 }, (_, i) => (i & 1 ? Math.sin : Math.cos)(Math.PI * (i >> 1) / 8)); // 过四个点的一条顺滑曲线；半圈绳子
/** 一根绳的网格：朝上的半圈管子。越往绳头越高一点点，自己绕过自己的时候压得住 */
export function strand(G, key, s) {
  const gl = G.gl, F = 5, U = 8, n = (s.n - 1) * F + 1, W = U + 1, rad = s.rad; let R = G.rib[key]; if (!R || R.n !== n) { const idx = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < U; j++) { const a = i * W + j; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); } R = G.rib[key] = { n, V: new Float32Array(n * W * 10), M: new Float32Array(n * 3), D: new Float32Array(n * 3), count: idx.length, vao: gl.createVertexArray(), vb: gl.createBuffer() }; gl.bindVertexArray(R.vao); gl.bindBuffer(gl.ARRAY_BUFFER, R.vb); gl.bufferData(gl.ARRAY_BUFFER, R.V.byteLength, gl.DYNAMIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 40, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null); }
  if (s.still && R.src === s) return R; R.src = s; const { V, M, D } = R, p = s.p; // 绕着的那几圈不动，画一次就够
  for (let i = 0; i < n; i++) { const k = Math.min(s.n - 2, i / F | 0), w = spline(i / F - k), a = Math.max(0, k - 1) * 3, b = k * 3, d = Math.min(s.n - 1, k + 2) * 3; for (let c = 0; c < 3; c++) M[i * 3 + c] = p[a + c] * w[0] + p[b + c] * w[1] + p[b + 3 + c] * w[2] + p[d + c] * w[3]; }
  let sx = 0, sy = 1; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, x = M[b] - M[a], y = M[b + 1] - M[a + 1], l = Math.sqrt(x * x + y * y); if (l > 1e-4) { sx = -y / l; sy = x / l; } D[i * 3] = sx; D[i * 3 + 1] = sy; D[i * 3 + 2] = (M[b + 2] - M[a + 2]) / (l || 1); }
  for (let i = 0, v = 0; i < n; i++) { const x = i / (n - 1) * s.len, tip = s.still ? 9 : s.len - x, r = rad * Math.sqrt(Math.max(0, Math.min(1, tip / rad + .02))), q = i * 3, dx = D[q], dy = D[q + 1], sl = D[q + 2] * .6, up = 1 / Math.sqrt(1 + sl * sl); for (let j = 0; j <= U; j++, v += 10) { const c = RING[j * 2], u = RING[j * 2 + 1]; V[v] = M[q] + dx * c * r; V[v + 1] = M[q + 1] + dy * c * r; V[v + 2] = M[q + 2] + u * r + (s.still ? 0 : x * .009); V[v + 3] = dx * c; V[v + 4] = dy * c; V[v + 5] = u * up; V[v + 6] = x; V[v + 7] = -c * .5; V[v + 8] = 0; V[v + 9] = 0; } }
  gl.bindBuffer(gl.ARRAY_BUFFER, R.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, V); return R;
}
/* ---------- 包 ----------
 * 厚纸本来就带着弯：从后面把花托住，右边那一大片先摊在右手边，提起来绕到前面搭上；下摆跟着它一起过来，手一拢就打出褶。 */
const OPEN = [[-94, 40], [-74, 36], [-54, 25], [-32, 12], [-10, 7], [8, 12], [22, 21], [30, 25], [30, 16], [21, 3], [10, -9], [5, -21], [13, -32], [28, -31], [42, -17], [54, -3], [68, 2], [84, 2], [102, 0], [122, -3], [143, -4], [164, -4], [185, -4]];
const mix = (a, b, t) => a + (b - a) * t, soft = t => { t = clamp(t); return t * t * (3 - 2 * t); }, three = (s, t) => s[0] * (1 - t) * (1 - 2 * t) + s[1] * 4 * t * (1 - t) + s[2] * t * (2 * t - 1);
/** 绕着一根轴转 */
function spin(V, ax, a) { const c = Math.cos(a), s = Math.sin(a), [x, y, z] = ax; for (let i = 0; i < V.length; i += 3) { const u = V[i], v = V[i + 1], w = V[i + 2], d = (x * u + y * v + z * w) * (1 - c); V[i] = u * c + (y * w - z * v) * s + x * d; V[i + 1] = v * c + (z * u - x * w) * s + y * d; V[i + 2] = w * c + (x * v - y * u) * s + z * d; } }
/** 下摆比上面慢半拍绕过来：上面那片搭到前面了，它才露出来 */
const over = r => { const t = (r[1] - .30) / .70; return t < 1 ? soft(t) : t; };
/** 花茎收进去多少：[扎口上面的, 扎口下面的] */
export const tucked = ({ R, K }) => [soft((R.s[1] - .62) / .34), soft(K.s[1] * 1.15)];
/** 现在包到哪一步，三片纸各是什么样 */
export function wrapUp(G, st, { L, R, K, S }, set) {
  const { b0, k0, k1 } = st.S, l = L.s, r = R.s, k = K.s, at = [...l, ...r, ...k, ...S.s].map(v => v.toFixed(4)).join(); if (st.at === at) return; st.at = at;
  const m = b0.m, n = b0.n, h = Math.round((b0.turn - .05) * n); b0.open ??= posed(b0, OPEN).map((v, i) => (i < h ? 0 : v - b0.kap[i]));
  G.bend(st, b0, i => (i < m ? three(l, (m - i) / m) : 1), 0, i => (i <= h ? 0 : b0.open[i] * (1 - three(r, (i - h) / (n - h)))));
  G.bend(st, k0, () => mix(.45, 1, k[1]), 0);
  const e = k1.n * 3, w = over(r); G.bend(st, k1, i => mix(.66, 1, three(k, Math.abs(i / k1.n - .5) * 2)), 0); if (Math.abs(1 - w) > 1e-3) { const A = Array.from(k1.out.D.subarray(e, e + 3)); spin(k1.out.D, A, (1 - w) * k1.door); spin(k1.out.N, A, (1 - w) * k1.door); G.lay(st, k1); } k1.under = w < .5;
  const off = (...a) => clamp(1.4 - 5 * Math.max(...a.map(v => 1 - v))); set.b0 = off(l[0], l[1], l[2] * .6 + .4, r[0], r[1], r[2] * .6 + .4); set.k0 = off(k[1]); set.k1 = Math.min(off(k[0], k[1], k[2] * .6 + .4), off(w));
}
const O = [0, 0, 0, 0], CORD = [.918, .870, .787]; // 绳子的颜色：很浅的米白
/** 和 wrapgl.js 的 draw 是一回事，只是这张纸前后是连着的一整张，光也分成直射和漫射两份 */
export function paint(G, pass, o) {
  const { gl, cv, white: [pp, rp] } = G, { w, h, z, ox, oy, st, ws, mat, fade, ribs, atlas, cells, set } = o;
  if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); } if (st.dirty) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, st.W, st.list.length * 2, gl.RGBA, gl.FLOAT, st.data); st.dirty = false; o.shadow = true; }
  const kx = 2 * 100 * z / cv.width, ky = 2 * 100 * z / cv.height, view = [kx, ky, 2 * ox / cv.width - 1, 1 - 2 * oy / cv.height], rview = [kx, ky, view[2], 1 - 2 * o.ry / cv.height]; let layer = 0; gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  const use = (p, ps) => { const u = p.u; gl.useProgram(p.p); gl.uniformMatrix4fv(u.uL, false, G.L); if (ps !== 2) { gl.uniform4fv(u.uView, p === rp ? rview : view); gl.uniform1f(u.uShOn, 1); gl.uniform1i(u.uTaps, o.fine ? 30 : 11); } if (p === pp) { gl.uniform1f(u.uWS, ws); [[0, st.tex], [2, atlas], [3, G.fold], [4, G.crinkle]].forEach(([i, t]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t || G.blank); }); } };
  const paper = (s, ps) => {
    const u = pp.u; gl.uniform1i(u.uRow, s.row); gl.uniform4f(u.uS, s.a, s.sgn, s.z0, s.flip); gl.uniform1f(u.uTurn, s.turn ?? 2); gl.uniform1f(u.uTop, s.top ?? 99); gl.uniform1f(u.uFF, s.flip * s.sgn < 0 ? 1 : -1); gl.uniform1i(u.uPass, ps); gl.uniform1f(u.uSet, set[s.name] ?? 1);
    if (ps !== 2) { const q = cells[s.name + '+'] || O, r = cells[s.name + '-'] || O; gl.uniform3fv(u.uA, mat.a); gl.uniform2f(u.uRnd, s.row * .37, s.row * .61); gl.uniform1f(u.uFade, fade); gl.uniform4fv(u.uCell, q.slice(0, 4)); gl.uniform4fv(u.uCell2, r.slice(0, 4)); gl.uniform4fv(u.uCellI, q[4] === undefined ? O : q.slice(4)); gl.uniform4fv(u.uCellI2, r[4] === undefined ? O : r.slice(4)); const k = layer++; gl.depthRange(1 - (k + 1) / 16, 1 - k / 16); }
    gl.bindVertexArray(s.vao); gl.drawElements(gl.TRIANGLES, st.count, gl.UNSIGNED_SHORT, 0);
  };
  const rope = (R, ps) => { const u = rp.u; gl.uniform1i(u.uPass, ps); if (ps !== 2) { gl.uniform3fv(u.uA, CORD); gl.uniform1f(u.uFade, o.tieFade); } gl.bindVertexArray(R.vao); gl.drawElements(gl.TRIANGLES, R.count, gl.UNSIGNED_SHORT, 0); };
  if (o.shadow !== false) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, G.fb); gl.viewport(0, 0, G.SM, G.SM); gl.clear(gl.DEPTH_BUFFER_BIT); use(pp, 2); for (const s of st.list) if ((set[s.name] ?? 1) < 1) paper(s, 2); if (ribs.length) { use(rp, 2); ribs.forEach(r => rope(r, 2)); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); o.shadow = false; }
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.sh); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  use(pp, pass); const { b0, k0, k1 } = st.S, under = k1.under; for (const [s, ps] of under ? (pass ? [] : [[k0, 3], [k1, 3], [b0, 3]]) : pass ? [[b0, 5], [k1, 1]] : [[k0, 3], [b0, 4], [k1, 0]]) paper(s, ps); // 右边那片还没绕过来的时候，全都在花的后面
  gl.depthRange(0, 1 / 16); if (pass && ribs.length) { use(rp, 1); ribs.forEach(r => rope(r, 1)); } gl.depthRange(0, 1); return cv;
}

/* ---------- 白绳 ---------- */
const bend2 = (p, i) => { const a = (i - 1) * 3, b = i * 3, c = (i + 1) * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], u = p[c] - p[b], v = p[c + 1] - p[b + 1]; return Math.atan2(x * v - y * u, x * u + y * v); };
/** 一根绳：一串点，长短几乎不变。绳有记性，绕成过什么弯，松了手就弯回去 */
class Rope {
  constructor({ n, len, line, rad, thick }) {
    Object.assign(this, { n, len, rad, thick, rest: .10, h: len / (n - 1), long: 1 }); this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.im = new Float32Array(n).fill(1); this.im[0] = this.im[1] = 0;
    for (let i = 0; i < n; i++) { const o = line(i / (n - 1)); for (let a = 0; a < 3; a++) this.p[i * 3 + a] = this.q[i * 3 + a] = o[a]; }
    this.shape = this.p.slice(); this.kap = new Float32Array(n); for (let i = 1; i < n - 1; i++) this.kap[i] = bend2(this.p, i);
    const L = []; for (let i = 0; i < n; i++) { if (i + 1 < n) L.push([i, i + 1, this.h, 0, 0]); if (i + 2 < n) L.push([i, i + 2, this.h * 2, 5e-4, 1]); } // 最后一个是 1 的只防压、不防拉
    this.La = Int32Array.from(L, l => l[0]); this.Lb = Int32Array.from(L, l => l[1]); this.Lu = Float32Array.from(L, l => l[2]); this.Ld = this.Lu.slice(); this.Lk = Float32Array.from(L, l => l[3]); this.Lm = Uint8Array.from(L, l => l[4]);
  }
  /** 放长或收短：k 是现在有多长 */
  feed(k) { if (Math.abs(k - this.long) < 1e-4) return; this.long = k; const { Lu, Ld } = this; for (let i = 0; i < Ld.length; i++) Ld[i] = Lu[i] * k; }
  get heat() { const { p, q } = this; let m = 0; for (let i = 0; i < p.length; i += 3) m = Math.max(m, Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])); return m; }
  /** 慢慢定住：这一步只走 k 成 */
  calm(k) { const { p, q } = this; for (let i = 0; i < p.length; i++) p[i] = q[i] + (p[i] - q[i]) * k; }
  step(dt, field, { g, drag, mu = 1.1, move, grab, hold }) {
    const { p, q, im, La, Lb, Ld, Lk, Lm, n, thick } = this, d2 = dt * dt, k = Math.exp(-drag * dt);
    for (let i = 0; i < n; i++) { if (!im[i]) continue; const a = i * 3; for (let c = 0; c < 3; c++) { const v = (p[a + c] - q[a + c]) * k; q[a + c] = p[a + c]; p[a + c] += clamp(v, -.12, .12) + (c === 2 ? -g * d2 : -move[c] * d2); } }
    if (grab) { const i = grab.i * 3; p[i] += (grab.x - p[i]) * .5; p[i + 1] += (grab.y - p[i + 1]) * .5; p[i + 2] += ((grab.z ?? field.at(p[i], p[i + 1]) + .5) - p[i + 2]) * .4; }
    if (hold > 0) { const S = this.shape, l = this.long; for (let i = 0; i < n; i++) if (im[i]) { const a = i * 3; p[a] += (S[0] + (S[a] - S[0]) * l - p[a]) * hold; p[a + 1] += (S[1] + (S[a + 1] - S[1]) * l - p[a + 1]) * hold; } }
    for (let it = 0; it < 6; it++) {
      for (let l = 0, m = La.length; l < m; l++) { const z = (it & 1) ? m - 1 - l : l, i = La[z], j = Lb[z], wi = im[i], wj = im[j], W = wi + wj; if (!W) continue; const a = i * 3, b = j * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], w = p[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + w * w) || 1e-6, r = Ld[z]; if (Lm[z] && d >= r) continue; const s = (d - r) / (W + Lk[z] / d2) / d; p[a] += x * s * wi; p[a + 1] += y * s * wi; p[a + 2] += w * s * wi; p[b] -= x * s * wj; p[b + 1] -= y * s * wj; p[b + 2] -= w * s * wj; }
      this.curl(grab ? .10 : .26);
      for (let i = 0; i < n; i++) { if (!im[i]) continue; const a = i * 3, f = field.at(p[a], p[a + 1]) + thick; if (p[a + 2] < f) { p[a + 2] = f; const vx = p[a] - q[a], vy = p[a + 1] - q[a + 1], v = Math.hypot(vx, vy), still = mu * g * d2 * 3 + 2e-5, s = v < still ? 1 : still / v * .8; p[a] -= vx * s / 3; p[a + 1] -= vy * s / 3; } }
    }
  }
  /** 每一小段想弯回原来的弯 */
  curl(k) { const { n, p, im, kap } = this; for (let i = 1; i < n - 1; i++) { let e = kap[i] - bend2(p, i); if (e > PI) e -= PI * 2; if (e < -PI) e += PI * 2; const t = clamp(e, -.6, .6) * k * .5, a = (i - 1) * 3, b = i * 3, c = (i + 1) * 3, ux = -(p[c + 1] - p[b + 1]) * t, uy = (p[c] - p[b]) * t, vx = -(p[b + 1] - p[a + 1]) * t, vy = (p[b] - p[a]) * t; if (im[i + 1]) { p[c] += ux * .5; p[c + 1] += uy * .5; } if (im[i - 1]) { p[a] += vx * .5; p[a + 1] += vy * .5; } if (im[i]) { p[b] -= (ux + vx) * .5; p[b + 1] -= (uy + vy) * .5; } } }
}
/** 不动的一小段：扎口绕的那几圈、结 */
function wound(pts, n, rad) { const e = even(curve(pts)), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set(e.at(i / (n - 1)), i * 3); return { n, len: e.len, p, rad, still: 1 }; }
const arc = (a0, a1, f, m = 12) => Array.from({ length: m + 1 }, (_, i) => f(a0 + (a1 - a0) * i / m));
/** 四根绳尾走过的点：一起往下垂，到了末端才松松地绕几个大圈 */
const TAILS = {
  a: [[-.03, -.05], [-.10, -.60], [-.24, -1.40], [-.30, -2.20], [-.46, -2.95], [-.92, -3.62], [-1.62, -4.12], [-2.06, -4.74], [-1.80, -5.38], [-1.12, -5.50], [-.66, -5.02], [-.84, -4.36], [-1.48, -4.02], [-2.16, -4.12], [-2.62, -4.62]],
  b: [[.03, -.05], [.02, -.60], [-.08, -1.40], [-.16, -2.25], [-.26, -3.05], [-.44, -3.80], [-.40, -4.60], [.14, -5.30], [1.00, -5.52], [1.72, -5.04], [1.86, -4.18], [1.36, -3.50], [.52, -3.36], [-.22, -3.78], [-.62, -4.50], [-.72, -5.30], [-.34, -6.00]],
  c: [[.06, -.04], [.34, -.62], [.78, -1.28], [1.02, -2.00], [.92, -2.72], [.50, -3.34], [.06, -3.90], [-.02, -4.50]],
  d: [[-.05, -.04], [-.22, -.62], [-.42, -1.40], [-.44, -2.20], [-.30, -2.96], [-.20, -3.60], [-.34, -4.16]],
};
/** 系的时候手往哪儿带：[x, y, 拉到几成长] */
export const PULL = { a: [-1.3, -4.6, .46], b: [.5, -4.9, .40], c: [1.7, -2.6, .55], d: [-.5, -3.4, .90] };
export const PILE = ['w', 'w1', 'w2', 'w3', 'w4', 'w5', 'd', 'a', 'b', 'c', 'k', 'k2', 'k3']; // 先画下面的，再画上面的
/** 系好的样子：在扎口一圈挨一圈绕六圈，两股互相咬住打个小结，四根绳尾垂下来 */
export function cord() {
  const B = {}, turns = 6, gap = .047, neck = .40, r = .021, kn = r * 3.1, tz = TOP + .02;
  for (let i = 0; i < turns; i++) { const y = (i - (turns - 1) / 2) * gap, k = gap * .5 * (i % 2 ? .5 : 1), s = i * 1.7; B['w' + (i || '')] = wound(arc(-.35, PI + .35, x => [(neck + .008 * Math.sin(s)) * Math.cos(x), y + k * Math.cos(x) + .008 * Math.sin(3 * x + s), -.02 + .50 * Math.max(-.4, Math.sin(x))]), 26, r); }
  B.k = wound(arc(-.35, PI + .35, x => [-.055 + kn * .9 * Math.cos(x), kn * 1.25 * Math.cos(x) + .03, tz - .10 + .20 * Math.sin(x)]), 14, r); B.k2 = wound(arc(-.35, PI + .35, x => [.055 - kn * .9 * Math.cos(x), kn * 1.25 * Math.cos(x) - .02, tz - .08 + .20 * Math.sin(x)]), 14, r); B.k3 = wound([[-.15, -.075, tz - .10], [-.07, -.03, tz + .10], [.02, .005, tz + .15], [.09, .04, tz + .11], [.15, .085, tz - .10]], 12, r);
  Object.entries({ d: 36, a: 96, b: 116, c: 48 }).forEach(([k, n], i) => { const e = even(curve(TAILS[k].map(([x, y], j) => [x, y, TOP + .06 * Math.min(j, 2)])), 900); B[k] = new Rope({ n, len: e.len, line: e.at, rad: r, thick: .025 + i * .045 }); }); return B; // 一根压着一根
}
/** 系好、静下来以后每个点的位置，由 wrap.js 演完存下来的，不手写 */
export const REST = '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';
