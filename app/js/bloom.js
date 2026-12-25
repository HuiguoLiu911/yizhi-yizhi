// 花的画法：每一枝都有真的高低（img/z 里的起伏图）。先算每一处最上面是谁、有多高，再算挨着的地方被挡掉多少光，最后上颜色。
// 花头能在空间里转一点，花茎能弯。花和花分前后：前面那朵整朵压在上面，不会一片片互相戳穿；高低只用来算影子。没有 WebGL2 时，art.js 用老办法画。
import { FLOWERS } from './flowers.js';
import { HEAD, LEAF } from './leaves.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), NU = 40, NV = 76, LOW = 300, SPAN = 1400; // 高度存的范围：-300 到 1100
const LIB = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
float hgt(vec4 g){return (g.r*65280.+g.g*255.)/65535.*${SPAN}.-${LOW}.;}
vec3 dec(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);} vec3 enc(vec3 c){c=max(c,0.);return max(1.055*pow(c,vec3(.416666667))-.055,0.);}`;
const V = LIB + `
in vec2 a; uniform sampler2D uZ; uniform vec2 uView; uniform vec4 uImg,uHd,uLen,uPose,uTilt,uBend,uZb; uniform vec3 uOrg; out vec2 vT,vB; out float vH;
float zat(vec2 p){return textureLod(uZ,p/uImg.xz,0.).r*1.5-.35;}
void main(){ float w=uImg.x,y0=uImg.z,r=uHd.z,cut=min(y0,uLen.x),yh=min(cut,uHd.y+1.35*r),v=a.y,y=v<.62?v/.62*yh:v<.88?yh+(v-.62)/.26*(cut-yh):cut+(v-.88)/.12*(uLen.y-cut);
 vec2 t=vec2(a.x*w,y),L=(t-uHd.xy)/r,s=vec2(w/${NU}.,yh/${(NV * .62).toFixed(1)}); float z=zat(t); z=max(z,max(max(zat(t+vec2(s.x,0.)),zat(t-vec2(s.x,0.))),max(zat(t+vec2(0.,s.y)),zat(t-vec2(0.,s.y))))); // 往外扩一格：花瓣的边整片跟着花瓣走，不会被拉成锯齿
 float fx=uTilt.w,R=uPose.z,w1=1.-smoothstep(.75,2.1,L.y),w2=1.-smoothstep(.7,1.5,L.y); vec2 P=vec2(L.x*fx,L.y); float q=uTilt.z*w2,cq=cos(q),sq=sin(q); P=vec2(P.x*cq-P.y*sq,P.x*sq+P.y*cq); float pl=dot(P,uTilt.xy)*w1; P=P*(1.-.5*dot(uTilt.xy,uTilt.xy)*w1)+(z-uZb.z)*uTilt.xy*w1; P*=R;
 if(uBend.z>.5){ float e0,d0,e,d; if(uBend.z<1.5){ float k=clamp(1.-P.y/uBend.y,0.,2.); e0=uBend.x; d0=-1.5*uBend.x/uBend.y; e=uBend.x*(3.*k*k-k*k*k)*.5; d=-uBend.x/uBend.y*(3.*k-1.5*k*k); if(P.y>=uBend.y){e=0.;d=0.;} } else { float k=max(0.,P.y/uBend.y); e0=0.; d0=0.; e=uBend.x*k*k; d=2.*uBend.x*k/uBend.y; }
  float a0=-atan(d0),a1=-atan(d); vec2 A=vec2(e0,0.)+vec2(P.x*cos(a0)-P.y*sin(a0),P.x*sin(a0)+P.y*cos(a0)),B=vec2(e+P.x*cos(a1),P.y+P.x*sin(a1)); P=mix(A,B,smoothstep(.55,1.15,P.y/R)); }
 float c=cos(uPose.w),n=sin(uPose.w); vec2 S=uPose.xy+vec2(P.x*c-P.y*n,P.x*n+P.y*c); vT=t; vB=(S-uOrg.xy)*uOrg.z; vH=uZb.x-pl*uZb.y; gl_Position=vec4(S.x/uView.x*2.-1.,1.-S.y/uView.y*2.,0.,1.); }`;
const COL = `
in vec2 vT,vB; in float vH; uniform sampler2D uC,uZ; uniform vec4 uImg,uHd,uLen,uZb,uTa,uTb,uHid,uLb[4]; uniform vec4 uHr; uniform vec2 uLs[4]; uniform int uLn; uniform float uAl; uniform vec2 uCap;
vec4 tex(float bias){ float y=vT.y,b=uLen.x; if(y>=b) y=uImg.w+y-b; else if(y>=uImg.z) y=uImg.w-mod(b-y,uLen.z); vec2 q=vec2(uImg.x,uLen.w); return textureGrad(uC,vec2(vT.x,y)/q,dFdx(vT)/q*bias,dFdy(vT)/q*bias); }
/* 收进纸里多少：扎口附近那条线以下的花茎、会伸到纸缝外面的那组叶子。花头不收 */
float gone(){ if(uHid.w<.5) return 0.; float d=length(vT-uHd.xy)/uHd.z,x=abs(vB.x),y=vB.y,side=vB.x<0.?uHid.x:uHid.y,g;
 if(y<uTb.y){ float l=x<50.?mix(uTb.y,-8.,clamp((x-uTb.x)/max(50.-uTb.x,1.),0.,1.)):x<uTa.x?mix(-8.,uTa.y,(x-50.)/(uTa.x-50.)):mix(uTa.y,uTa.w,clamp((x-uTa.x)/(uTa.z-uTa.x),0.,1.)); g=side*smoothstep(-8.,2.,y-l); }
 else { float h=y-uTb.y,a=uTb.x+(uTb.z-uTb.x)*h/(uTb.w-uTb.y),b=uTb.x+(uHr.z-uTb.x)*min(h/420.,1.); g=x>b?side:uHid.z*max(smoothstep(0.,5.,x-a),smoothstep(0.,5.,y-uTb.w)); }
 vec4 c=tex(1.); float top=max(c.r,max(c.g,c.b))/max(c.a,.01),leafy=max(smoothstep(abs(uHr.w)-.02,abs(uHr.w),d),1.-max(smoothstep(-.06,.06,c.r/max(c.g,.004)-mix(uHr.w<0.?9.:1.7,1.06,smoothstep(.4,.6,top))),uHr.w<0.?0.:smoothstep(1.02,1.12,c.b/max(c.g,.004)))); /* 花瓣伸得到的范围里只收叶子：偏红、偏紫、又亮又不绿的是花瓣 */ float line=g; g*=smoothstep(uHr.x-.02,uHr.x+.02,d); for(int i=0;i<4;i++){ if(i>=uLn) break; vec4 b=uLb[i]; if(vT.y>b.x&&vT.y<b.y&&(vT.x-mix(b.z,b.w,(vT.y-b.x)/(b.y-b.x)))*uLs[i].x>0.) g=max(g,max(uLs[i].y,line)*smoothstep(uHr.y-.02,uHr.y+.02,d)*leafy); } return g; }
