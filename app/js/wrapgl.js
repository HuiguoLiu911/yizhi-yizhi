// 把纸和丝带画出来（WebGL2）。画在一张透明的画布上，再贴进花束那一层。
import { N, NV, build, unroll, foot, rimOf, calm } from './wrapgeo.js';
import { RW, C } from './wrapsim.js';
import { SRC, paint } from './curl.js';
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
layout(location=0) in vec3 a; layout(location=1) in vec2 b; layout(location=2) in vec4 c; layout(location=3) in vec3 e; uniform sampler2D uC; uniform int uRow; uniform vec4 uS; uniform vec4 uView; uniform float uWS,uRoll; uniform int uPass;
out vec3 vP; out vec3 vN; out vec2 vUV; out vec2 vF; out float vV; out float vE; out float vB; flat out float vR;
void main(){ int i=int(a.x+.5),k=min(int(c.x),${N - 1}); float f=c.x-float(k); vec4 A0=texelFetch(uC,ivec2(i,uRow*2),0),B0=texelFetch(uC,ivec2(i,uRow*2+1),0); // 自己那一列
 vec3 A=normalize(mix(texelFetch(uC,ivec2(k,uRow*2),0).xyz,texelFetch(uC,ivec2(k+1,uRow*2),0).xyz,f)),B=normalize(mix(texelFetch(uC,ivec2(k,uRow*2+1),0).xyz,texelFetch(uC,ivec2(k+1,uRow*2+1),0).xyz,f)); // 卷起来的那条线上
 vec3 n=B*uS.w,T=cross(B,A),m=A*e.x+T*e.y; float g=sign(c.w),th=c.z/abs(c.w)*uRoll,cs=cos(th),sn=sin(th),u=th>1e-4?sn/th:1.,v=th>1e-4?(1.-cs)/th:0.; vec3 n1=n*cs-m*g*sn,m1=m*cs+n*g*sn,T1=T+(m1-m)*e.y,A1=A+(m1-m)*e.x;
 vec3 P=A*c.y+m*c.z*u+n*g*c.z*v+n1*a.z; P.y=(P.y-uS.x)*uS.y; P.z+=uS.z; if(P.z<-.396) P.z=-.396+(P.z+.396)*.02; vec3 q=normalize(n1-T1*(b.x/max(c.y,.2))-A1*b.y); q.y*=uS.y;
 float r=mix(uS.x*.72,A0.w,pow(a.y,1.05)); vP=P*uWS; vN=q; vV=a.y; vR=A0.w; vE=e.z; vB=n.z; vUV=vec2(a.x/${N}.,a.y); vF=vec2(r*sin(B0.w),r*cos(B0.w));
 gl_Position = uPass==2 ? uL*vec4(vP,1.) : vec4(vP.xy*uView.xy+uView.zw,-vP.z*.12,1.); }`;
const PF = LIB + SHD + `
in vec3 vP; in vec3 vN; in vec2 vUV; in vec2 vF; in float vV; in float vE; in float vB; flat in float vR; out vec4 o;
uniform vec3 uA,uB; uniform sampler2D uFo; uniform float uMat; uniform vec2 uRnd; uniform float uFold,uKind,uMin,uHem,uFF,uSet,uFade,uGrain; uniform int uPass; uniform sampler2D uAt; uniform vec4 uCell,uCell2,uCellI,uCellI2; uniform float uHasL;
float curve(float x){return x<.62?x:.62+.42*(1.-exp(-(x-.62)/.46));}
float at2(vec4 c){float b=texture(uAt,c.xy+clamp(vUV,.003,.997)*c.zw).r;return b*b*2.2;}
void main(){ bool outer=gl_FrontFacing==(uFF>0.); if(uPass==0&&vB>0.) discard; if(uPass==1&&vB<=0.) discard; if(uKind>.5&&uPass<2&&length(vF)<uMin) discard; // 衬纸只到扎口，不从丝带下面露出来
 if(uPass==2){if(uSet>sieve(gl_FragCoord.xy)) discard;o=vec4(1);return;}
 vec3 n=normalize(vN)*(outer?1.:-1.); vec3 col=outer?uA:uB; float edge=vE; // 离纸边多远
 float hem=0.; if(uHem>0.&&outer){ float h=uHem*(1.+.16*sin(vUV.x*9.)); float aa=max(fwidth(vV)*vR,.004); hem=1.-smoothstep(h-aa,h+aa,edge); col=mix(col,uB,hem); }
 float sc=uMat>1.5?.17:uMat>.5?.15:.125; vec2 q=fract(vF*sc+uMat*.31+uRnd)*.996+.002; vec2 gr=vec2(textureGrad(uFo,vec2(q.x*.5,(uMat+q.y)/3.),dFdx(vF*sc*.5),dFdy(vF*sc*.5)).r,textureGrad(uFo,vec2(q.x*.5+.5,(uMat+q.y)/3.),dFdx(vF*sc*.5),dFdy(vF*sc*.5)).r)*2.-1.;
 vec3 px=dFdx(vP),py=dFdy(vP); vec2 fx=dFdx(vF),fy=dFdy(vF); float dt=fx.x*fy.y-fx.y*fy.x; vec3 Tu=normalize(px*fy.y-py*fx.y+1e-9)*sign(dt),Tv=normalize(py*fx.x-px*fy.x+1e-9)*sign(dt); float ks=(outer?-1.:1.)*uFold; vec3 n2=normalize(n+(Tu*gr.x+Tv*gr.y)*ks);
 float g=noise(vF*92.)*.6+noise(vF*210.)*.4, f=noise(vec2(vF.x*46.,vF.y*5.))*.5+noise(vec2(vF.y*52.+9.,vF.x*6.))*.5;
 col*=mix(.972+.056*g,(.86+.13*g)*(.90+.22*f),uGrain);
 float ndl=dot(n2,SUN), sh=shade(vP,n,.006), nd=max(dot(n,SUN),0.); float L=.40+.16*n2.z+max(ndl,0.)*.86*sh+max(-ndl,0.)*.16; vec3 lit=vec3(L);
 vec3 H=normalize(SUN+vec3(0.,0.,1.)); float nh=max(dot(n2,H),0.), sp=uKind>.5||uGrain>.5?0.:pow(nh,9.)*.085+pow(nh,48.)*.075, rim=uKind>.5?0.:pow(1.-min(abs(n.z),1.),3.)*.10;
 if(uHasL>0.){ vec4 cl=outer?uCell:uCell2,ci=outer?uCellI:uCellI2; if(ci.z>0.){ // 光是一张纸一张纸真算出来的：直射的一份，纸和纸之间弹来弹去的一份（弹过的光带着纸的颜色）
   float D=max(at2(cl)*1.16,(outer?.70:.95)*(1.-smoothstep(.09,.17,vV)))*mix(.40,1.,sh),I=max(at2(ci)*1.25,mix(.52,.20,smoothstep(.06,.26,vV))); D*=clamp(1.+(max(ndl,0.)-nd)/(nd+.42)*1.25,.55,1.6); I*=clamp(1.+.7*dot(n2-n,vec3(-.42,.62,.40)),.7,1.3); vec3 hue=col/max(max(col.r,col.g),max(col.b,.001)); lit=mix(lit,D*vec3(1.025,1.,.97)+I*mix(vec3(1.),hue,.75)+(sp+rim)*min(D*1.5+I*.3,1.),uSet);
  } else if(cl.z>0.){ float B=texture(uAt,cl.xy+clamp(vUV,.004,.996)*cl.zw).r; B=B*B*1.35*1.16; B=max(B,.42*(1.-smoothstep(.02,.30,vV))); B*=clamp((.42+max(ndl,0.))/(.42+nd),.55,1.6); lit=mix(lit,vec3(B*mix(.45,1.,sh)),uSet); } }
 if(uHem>0.&&outer){ float h=uHem*(1.+.16*sin(vUV.x*9.)); lit*=1.-.30*smoothstep(.10,.0,edge-h)*(1.-hem); lit*=1.+.05*hem; }
 lit*=1.+.14*smoothstep(.026,.0,edge); // 裁开的纸边，露出一线白
 float al=1.; if(uKind>.5){ float fr=1.-abs(n.z); al=mix(.93,.995,clamp(fr*1.6+.25*(g-.5),0.,1.)); lit=mix(lit,vec3(1.02),.24); }
 L=max(lit.r,max(lit.g,lit.b)); lit*=curve(L)/max(L,.001); col=enc(col*lit*mix(vec3(1.04,.99,.94),vec3(1.),clamp(L*1.05,0.,1.))); al*=uFade; o=vec4(col*al,al); }`;
const RV = LIB + `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 t; uniform vec4 uView; uniform int uPass; out vec3 vP; out vec3 vN; out vec4 vT;
void main(){ vP=p; vN=n; vT=t; gl_Position = uPass==2 ? uL*vec4(p,1.) : vec4(p.xy*uView.xy+uView.zw,-p.z*.12,1.); }`;
const RF = LIB + SHD + `
in vec3 vP; in vec3 vN; in vec4 vT; out vec4 o; uniform vec3 uA; uniform float uFade; uniform int uPass; uniform float uLen;
// 手撕真丝：平纹、薄、软，光顺着布面淌过去，边上有一层细绒
void main(){ float e=abs(vT.y)*2., sd=vT.y<0.?0.:31., fr=noise(vec2(vT.x*52.+sd,sd))*.55+noise(vec2(vT.x*150.+sd,3.))*.45, lo=noise(vec2(vT.x*3.1+sd,9.)); float lim=.93+.03*lo, al=1.-smoothstep(lim+.02*fr,lim+.05+.10*fr*fr,e), fluff=smoothstep(lim-.05,lim+.05,e);
 float end=uLen-vT.x; if(vT.w!=0.) al*=smoothstep(.0,.03,end-abs(vT.w)*(1.+2.*sign(vT.w)*vT.y)-.04*noise(vec2(vT.y*90.,1.))-.02*noise(vec2(vT.y*14.,5.))); if(uPass==2){ if(al<.5) discard; o=vec4(1); return; }
 vec3 n=normalize(vN); if(n.z<0.) n=-n; vec3 T=normalize(dFdx(vP)*dFdy(vT.y)-dFdy(vP)*dFdx(vT.y)+1e-9); T=normalize(T-n*dot(T,n)); vec3 S=cross(n,T);
 float w1=noise(vec2(vT.x*1.3+2.,vT.y*5.))-.5,w2=noise(vec2(vT.x*2.1+7.,vT.y*11.+3.))-.5; n=normalize(n+S*(w1*.30*(.45+vT.z)+w2*.16*(.35+vT.z))+T*(noise(vec2(vT.x*3.7,vT.y*2.+11.))-.5)*.16);
 vec2 wv=vec2(vT.x*128.,vT.y*84.),dw=fwidth(wv); float seen=1.-smoothstep(.25,.65,max(dw.x,dw.y)),weave=(sin(wv.x*6.283)*sin(wv.y*6.283))*seen, slub=noise(vec2(vT.x*2.4,vT.y*120.))-.5;
 float ndl=dot(n,SUN),sh=shade(vP,n,.0045); vec3 H=normalize(SUN+vec3(0.,0.,1.)); float th=dot(T,H),nh=max(dot(n,H),0.),st=sqrt(max(1.-th*th,0.)),sp=(pow(st,26.)*.20+pow(st,110.)*.16)*smoothstep(.15,.85,nh)+pow(nh,40.)*.06,rim=pow(1.-min(n.z,1.),3.);
 float dif=max(ndl,0.)*.56+max(ndl*.5+.5,0.)*.38; float L=.25+.15*n.z+dif*.80*mix(.26,1.,sh)+max(-ndl,0.)*.16; // 真丝透一点光，背光的地方也不死黑
 vec3 c=mix(uA,pow(uA,vec3(.80)),.35*clamp(1.-L,0.,1.))*L*(1.+weave*.05+slub*.05); c+=(uA*.62+.10)*(sp*mix(.25,1.,sh)+rim*.16); c=mix(c,c*1.10+.03,fluff*.7); c*=1.-.16*vT.z*(.5-w1);
 al*=uFade; o=vec4(enc(c)*al,al); }`;
/** 光照方向的正交投影 */
function sunMat() { const S = [-.674, .539, .505], up = [0, 0, 1], c = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], u = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, x = u(c(up, S)), y = c(S, x), k = 1 / 8.6, o = [0, 1, 0], d = v => v[0] * o[0] + v[1] * o[1] + v[2] * o[2]; return new Float32Array([x[0] * k, y[0] * k, -S[0] * k, 0, x[1] * k, y[1] * k, -S[1] * k, 0, x[2] * k, y[2] * k, -S[2] * k, 0, -d(x) * k, -d(y) * k, d(S) * k, 1]); }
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
  style(id) { if (this.styles[id]) return this.styles[id]; const g = this.make(id); let r; while (!(r = g.next()).done); return this.styles[id] = r.value; }
  async soon(id) { if (this.styles[id]) return; const g = this.make(id); let r; while (!(r = g.next()).done) await new Promise(k => setTimeout(k)); this.styles[id] ??= r.value; }
  *make(id) {
    const gl = this.gl, S = build(id), list = Object.values(S), W = N + 1, idx = []; for (let j = 0; j < NV; j++) for (let i = 0; i < N; i++) { const a = j * W + i; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
    const ib = gl.createBuffer(); 
    for (const [row, sh] of list.entries()) { yield;
      const Z = 12, V = new Float32Array(W * (NV + 1) * Z), d = new Float32Array(W * (NV + 1)), r0 = sh.a * .72, rad = (i, j) => r0 + (sh.R[i] - r0) * (j / NV) ** 1.05; for (let j = 0; j <= NV; j++) for (let i = 0; i <= N; i++) d[j * W + i] = sh.dent(sh.s[i], rad(i, j), sh.R[i]) * calm(foot(sh, i, rad(i, j))[2]);
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= N; i++) { const k = (j * W + i) * Z, a = Math.max(0, i - 1), b = Math.min(N, i + 1), c = Math.max(0, j - 1), e = Math.min(NV, j + 1); V[k] = i; V[k + 1] = j / NV; V[k + 2] = d[j * W + i]; V[k + 3] = (d[j * W + b] - d[j * W + a]) / (sh.s[b] - sh.s[a]); V[k + 4] = (d[e * W + i] - d[c * W + i]) / (rad(i, e) - rad(i, c)); V.set(foot(sh, i, rad(i, j)), k + 5); V[k + 11] = rimOf(sh, i, rad(i, j)); }
      sh.vao = gl.createVertexArray(); gl.bindVertexArray(sh.vao); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); [[3, 0], [2, 3], [4, 5], [3, 9]].forEach(([c, o], l) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, Z * 4, o * 4); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); if (!row) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null); sh.row = row; sh.out = { D: new Float32Array(W * 3), N: new Float32Array(W * 3) };
    }
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W, list.length * 2); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { S, list, tex, count: idx.length, data: new Float32Array(W * list.length * 8), W };
  }
  /** 灰度图 → 贴图 */
  tex(img, mip = false) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
  /** 更新一张纸现在的弯法。q(i)：弯了几成，lay：贴着台面多少 */
  bend(st, sh, q, lay, more) { unroll(sh, q, sh.out, lay, more); this.lay(st, sh); }
  /** 算好的弯法交给显卡 */
  lay(st, sh) { const { data, W } = st, o = sh.out, a = sh.row * 2 * W * 4, b = a + W * 4; for (let i = 0; i < W; i++) { data[a + i * 4] = o.D[i * 3]; data[a + i * 4 + 1] = o.D[i * 3 + 1]; data[a + i * 4 + 2] = o.D[i * 3 + 2]; data[a + i * 4 + 3] = sh.R[i]; data[b + i * 4] = o.N[i * 3]; data[b + i * 4 + 1] = o.N[i * 3 + 1]; data[b + i * 4 + 2] = o.N[i * 3 + 2]; data[b + i * 4 + 3] = sh.s[i] - sh.S / 2; } st.dirty = true; }
  /** 一条丝带的网格：把模拟的点插细，结附近加上收拢的细褶 */
  ribbon(key, s) {
    const gl = this.gl, F = 5, U = 24, n = (s.n - 1) * F + 1; let R = this.rib[key]; if (!R || R.n !== n) { const idx = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < U; j++) { const a = i * (U + 1) + j; idx.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1); } R = this.rib[key] = { n, P: new Float32Array(n * (U + 1) * 3), V: new Float32Array(n * (U + 1) * 10), count: idx.length, vao: gl.createVertexArray(), vb: gl.createBuffer() }; gl.bindVertexArray(R.vao); gl.bindBuffer(gl.ARRAY_BUFFER, R.vb); gl.bufferData(gl.ARRAY_BUFFER, R.V.byteLength, gl.DYNAMIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 40, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null); R.f = [1.6, 2.7, 3.9].map((f, k) => [f, s.seed * 2.1 + k * 1.7, .7 - k * .12]); }
    const p = s.p, P = R.P, V = R.V, W = U + 1, cr = (a, b, c, d, f) => .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f), row = new Float32Array(C * 3);
    for (let i = 0; i < n; i++) { const x = i / F, k = Math.min(s.n - 2, x | 0), f = x - k, a = Math.max(0, k - 1) * C, b = k * C, c = (k + 1) * C, d = Math.min(s.n - 1, k + 2) * C; for (let j = 0; j < C * 3; j++) row[j] = cr(p[a * 3 + j], p[b * 3 + j], p[c * 3 + j], p[d * 3 + j], f); for (let j = 0; j <= U; j++) { const y = j / U * (C - 1), m = Math.min(C - 2, y | 0), g = y - m, e = i * W + j; for (let q = 0; q < 3; q++) P[e * 3 + q] = cr(row[Math.max(0, m - 1) * 3 + q], row[m * 3 + q], row[(m + 1) * 3 + q], row[Math.min(C - 1, m + 2) * 3 + q], g); } }
    const nrm = (i, j, o) => { const a = (Math.max(0, i - 1) * W + j) * 3, b = (Math.min(n - 1, i + 1) * W + j) * 3, c = (i * W + Math.max(0, j - 1)) * 3, d = (i * W + Math.min(U, j + 1)) * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[d] - P[c], v = P[d + 1] - P[c + 1], w = P[d + 2] - P[c + 2]; const X = y * w - z * v, Y = z * u - x * w, Z = x * v - y * u, l = Math.hypot(X, Y, Z) || 1; o[0] = X / l; o[1] = Y / l; o[2] = Z / l; }, nn = [0, 0, 0], add = new Float32Array(n * W * 3);
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * s.len, near = s.tight ? 0 : s.loop ? Math.min(x, s.len - x) : x, tight = Math.exp(-near / .75); for (let j = 0; j <= U; j++) { nrm(i, j, nn); const e = j / U - .5; let h = 0; for (const [f, ph, a] of R.f) h += a * Math.sin(e * Math.PI * 2 * f + ph + x * .4); h *= .050 * tight + .006; const k = (i * W + j) * 3; add[k] = nn[0] * h; add[k + 1] = nn[1] * h; add[k + 2] = nn[2] * h; } }
    for (let k = 0; k < P.length; k++) P[k] += add[k];
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * s.len, near = s.tight ? 0 : s.loop ? Math.min(x, s.len - x) : x; for (let j = 0; j <= U; j++) { nrm(i, j, nn); const k = (i * W + j) * 3, v = (i * W + j) * 10; V[v] = P[k]; V[v + 1] = P[k + 1]; V[v + 2] = P[k + 2]; V[v + 3] = nn[0]; V[v + 4] = nn[1]; V[v + 5] = nn[2]; V[v + 6] = x; V[v + 7] = j / U - .5; V[v + 8] = Math.exp(-near / .7); V[v + 9] = s.cut || 0; } }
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
    let layer = 0; const paper = (sh, ps) => { const c = mat, T = sh.kind === 'tissue', A = T ? c.tis : sh.face === 1 ? c.a : c.b, B = T ? c.tis : sh.kind !== 'flap' ? A : sh.face === 1 ? c.b : c.a, u = pp.u; gl.uniform1i(u.uRow, sh.row); gl.uniform4f(u.uS, sh.a, sh.sgn, sh.z0, sh.flip); gl.uniform1f(u.uRoll, sh.roll ?? 1); gl.uniform1f(u.uSet, atlas ? set[sh.name] ?? 1 : 0); if (ps !== 2) { gl.uniform3fv(u.uA, A); gl.uniform3fv(u.uB, B); gl.uniform1f(u.uKind, T ? 1 : 0); gl.uniform1f(u.uMin, sh.a * 1.09 * (atlas ? set[sh.name] ?? 1 : 0)); gl.uniform1f(u.uMat, T ? 2 : c.grain ? 1 : 0); gl.uniform1f(u.uFold, T ? .34 : c.grain ? .17 : .07); gl.uniform2f(u.uRnd, sh.row * .37, sh.row * .61); gl.uniform1f(u.uHem, sh.hem || 0); gl.uniform1f(u.uGrain, c.grain || 0); gl.uniform1f(u.uFade, fade); const q = cells[sh.name + '+'], q2 = cells[sh.name + '-']; gl.uniform1f(u.uHasL, atlas && (q || q2) ? 1 : 0); for (const [n, v, i] of [['uCell', q, 0], ['uCell2', q2, 0], ['uCellI', q, 4], ['uCellI2', q2, 4]]) gl.uniform4fv(u[n], v && v.length > i ? v.slice(i, i + 4) : [0, 0, 0, 0]); } gl.uniform1f(u.uFF, sh.flip * sh.sgn < 0 ? 1 : -1); gl.uniform1i(u.uPass, ps); gl.bindVertexArray(sh.vao); if (ps !== 2) { const k = layer++; gl.depthRange(1 - (k + 1) / 16, 1 - k / 16); } gl.drawElements(gl.TRIANGLES, st.count, gl.UNSIGNED_SHORT, 0); };
    const band = (R, ps) => { const u = rp.u; gl.uniform1i(u.uPass, ps); gl.uniform1f(u.uLen, R.len); if (ps < 2) { gl.uniform3fv(u.uA, ribCol); gl.uniform1f(u.uFade, o.tieFade ?? 1); } gl.bindVertexArray(R.vao); gl.drawElements(gl.TRIANGLES, R.count, gl.UNSIGNED_SHORT, 0); };
    const rview = [kx, ky, view[2], 1 - 2 * (o.ry ?? oy) / cv.height]; const use = (p, ps) => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uL, false, this.L); if (ps < 2) { gl.uniform4fv(p.u.uView, p === rp ? rview : view); gl.uniform1f(p.u.uShOn, 1); } if (p === pp) { gl.uniform1f(p.u.uWS, ws); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st.tex); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, atlas || this.blank); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.fold || this.blank); } };
    if (o.shadow !== false) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.SM, this.SM); gl.clear(gl.DEPTH_BUFFER_BIT); if (st) { use(pp, 2); for (const s of st.list) if ((set[s.name] ?? 1) < 1 || !atlas) paper(s, 2); } if (ribs.length) { use(rp, 2); ribs.forEach(r => band(r, 2)); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); o.shadow = false; }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sh); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (st) { use(pp, pass); const L = st.list; if (pass === 0) { L.filter(s => s.kind === 'back' || s.kind === 'skirt').forEach(s => paper(s, 3)); L.filter(s => s.kind === 'flap').forEach(s => paper(s, 0)); L.filter(s => s.kind === 'tissue').forEach(s => paper(s, s.flap ? 0 : 3)); } else { L.filter(s => s.kind === 'tissue' && s.flap).forEach(s => paper(s, 1)); L.filter(s => s.kind === 'flap').forEach(s => paper(s, 1)); } }
    gl.depthRange(0, 1 / 16); if (pass === 1 && ribs.length) { use(rp, 1); ribs.forEach(r => band(r, 1)); } gl.depthRange(0, 1); return cv;
  }
}
export { lin };