/* 点一下抬起来的那朵：只有花头浮到上面，往下的茎和叶慢慢隐进原来的位置 */
float capped(){ return uCap.y>0.?1.-uCap.y*smoothstep(uCap.x,uCap.x*1.45,length(vT-uHd.xy)/uHd.z)*smoothstep(0.,.5,(vT.y-uHd.y)/uHd.z):1.; }
float high(){ return vH+(texture(uZ,vT/uImg.xz).r*1.5-.35)*uZb.y; }`;
/** 第一遍：最上面是谁、多高 */
const FG = LIB + COL + `
uniform float uWe; out vec4 o; void main(){ float k=(1.-gone())*capped(); if(tex(1.).a*k<.5) discard; float h=clamp((high()+${LOW}.)/${SPAN}.,0.,1.),q=floor(h*65535.+.5); gl_FragDepth=1.-(uZb.w+h*.9)/256.; o=vec4(floor(q/256.)/255.,mod(q,256.)/255.,uZb.w/255.,uAl*uWe*k); }`;
const VQ = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a*2.-1.,0.,1.); }`;
/** 第二遍：旁边比自己高的花挡掉多少光。只算别的花，自己的明暗照片里已经有了 */
const FS = LIB + `
uniform sampler2D uG; uniform vec4 uK; uniform vec2 uLat; uniform ivec2 uMax; uniform vec3 uO[22]; uniform vec3 uS[26]; out vec4 o; vec3 rd(vec2 p){ vec4 g=texelFetch(uG,clamp(ivec2(p),ivec2(0),uMax),0); return vec3(hgt(g),floor(g.b*255.+.5),g.a); }
/* 整朵分前后：压在上面的花瓣，紧贴着的地方总要在下面那朵上留一道影子；被压着的再鼓，也不往上面那朵上落影子 */
float over(vec3 s,float me,float d,float r){ return me<.5?d:s.y>me?max(d,16.-r*.1):d-26.; }
void main(){ vec2 p=gl_FragCoord.xy*uK.y+uLat; vec3 c=rd(p); float bg=step(c.y,.5),h=mix(c.x,uK.z,bg),ao=0.,wt=0.,sh=0.;
 for(int i=0;i<22;i++){ vec3 s=rd(p+uO[i].xy*uK.x); float r=uO[i].z,f=1.-r/86.; wt+=f; if(s.y>.5&&s.y!=c.y) ao+=s.z*f*clamp((over(s,c.y,s.x-h,r)-2.)/(r*.9),0.,1.); }
 for(int i=0;i<26;i++){ vec3 s=rd(p+uS[i].xy*uK.x); float r=uS[i].z; if(s.y>.5&&s.y!=c.y) sh+=s.z*clamp((over(s,c.y,s.x-h,r)-r*uK.w)/(7.+r*.16),0.,1.); }
 o=vec4(clamp(ao/wt*1.9,0.,1.),clamp(sh/7.,0.,1.),c.y/255.,1.); }`;
const FB = LIB + `
uniform sampler2D uG; uniform ivec2 uMax; out vec4 o; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(uG,p,0); vec3 s=vec3(c.rg,1.)*1.2; s.z=1.2; s.xy=c.rg*1.2; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ if(x==0&&y==0) continue; vec4 t=texelFetch(uG,clamp(p+ivec2(x,y),ivec2(0),uMax),0); if(abs(t.b-c.b)<.002){ float w=exp(-float(x*x+y*y)*.22); s+=vec3(t.rg*w,w); } } o=vec4(s.xy/s.z,c.b,1.); }`;
/** 从低清的那张里取暗部：只认同一枝花的 */
const UP = `
uniform sampler2D uG,uA,uA1,uA2; uniform vec4 uOff; uniform vec2 uLat; uniform vec3 uMix; uniform ivec2 uMax,uMaxA; void look(sampler2D A,vec2 p,vec2 id,float k,inout vec3 sum,inout vec2 rest){ vec2 q=(p-uLat)/uOff.z-.5,f=fract(q); ivec2 b=ivec2(floor(q)); vec3 s=vec3(0.); vec2 any=vec2(0.); for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec4 t=texelFetch(A,clamp(b+ivec2(x,y),ivec2(0),uMaxA),0); float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)+.001; any+=t.rg*w; if(min(abs(t.b*255.-id.x),abs(t.b*255.-id.y))<.5) s+=vec3(t.rg*w,w); } sum+=s*k; rest+=any*k; }
/* 有花正在落下时，“还悬着”和“已经站好”各算一份影子，按落到几成来混，影子就不会一跳。哪一份里这个地方被别的花盖住了，就不算那一份 */
vec2 dark(vec2 p,vec2 id){ vec3 s=vec3(0.); vec2 r=vec2(0.); look(uA,p,id,uMix.x,s,r); if(uMix.y>0.) look(uA1,p,id,uMix.y,s,r); if(uMix.z>0.) look(uA2,p,id,uMix.z,s,r); return s.z>.02?s.xy/s.z:r*(id.x+id.y<.5?0.:.7); }`;
/** 第三遍：颜色。暗的地方颜色更浓，不是发灰：光在花瓣之间弹来弹去就是这样 */
const FC = LIB + COL + UP + `
uniform vec4 uSh,uGl; uniform vec2 uId; uniform float uGw; out vec4 o; void main(){ float keep=(1.-gone())*capped(); vec4 t=tex(.8); if(t.a*keep<.004) discard; vec2 p=gl_FragCoord.xy-uOff.xy; float h=high(),id=uZb.w,own=99.; for(int i=0;i<4;i++){ vec4 g=texelFetch(uG,clamp(ivec2(p+vec2(i&1,i>>1)*1.-.5),ivec2(0),uMax),0); own=min(own,floor(g.b*255.+.5)==id?hgt(g)-h:0.); } /* 自己的花瓣盖住自己的：四周都比它高才算，不然花瓣边上会裂一条缝 */
 float al=uAl*keep*(1.-smoothstep(7.,12.,own)); if(al*t.a<.004) discard; vec3 c=dec(t.rgb/t.a); vec2 s=uSh.x>0.?dark(p,uSh.y>.5?vec2(-9.):uId)*uSh.x:vec2(0.); float d=1.02*(1.-exp(-(s.x*1.45+s.y*1.15)))+uSh.z; c*=exp(-d*(1.55-.98*c)); c=enc(c);
 if(uGw>0.){ float g=clamp(dot(p-uGl.xy,uGl.zw),0.,1.),u=max(0.,(g-.4)/.6); c=mix(c,mix(vec3(1.,.98,.925),vec3(.180,.149,.204),u),uGw*(g<.4?.10-.25*g:.20*u)); } /* 整束花身上那层光，快落下的这枝先慢慢吃上 */ o=vec4(c*t.a,t.a)*al; }`;
/** 落在后面那张纸上的影子 */
const FP = LIB + UP + `
uniform vec4 uSh; out vec4 o; void main(){ vec2 p=gl_FragCoord.xy-uOff.xy; vec2 s=dark(p,vec2(0.)); float a=.62*(1.-exp(-(s.x*.9+s.y*1.05)))*uSh.x; o=vec4(uSh.yzw*a,a); }`;

class Bloom {
  constructor() {
    const cv = this.cv = document.createElement('canvas'); cv.width = cv.height = 8; const gl = this.gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: false }); if (!gl) throw Error('no webgl2');
    this.par = gl.getExtension('KHR_parallel_shader_compile'); this.raw = { g: this.prog(V, FG), s: this.prog(VQ, FS), b: this.prog(VQ, FB), c: this.prog(V, FC), p: this.prog(VQ, FP) }; this.tex = new Map(); this.w = this.h = this.aw = this.ah = 0;
    const P = new Float32Array((NU + 1) * (NV + 1) * 2), I = []; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const n = j * (NU + 1) + i; P[n * 2] = i / NU; P[n * 2 + 1] = j / NV; if (i < NU && j < NV) I.push(n, n + 1, n + NU + 1, n + 1, n + NU + 2, n + NU + 1); } this.count = I.length;
    const vao = (data, idx) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); } gl.bindVertexArray(null); return v; };
    this.grid = vao(P, I); this.quad = vao(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    this.O = new Float32Array(66); for (let i = 0; i < 22; i++) { const r = 5 + 66 * (i + .5) / 22, a = i * 2.39996; this.O.set([Math.cos(a) * r, Math.sin(a) * r, r], i * 3); }
    this.S = new Float32Array(78); for (let i = 0; i < 13; i++) for (let j = 0; j < 2; j++) { const r = 4 + 118 * (i / 12) ** 1.35, l = (j ? 1 : -1) * (.05 + .03 * (i % 3)); this.S.set([(-.756 - l * .654) * r, (.654 - l * .756) * r, r], (i * 2 + j) * 3); } // 朝着光走：左上。这里 y 朝上
  }
  prog(v, f) { const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); } gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return p; }
  async compiled() { const { gl, par, raw } = this, L = Object.values(raw); for (let i = 0; par && i < 400 && !L.every(p => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)); i++) await new Promise(r => setTimeout(r, 16)); this.p ??= Object.fromEntries(Object.entries(raw).map(([k, p]) => [k, this.use(p)])); }
  use(p) { const gl = this.gl; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('花的着色器没编过：' + (gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map(o => gl.getShaderInfoLog(o)).join(''))); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); } gl.useProgram(p); for (const [k, v] of [['uC', 0], ['uZ', 1], ['uG', 2], ['uA', 3], ['uA1', 4], ['uA2', 5]]) if (u[k]) gl.uniform1i(u[k], v); return { p, u }; }
  /** 图 → 贴图 */
  load(key, img, grey) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !grey); grey ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); if (!grey) gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, grey ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); this.tex.set(key, t); return t; }
  drop(key) { const t = this.tex.get(key); if (t) { this.gl.deleteTexture(t); this.tex.delete(key); } }
  size(w, h, aw, ah) { // 画布和中间那几张图，只往大了长。g 两张：花还悬着的样子、都站好的样子；暗部那几张是低清的
    const gl = this.gl, cv = this.cv, up = (v, n) => Math.ceil(v / n) * n, free = f => { if (f) { gl.deleteFramebuffer(f.f); gl.deleteTexture(f.t); } };
    const mk = (W, H, d) => { const f = gl.createFramebuffer(), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (d) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); return { f, t }; };
    if (w > this.w || h > this.h) { this.w = Math.max(this.w, up(w, 512)); this.h = Math.max(this.h, up(h, 512)); cv.width = this.w; cv.height = this.h; this.g?.forEach(free); if (this.depth) gl.deleteRenderbuffer(this.depth); const d = this.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.w, this.h); this.g = [0, 1].map(() => mk(this.w, this.h, d)); }
    if (aw > this.aw || ah > this.ah) { this.aw = Math.max(this.aw, up(aw, 256)); this.ah = Math.max(this.ah, up(ah, 256)); this.a?.forEach(free); this.a = [0, 1, 2, 3].map(() => mk(this.aw, this.ah)); }
  }
}
let B = null, dead = false, lost = 0, going = null;
export const never = () => dead;
export const ready = () => !!B?.p && !B.gl.isContextLost();
/** 本来好好的，显卡刚被手机收走，正在重新备 */
export const again = () => !dead && (lost > 0 || !!B?.gl.isContextLost());
export function start() { if (dead) return Promise.resolve(false); return (going ??= (async () => { try { const b = B ?? new Bloom(); B = b; b.cv.addEventListener('webglcontextlost', () => { if (B === b) { B = null; going = null; if (++lost > 4) dead = true; } }, { once: true }); await b.compiled(); return true; } catch (e) { if (B?.gl.isContextLost()) { B = null; going = null; if (++lost > 4) dead = true; return false; } console.warn('花用老办法画：', e.message); dead = true; B = null; return false; } })()); } // 手机把显卡的东西收走了：下一次要画的时候再开一次
/** 贴图在不在；不在就交上来 */
export const has = key => !!B?.tex.has(key);
export const give = (key, img, grey) => { if (B?.p && !B.tex.has(key)) B.load(key, img, grey); };
export const drop = key => B?.drop(key);
/** 画布先开到要用的大小：花正飞着的时候再开，要等显卡一下 */
export const ample = (w, h) => { if (B?.p) B.size(w, h, w / 2, h / 2); };
/** 画一组花，按 stems 的先后，后面的压在前面的上面。每一枝：{ i 哪种花, c 颜色贴图, big, x, y, rot, r, len, m, flip, alpha, bend, tilt:[x,y], spin, dim, rest 站好时有多高 }，坐标就是 c 现在的坐标。
 *  悬着的、抬起来的还带着：z 现在有多高, air 浮在最上面的那份有多实, low 站在原位的那份有多实, over 是不是连前面那片纸也盖住, cap 花头多大, capm 往下的茎叶隐掉多少（1 就只有花头浮着）。
 *  shade：互相遮挡的暗部有多重；cast：在底下的纸上落影子；lim：画到多大为止；tuck：正被纸收进去多少，每一枝还带着 hr：花头多大范围不收，lf：哪几组叶子整组收 */
export function paint(c, stems, { shade = 1, cast = 0, lim = [c.canvas.width, c.canvas.height], shadow = [46, 38, 52], glow = null, tuck = null } = {}) {
  const b = B, gl = b.gl, M = c.getTransform(), k = Math.hypot(M.a, M.b), th = Math.atan2(M.b, M.a), L = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of stems) {
    if ((s.alpha ?? 1) <= .003) continue; const f = FLOWERS[s.i], g = f.g[s.big ? 1 : 0], X = M.a * s.x + M.c * s.y + M.e, Y = M.b * s.x + M.d * s.y + M.f, R = s.r * k, rot = s.rot + th, cap = g.h - g.y1, body = Math.round(Math.max(g.cy + g.r * .3, g.cy + s.len / s.r * g.r - cap)), end = body + cap, u = R / g.r, fx = (s.m ? -1 : 1) * (s.flip ?? 1), cs = Math.cos(rot), sn = Math.sin(rot), pad = R * .35 + Math.abs(s.bend?.d || 0) * k; let on = false, a0 = 1e9, b0 = 1e9, a1 = -1e9, b1 = -1e9;
    for (const px of [-g.cx, g.w - g.cx]) for (const py of [-g.cy, end - g.cy]) { const p = px * u * fx, q = py * u, sx = X + p * cs - q * sn, sy = Y + p * sn + q * cs; a0 = Math.min(a0, sx - pad); a1 = Math.max(a1, sx + pad); b0 = Math.min(b0, sy - pad); b1 = Math.max(b1, sy + pad); }
    if (a1 < 0 || b1 < 0 || a0 > lim[0] || b0 > lim[1]) continue; x0 = Math.min(x0, a0); y0 = Math.min(y0, b0); x1 = Math.max(x1, a1); y1 = Math.max(y1, b1); L.push({ s, g, X, Y, R, rot, body, end, fx, air: s.air ?? 0, low: s.low ?? 1, lo: 0, hi: 0 });
  }
  if (!L.length) return null; let ids = 0; for (const l of L) if (l.low > .003) l.lo = ++ids; for (const l of L) if (l.air > .003) l.hi = ++ids; x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(lim[0], Math.ceil(x1)); y1 = Math.min(lim[1], Math.ceil(y1)); const w = x1 - x0, h = y1 - y0; if (w < 1 || h < 1) return null;
  const q = clamp(3 * k, 1, 4.5), mod = v => ((v % q) + q) % q, lat = [-mod(x0 - M.e), -mod(M.f - y1)], aw = Math.ceil(w / q) + 1, ah = Math.ceil(h / q) + 1; b.size(w, h, aw, ah); /* 暗部的低清格子钉在扎口上。跟着整束花的轮廓走的话，外面那枝一摆，所有的影子就一起抖一下 */ const oy = b.h - h, tex = (n, t) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); }, many = shade > 0 && (L.length > 1 || cast > 0);
  // 正在落下、抬起的花：从“都还悬着”到“都站好了”一共几种站位，各占几成。平常只有一种
  const F = L.filter(l => l.hi && l.lo && l.air < 1).sort((p, q) => p.air - q.air); if (F.length > 2) { const lo = F[0].air, hi = F.at(-1).air; for (const l of F) l.at = l.air - lo < hi - l.air ? lo : hi; } const steps = [...new Set(F.map(l => l.at ?? l.air))], mix = steps.map((a, i) => a - (steps[i - 1] ?? 0)); mix.push(1 - (steps.at(-1) ?? 0));
  const each = (P, list) => { const u = P.u; gl.useProgram(P.p); gl.bindVertexArray(b.grid); gl.uniform2f(u.uView, w, h); gl.uniform3f(u.uOrg, M.e - x0, M.f - y0, 1 / k); gl.uniform4f(u.uHid, ...(tuck ? tuck.hid : [0, 0, 0]), tuck ? 1 : 0); if (tuck) { gl.uniform4fv(u.uTa, tuck.rim); gl.uniform4fv(u.uTb, tuck.foot); } for (const [l, top] of list) { const { s, g } = l, f = FLOWERS[s.i], zg = f.g[0], kz = g.r / zg.r, id = top ? l.hi : l.lo; tex(0, b.tex.get(s.c)); tex(1, b.tex.get(s.i + 'z')); const [tx, ty] = s.tilt ?? [0, 0], cs = Math.cos(l.rot - th), sn = Math.sin(l.rot - th);
    gl.uniform4f(u.uImg, g.w, g.h, g.y0, g.y1); gl.uniform4f(u.uLen, l.body, l.end, g.y1 - g.y0, g.h); gl.uniform4f(u.uZb, (top ? s.z : s.rest) ?? s.z ?? 0, s.r, .30, id); gl.uniform1f(u.uAl, (s.alpha ?? 1) * (top ? l.air : l.low)); gl.uniform2f(u.uCap, s.cap ?? 9, top ? s.capm ?? 0 : 0); if (u.uWe) gl.uniform1f(u.uWe, (s.weigh ?? 1) / (top ? l.air : l.low)); if (tuck) { const lf = s.lf ?? []; gl.uniform4f(u.uHr, s.hr ?? 0, LEAF[f.id]?.r ?? 1, tuck.wide, (HEAD[f.id] ?? 0) * (f.id === 'rosepink' ? -1 : 1)); gl.uniform1i(u.uLn, lf.length); if (lf.length) { gl.uniform4fv(u.uLb, lf.flatMap(v => v.slice(0, 4))); gl.uniform2fv(u.uLs, lf.flatMap(v => v.slice(4))); } } gl.uniform4f(u.uHd, g.cx, g.cy, g.r, kz); gl.uniform4f(u.uPose, l.X - x0, l.Y - y0, l.R, l.rot); gl.uniform4f(u.uTilt, tx * cs + ty * sn, -tx * sn + ty * cs, s.spin ?? 0, l.fx); const be = s.bend; be ? gl.uniform4f(u.uBend, be.d * k, (be.R || s.len) * k, be.R ? 1 : 2, 0) : gl.uniform4f(u.uBend, 0, 1, 0, 0);
    if (u.uSh) { gl.uniform4f(u.uSh, many ? shade : 0, s.lacy ? 1 : 0, s.dim ?? 0, 0); gl.uniform2f(u.uId, l.lo || l.hi, l.hi || l.lo); } if (u.uGl) { const on = glow && top && s.over && s.sink > 0; gl.uniform1f(u.uGw, on ? s.sink : 0); if (on) { const [ax, ay, bx, by] = glow, dx = bx - ax, dy = ay - by, q = dx * dx + dy * dy; gl.uniform4f(u.uGl, ax - x0, h - ay + y0, dx / q, dy / q); } } gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_SHORT, 0); } };
  gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.SCISSOR_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
  mix.forEach((_, n) => {
    const down = l => !l.hi || (l.lo && l.air < 1 && (l.at ?? l.air) <= (steps[n - 1] ?? -1)), body = L.filter(l => !l.s.lacy); gl.bindFramebuffer(gl.FRAMEBUFFER, b.g[n ? 1 : 0].f); gl.viewport(0, 0, w, h); gl.scissor(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); each(b.p.g, [...body.filter(l => l.lo && (down(l) || l.s.capm > 0)).map(l => [l, false]), ...body.filter(l => !down(l)).map(l => [l, true])]); gl.disable(gl.DEPTH_TEST); if (!many) return;
    let P = b.p.s, u = P.u; gl.bindVertexArray(b.quad); gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, b.a[3].f); gl.viewport(0, 0, aw, ah); gl.scissor(0, 0, aw, ah); tex(2, b.g[n ? 1 : 0].t); gl.uniform4f(u.uK, k, q, cast ? cast.z ?? -70 : -70, .82); gl.uniform2f(u.uLat, ...lat); gl.uniform2i(u.uMax, w - 1, h - 1); gl.uniform3fv(u.uO, b.O); gl.uniform3fv(u.uS, b.S); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); // 暗部：低清算，抹匀
    P = b.p.b; u = P.u; gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, b.a[n].f); tex(2, b.a[3].t); gl.uniform2i(u.uMax, aw - 1, ah - 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  });
  const back = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.viewport(0, oy, w, h); gl.scissor(0, oy, w, h); for (const n of [0, 1, 2]) tex(3 + n, b.a[n].t); }; back(); const com = u => { gl.uniform4f(u.uOff, 0, oy, q, 0); gl.uniform2f(u.uLat, ...lat); gl.uniform3f(u.uMix, mix[0], mix[1] ?? 0, mix[2] ?? 0); gl.uniform2i(u.uMax, w - 1, h - 1); gl.uniform2i(u.uMaxA, aw - 1, ah - 1); }, out = op => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); if (op) c.globalCompositeOperation = op; c.drawImage(b.cv, 0, 0, w, h, x0, y0, w, h); c.restore(); };
  if (cast && many) { const P = b.p.p; gl.useProgram(P.p); gl.clear(gl.COLOR_BUFFER_BIT); com(P.u); gl.uniform4f(P.u.uSh, cast.a ?? 1, ...shadow.map(v => v / 255)); gl.bindVertexArray(b.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); out('source-atop'); }
  const colour = over => { gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(b.p.c.p); com(b.p.c.u); if (!over) { tex(2, b.g[mix.length > 1 ? 1 : 0].t); each(b.p.c, L.filter(l => l.lo).map(l => [l, false])); } tex(2, b.g[0].t); each(b.p.c, L.filter(l => l.hi && !!l.s.over === over).map(l => [l, true])); gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null); }; colour(false); out();
  if (!L.some(l => l.hi && l.s.over) || B !== b) return null; return (c2, X, Y, S) => { if (B !== b) return; back(); colour(true); c2.drawImage(b.cv, 0, 0, w, h, X + x0 * S, Y + y0 * S, w * S, h * S); }; // 悬在上面的那几枝，等底下的都贴好了再画
}
