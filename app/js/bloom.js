// 花的画法：每一枝都有真的高低（img/z 里的起伏图）。先算每一处最上面是谁、有多高，再把压在上面的花的影子印到下面那朵上，最后上颜色。
// 花头能在空间里转一点，花茎能弯。花和花分前后：前面那朵整朵压在上面，不会一片片互相戳穿；高低只用来算影子落多远。没有 WebGL2 时，art.js 用老办法画。
import { FLOWERS } from './flowers.js';
import { HEAD, LEAF } from './leaves.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), NU = 40, NV = 76, LOW = 300, SPAN = 1400; // 高度存的范围：-300 到 1100
const LIB = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
float hgt(vec4 g){return (g.r*65280.+g.g*255.)/65535.*${SPAN}.-${LOW}.;}
vec3 dec(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);} vec3 enc(vec3 c){c=max(c,0.);return max(1.055*pow(c,vec3(.416666667))-.055,0.);}`;
/** 图上的一点落到画面哪里：歪头、转、弯茎。画花和画影子用的是同一份，影子才跟得住 */
const POSE = `
vec2 pose(vec2 L,float z){ float fx=uTilt.w,R=uPose.z,w1=1.-smoothstep(.75,2.1,L.y),w2=1.-smoothstep(.7,1.5,L.y); vec2 P=vec2(L.x*fx,L.y); float q=uTilt.z*w2,cq=cos(q),sq=sin(q); P=vec2(P.x*cq-P.y*sq,P.x*sq+P.y*cq); pl=dot(P,uTilt.xy)*w1; P=P*(1.-.5*dot(uTilt.xy,uTilt.xy)*w1)+z*uTilt.xy*w1; P*=R;
 if(uBend.z>.5){ float e0,d0,e,d; if(uBend.z<1.5){ float k=clamp(1.-P.y/uBend.y,0.,2.); e0=uBend.x; d0=-1.5*uBend.x/uBend.y; e=uBend.x*(3.*k*k-k*k*k)*.5; d=-uBend.x/uBend.y*(3.*k-1.5*k*k); if(P.y>=uBend.y){e=0.;d=0.;} } else { float k=max(0.,P.y/uBend.y); e0=0.; d0=0.; e=uBend.x*k*k; d=2.*uBend.x*k/uBend.y; }
  float a0=-atan(d0),a1=-atan(d); vec2 A=vec2(e0,0.)+vec2(P.x*cos(a0)-P.y*sin(a0),P.x*sin(a0)+P.y*cos(a0)),B=vec2(e+P.x*cos(a1),P.y+P.x*sin(a1)); P=mix(A,B,smoothstep(.55,1.15,P.y/R)); }
 float c=cos(uPose.w),n=sin(uPose.w); return uPose.xy+vec2(P.x*c-P.y*n,P.x*n+P.y*c); }`;
const V = LIB + `
in vec2 a; uniform sampler2D uZ; uniform vec2 uView; uniform vec4 uImg,uHd,uLen,uPose,uTilt,uBend,uZb; uniform vec3 uOrg; out vec2 vT,vB; out float vH; float pl;` + POSE + `
float zat(vec2 p){return textureLod(uZ,p/uImg.xz,0.).r*1.5-.35;}
void main(){ float w=uImg.x,y0=uImg.z,r=uHd.z,cut=min(y0,uLen.x),yh=min(cut,uHd.y+1.35*r),v=a.y,y=v<.62?v/.62*yh:v<.88?yh+(v-.62)/.26*(cut-yh):cut+(v-.88)/.12*(uLen.y-cut);
 vec2 t=vec2(a.x*w,y),L=(t-uHd.xy)/r,s=vec2(w/${NU}.,yh/${(NV * .62).toFixed(1)}); float z=zat(t); z=max(z,max(max(zat(t+vec2(s.x,0.)),zat(t-vec2(s.x,0.))),max(zat(t+vec2(0.,s.y)),zat(t-vec2(0.,s.y))))); // 往外扩一格：花瓣的边整片跟着花瓣走，不会被拉成锯齿
 vec2 S=pose(L,z-uZb.z); vT=t; vB=(S-uOrg.xy)*uOrg.z; vH=uZb.x-pl*uZb.y; gl_Position=vec4(S.x/uView.x*2.-1.,1.-S.y/uView.y*2.,0.,1.); }`;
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
out vec4 o; void main(){ float k=(1.-gone())*capped(); if(tex(1.).a*k<.5) discard; float h=clamp((high()+${LOW}.)/${SPAN}.,0.,1.),q=floor(h*65535.+.5); gl_FragDepth=1.-(uZb.w+h*.9)/256.; o=vec4(floor(q/256.)/255.,mod(q,256.)/255.,uZb.w/255.,1.); }`;
const VQ = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a*2.-1.,0.,1.); }`;
/* 影子。以前是每一处往四周探几十个点，看有没有更高的花：花一挤、一摆，花瓣边扫过这些点，影子就一档一档地跳，看着在闪。
   现在每种花先备好一张抹匀了的剪影（r 紧、g 散），影子就是这张剪影贴着花一起走，动多少是多少，不会跳。
   每一枝都有自己的一小块（低清，拼在一张大图里），压在它上面的花把剪影印进去：r 是贴近处的暗，g 是朝右下落的影子 */
const PAD = 1.05, FINE = 28, MOST = 24, AW = 1024;
/** 备剪影：只在这种花第一次用到时做一回 */
const FK = LIB + `
uniform sampler2D uC; uniform vec4 uImg; uniform vec2 uSz; out vec4 o;
float blur(vec2 p,float sig){ float rad=sig*2.4,lod=log2(max(1.,rad*.2)),s=0.,n=0.; for(int i=0;i<96;i++){ float u=(float(i)+.5)/96.,d=sqrt(u)*rad,a=float(i)*2.39996,w=exp(-.5*d*d/(sig*sig)); vec2 q=p+vec2(cos(a),sin(a))*d; q.y=min(q.y,uImg.w); n+=w; if(q.x>0.&&q.x<uImg.x&&q.y>0.) s+=w*textureLod(uC,q/uImg.xy,lod).a; } return s/n; }
void main(){ float r=uSz.x,pad=r*${PAD}; vec2 p=vec2(-pad)+gl_FragCoord.xy/uSz.y; o=vec4(blur(p,r*.075),blur(p,r*.23),0.,1.); }`;
/** 把一枝的剪影印到被它压着的每一枝的小块里：一枝画一次，gl_InstanceID 是第几块 */
const VS = LIB + `
in vec2 a; uniform vec4 uImg,uHd,uLen,uPose,uTilt,uBend; uniform vec3 uOrg,uAt; uniform vec4 uI[${MOST * 3}]; out vec2 vT,vU,vB,vC; flat out vec3 vK; float pl;` + POSE + `
void main(){ vec4 A=uI[gl_InstanceID*3],B=uI[gl_InstanceID*3+1],C=uI[gl_InstanceID*3+2]; float r=uHd.z,pad=r*${PAD}; vec2 t=vec2(mix(-pad,uImg.x+pad,a.x),mix(-pad,uLen.y,a.y)),S=pose((t-uHd.xy)/r,0.),q=(S-A.zw)/uAt.z; float c=cos(uPose.w),n=sin(uPose.w);
 vT=t; vU=t-vec2(dot(C.xy,vec2(c,n))*uTilt.w,dot(C.xy,vec2(-n,c)))*r/uPose.z; vB=(S-uOrg.xy)*uOrg.z; vC=q/B.xy; vK=vec3(B.zw,C.z); gl_Position=vec4((A.xy+q)/uAt.xy*2.-1.,0.,1.); }`;
const FS = LIB + `
in vec2 vT,vU,vB,vC; flat in vec3 vK; uniform sampler2D uB; uniform vec4 uImg,uHd,uLen,uTa,uTb,uHid,uHr,uLb[4]; uniform vec2 uLs[4]; uniform int uLn; uniform vec2 uCap; out vec4 o;
vec2 sil(vec2 t){ float r=uHd.z,pad=r*${PAD}; return texture(uB,(vec2(t.x,min(t.y,uImg.z-r*.04))+pad)/vec2(uImg.x+2.*pad,uImg.z+pad)).rg; }
/* 收进纸里的不落影子。和花身上那条线一样，只是边上抹开一点 */
float gone(){ if(uHid.w<.5) return 0.; float d=length(vT-uHd.xy)/uHd.z,x=abs(vB.x),y=vB.y,l=x<50.?mix(uTb.y,-8.,clamp((x-uTb.x)/max(50.-uTb.x,1.),0.,1.)):x<uTa.x?mix(-8.,uTa.y,(x-50.)/(uTa.x-50.)):mix(uTa.y,uTa.w,clamp((x-uTa.x)/(uTa.z-uTa.x),0.,1.)),g=mix(uHid.y,uHid.x,smoothstep(12.,-12.,vB.x))*smoothstep(-24.,12.,y-l)*smoothstep(uHr.x-.1,uHr.x+.1,d),e=uHd.z*.08;
 for(int i=0;i<4;i++){ if(i>=uLn) break; vec4 b=uLb[i]; g=max(g,uLs[i].y*smoothstep(-e,e,vT.y-b.x)*smoothstep(-e,e,b.y-vT.y)*smoothstep(-e,e,(vT.x-mix(b.z,b.w,clamp((vT.y-b.x)/(b.y-b.x),0.,1.)))*uLs[i].x)*smoothstep(uHr.y-.1,uHr.y+.1,d)); } return g; }
void main(){ if(vC.x<0.||vC.y<0.||vC.x>1.||vC.y>1.) discard; float k=(1.-gone())*(1.-smoothstep(uLen.y-uHd.z*.5,uLen.y,vT.y)); if(uCap.y>0.) k*=1.-uCap.y*smoothstep(uCap.x*.9,uCap.x*1.45,length(vT-uHd.xy)/uHd.z)*smoothstep(0.,.5,(vT.y-uHd.y)/uHd.z);
 vec2 s=sil(vU); o=vec4((1.-exp(-2.6*sil(vT).g))*vK.x*k,mix(s.r,s.g,vK.z)*vK.y*k,0.,1.); }`;
/** 第三遍：颜色。暗的地方颜色更浓，不是发灰：光在花瓣之间弹来弹去就是这样 */
const FC = LIB + COL + `
uniform sampler2D uG,uA; uniform vec4 uOff,uTs; uniform ivec2 uMax; uniform vec4 uSh,uGl; uniform float uGw; out vec4 o; void main(){ float keep=(1.-gone())*capped(); vec4 t=tex(.8); if(t.a*keep<.004) discard; vec2 p=gl_FragCoord.xy-uOff.xy; float h=high(),id=uZb.w,own=99.; for(int i=0;i<4;i++){ vec4 g=texelFetch(uG,clamp(ivec2(p+vec2(i&1,i>>1)*1.-.5),ivec2(0),uMax),0); own=min(own,floor(g.b*255.+.5)==id?hgt(g)-h:0.); } /* 自己的花瓣盖住自己的：四周都比它高才算，不然花瓣边上会裂一条缝 */
 float al=uAl*keep*(1.-smoothstep(7.,12.,own)); if(al*t.a<.004) discard; vec3 c=dec(t.rgb/t.a); vec2 s=uSh.x>0.?texture(uA,vB*uTs.xy+uTs.zw).rg*uSh.x:vec2(0.); float d=1.02*(1.-exp(-(s.x*1.45+s.y*1.15)))+uSh.z; c*=exp(-d*(1.55-.98*c)); c=enc(c);
 if(uGw>0.){ float g=clamp(dot(p-uGl.xy,uGl.zw),0.,1.),u=max(0.,(g-.4)/.6); c=mix(c,mix(vec3(1.,.98,.925),vec3(.180,.149,.204),u),uGw*(g<.4?.10-.25*g:.20*u)); } /* 整束花身上那层光，快落下的这枝先慢慢吃上 */ o=vec4(c*t.a,t.a)*al; }`;
/** 落在后面那张纸上的影子 */
const FP = LIB + `
uniform sampler2D uA; uniform vec4 uOff,uTs,uSh; out vec4 o; void main(){ vec2 s=texture(uA,(gl_FragCoord.xy-uOff.xy)*uTs.xy+uTs.zw).rg; float a=.62*(1.-exp(-(s.x*.9+s.y*1.05)))*uSh.x; o=vec4(uSh.yzw*a,a); }`;

class Bloom {
  constructor() {
    const cv = this.cv = document.createElement('canvas'); cv.width = cv.height = 8; const gl = this.gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: false }); if (!gl) throw Error('no webgl2');
    this.par = gl.getExtension('KHR_parallel_shader_compile'); this.raw = { g: this.prog(V, FG), k: this.prog(VQ, FK), s: this.prog(VS, FS), c: this.prog(V, FC), p: this.prog(VQ, FP) }; this.tex = new Map(); this.w = this.h = this.ah = 0;
    const net = (nu, nv) => { const P = new Float32Array((nu + 1) * (nv + 1) * 2), I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const n = j * (nu + 1) + i; P[n * 2] = i / nu; P[n * 2 + 1] = j / nv; if (i < nu && j < nv) I.push(n, n + 1, n + nu + 1, n + 1, n + nu + 2, n + nu + 1); } return [P, I]; }, [P, I] = net(NU, NV), [Q, J] = net(6, 26); this.count = I.length; this.few = J.length;
    const vao = (data, idx) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); } gl.bindVertexArray(null); return v; };
    this.grid = vao(P, I); this.coarse = vao(Q, J); this.quad = vao(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])); this.I = new Float32Array(MOST * 12);
  }
  prog(v, f) { const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); } gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return p; }
  async compiled() { const { gl, par, raw } = this, L = Object.values(raw); for (let i = 0; par && i < 400 && !L.every(p => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)); i++) await new Promise(r => setTimeout(r, 16)); this.p ??= Object.fromEntries(Object.entries(raw).map(([k, p]) => [k, this.use(p)])); }
  use(p) { const gl = this.gl; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('花的着色器没编过：' + (gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map(o => gl.getShaderInfoLog(o)).join(''))); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); } gl.useProgram(p); for (const [k, v] of [['uC', 0], ['uZ', 1], ['uG', 2], ['uA', 3], ['uB', 4]]) if (u[k]) gl.uniform1i(u[k], v); return { p, u }; }
  /** 图 → 贴图 */
  load(key, img, grey) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !grey); grey ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); if (!grey) gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, grey ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); this.tex.set(key, t); return t; }
  /** 这种花抹匀了的剪影 */
  soft(i, from) {
    const key = i + 'b'; if (this.tex.has(key)) return this.tex.get(key); const gl = this.gl, g = FLOWERS[i].g[0], pad = g.r * PAD, u = Math.min(FINE / g.r, 320 / (g.y0 + pad)), W = Math.round((g.w + pad * 2) * u), H = Math.round((g.y0 + pad) * u), t = gl.createTexture(), f = gl.createFramebuffer(), P = this.p.k;
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, W, H); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.viewport(0, 0, W, H); gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from); gl.uniform4f(P.u.uImg, g.w, g.h, g.y0, g.y1); gl.uniform2f(P.u.uSz, g.r, u); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.enable(gl.SCISSOR_TEST); this.tex.set(key, t); return t;
  }
  drop(key) { const t = this.tex.get(key); if (t) { this.gl.deleteTexture(t); this.tex.delete(key); } }
  size(w, h) { // 画布和中间那几张图，只往大了长。g 两张：花还悬着的样子、都站好的样子
    const gl = this.gl, cv = this.cv, up = (v, n) => Math.ceil(v / n) * n, free = f => { if (f) { gl.deleteFramebuffer(f.f); gl.deleteTexture(f.t); } };
    const mk = (W, H, d) => { const f = gl.createFramebuffer(), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (d) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); return { f, t }; };
    if (w > this.w || h > this.h) { this.w = Math.max(this.w, up(w, 512)); this.h = Math.max(this.h, up(h, 512)); cv.width = this.w; cv.height = this.h; this.g?.forEach(free); if (this.depth) gl.deleteRenderbuffer(this.depth); const d = this.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.w, this.h); this.g = [0, 1].map(() => mk(this.w, this.h, d)); }
  }
  /** 放影子的那张大图：宽是定的，高不够才加 */
  tray(h) {
    const gl = this.gl; if (h <= this.ah) return; this.ah = Math.ceil(h / 256) * 256; if (this.a) { gl.deleteFramebuffer(this.a.f); gl.deleteTexture(this.a.t); } const f = gl.createFramebuffer(), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, AW, this.ah);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); this.a = { f, t };
  }
}
/** 影子落多远（贴着时，离得最高时再加），贴近处多暗，落下的影子多深、多散 */
const DROP = [10, 30, .45, .45, .75, .25, .25, .5];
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
export const ample = (w, h) => { if (B?.p) { B.size(w, h); B.tray(768); } };
/** 画一组花，按 stems 的先后，后面的压在前面的上面。每一枝：{ i 哪种花, c 颜色贴图, big, x, y, rot, r, len, m, flip, alpha, bend, tilt:[x,y], spin, dim, rest 站好时有多高 }，坐标就是 c 现在的坐标。
 *  悬着的、抬起来的还带着：z 现在有多高, air 浮在最上面的那份有多实, low 站在原位的那份有多实, over 是不是连前面那片纸也盖住, cap 花头多大, capm 往下的茎叶隐掉多少（1 就只有花头浮着）。
 *  shade：互相遮挡的暗部有多重；cast：在底下的纸上落影子；lim：画到多大为止；tuck：正被纸收进去多少，每一枝还带着 hr：花头多大范围不收，lf：哪几组叶子整组收 */
export function paint(c, stems, { shade = 1, cast = 0, lim = [c.canvas.width, c.canvas.height], shadow = [46, 38, 52], glow = null, tuck = null } = {}) {
  const b = B, gl = b.gl, M = c.getTransform(), k = Math.hypot(M.a, M.b), th = Math.atan2(M.b, M.a), L = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of stems) {
    if ((s.alpha ?? 1) <= .003) continue; const f = FLOWERS[s.i], g = f.g[s.big ? 1 : 0], X = M.a * s.x + M.c * s.y + M.e, Y = M.b * s.x + M.d * s.y + M.f, R = s.r * k, rot = s.rot + th, cap = g.h - g.y1, body = Math.round(Math.max(g.cy + g.r * .3, g.cy + s.len / s.r * g.r - cap)), end = body + cap, u = R / g.r, fx = (s.m ? -1 : 1) * (s.flip ?? 1), cs = Math.cos(rot), sn = Math.sin(rot), pad = R * .35 + Math.abs(s.bend?.d || 0) * k; let on = false, a0 = 1e9, b0 = 1e9, a1 = -1e9, b1 = -1e9;
    for (const px of [-g.cx, g.w - g.cx]) for (const py of [-g.cy, end - g.cy]) { const p = px * u * fx, q = py * u, sx = X + p * cs - q * sn, sy = Y + p * sn + q * cs; a0 = Math.min(a0, sx - pad); a1 = Math.max(a1, sx + pad); b0 = Math.min(b0, sy - pad); b1 = Math.max(b1, sy + pad); }
    if (a1 < 0 || b1 < 0 || a0 > lim[0] || b0 > lim[1]) continue; x0 = Math.min(x0, a0); y0 = Math.min(y0, b0); x1 = Math.max(x1, a1); y1 = Math.max(y1, b1); L.push({ s, g, X, Y, R, rot, body, end, fx, box: [a0, b0, a1, b1], air: s.air ?? 0, low: s.low ?? 1, lo: 0, hi: 0 });
  }
  if (!L.length) return null; let ids = 0; for (const l of L) if (l.low > .003) l.lo = ++ids; for (const l of L) if (l.air > .003) l.hi = ++ids; x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(lim[0], Math.ceil(x1)); y1 = Math.min(lim[1], Math.ceil(y1)); const w = x1 - x0, h = y1 - y0; if (w < 1 || h < 1) return null;
  b.size(w, h); const oy = b.h - h, tex = (n, t) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); }, two = L.some(l => l.hi && l.lo && l.air < 1);
  const each = (P, list, many = 0) => { const u = P.u; gl.useProgram(P.p); gl.bindVertexArray(b.grid); gl.uniform2f(u.uView, w, h); gl.uniform3f(u.uOrg, M.e - x0, M.f - y0, 1 / k); gl.uniform4f(u.uHid, ...(tuck ? tuck.hid : [0, 0, 0]), tuck ? 1 : 0); if (tuck) { gl.uniform4fv(u.uTa, tuck.rim); gl.uniform4fv(u.uTb, tuck.foot); } for (const [l, top] of list) { const { s, g } = l, f = FLOWERS[s.i], zg = f.g[0], kz = g.r / zg.r, id = top ? l.hi : l.lo; tex(0, b.tex.get(s.c)); tex(1, b.tex.get(s.i + 'z')); const [tx, ty] = s.tilt ?? [0, 0], cs = Math.cos(l.rot - th), sn = Math.sin(l.rot - th);
    gl.uniform4f(u.uImg, g.w, g.h, g.y0, g.y1); gl.uniform4f(u.uLen, l.body, l.end, g.y1 - g.y0, g.h); gl.uniform4f(u.uZb, (top ? s.z : s.rest) ?? s.z ?? 0, s.r, .30, id); gl.uniform1f(u.uAl, (s.alpha ?? 1) * (top ? l.air : l.low)); gl.uniform2f(u.uCap, s.cap ?? 9, top ? s.capm ?? 0 : 0); if (tuck) { const lf = s.lf ?? []; gl.uniform4f(u.uHr, s.hr ?? 0, LEAF[f.id]?.r ?? 1, tuck.wide, (HEAD[f.id] ?? 0) * (f.id === 'rosepink' ? -1 : 1)); gl.uniform1i(u.uLn, lf.length); if (lf.length) { gl.uniform4fv(u.uLb, lf.flatMap(v => v.slice(0, 4))); gl.uniform2fv(u.uLs, lf.flatMap(v => v.slice(4))); } } gl.uniform4f(u.uHd, g.cx, g.cy, g.r, kz); gl.uniform4f(u.uPose, l.X - x0, l.Y - y0, l.R, l.rot); gl.uniform4f(u.uTilt, tx * cs + ty * sn, -tx * sn + ty * cs, s.spin ?? 0, l.fx); const be = s.bend; be ? gl.uniform4f(u.uBend, be.d * k, (be.R || s.len) * k, be.R ? 1 : 2, 0) : gl.uniform4f(u.uBend, 0, 1, 0, 0);
    if (u.uSh) { const T = l.tile?.[+top]; gl.uniform4f(u.uSh, T ? shade : 0, 0, s.dim ?? 0, 0); if (T) gl.uniform4f(u.uTs, k / q / AW, k / q / b.ah, (T.x + (M.e - T.ox) / q) / AW, (T.y + (M.f - T.oy) / q) / b.ah); } if (u.uGl) { const on = glow && top && s.over && s.sink > 0; gl.uniform1f(u.uGw, on ? s.sink : 0); if (on) { const [ax, ay, bx, by] = glow, dx = bx - ax, dy = ay - by, q = dx * dx + dy * dy; gl.uniform4f(u.uGl, ax - x0, h - ay + y0, dx / q, dy / q); } } many ? many(l, top) : gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_SHORT, 0); } };
  gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.SCISSOR_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
  for (let n = 0; n < (two ? 2 : 1); n++) { const down = l => !l.hi || (n && l.lo && l.air < 1), body = L.filter(l => !l.s.lacy); gl.bindFramebuffer(gl.FRAMEBUFFER, b.g[n].f); gl.viewport(0, 0, w, h); gl.scissor(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); each(b.p.g, [...body.filter(l => l.lo && (down(l) || l.s.capm > 0)).map(l => [l, false]), ...body.filter(l => !down(l)).map(l => [l, true])]); gl.disable(gl.DEPTH_TEST); }
  // 影子：先给被压着的每一枝留一小块，再让上面的每一枝把自己的剪影印进去。小块的格子钉在扎口上，花摆它不动
  const q = clamp(3 * k, 1, 4.5), E = L.flatMap(l => [l.lo && [l, false, l.lo, l.s.rest ?? l.s.z ?? 0, l.low * (1 - l.air * (1 - (l.s.capm ?? 0)))], l.hi && [l, true, l.hi, l.s.z ?? 0, l.air]].filter(Boolean)), U = shade > 0 ? E.filter(e => !e[0].s.lacy) : [], far = e => e[0].R * PAD * 1.1, hits = (B, e) => { const [a0, b0, a1, b1] = e[0].box, f = far(e); return a0 - f < B[2] && a1 + f > B[0] && b0 - f < B[3] && b1 + f > B[1]; }, tiles = [], clip = B => [Math.max(x0, B[0]), Math.max(y0, B[1]), Math.min(x1, B[2]), Math.min(y1, B[3])];
  const keep = (id, l, z, B, on) => { if (!on.length || B[2] <= B[0] || B[3] <= B[1]) return null; const i = Math.floor((B[0] - M.e) / q) - 1, j = Math.floor((B[1] - M.f) / q) - 1, T = { id, l, z, on, ox: M.e + i * q, oy: M.f + j * q, w: Math.ceil((B[2] - M.e) / q) + 2 - i, h: Math.ceil((B[3] - M.f) / q) + 2 - j }; tiles.push(T); return T; };
  for (const [l, top, id, z] of E) { const B = clip(l.box); (l.tile ??= [])[+top] = keep(id, l, z, B, U.filter(e => e[2] > id && e[0] !== l && hits(B, e))); } const sheet = cast ? keep(0, null, cast.z ?? -70, [x0, y0, x1, y1], U) : null;
  if (tiles.length) {
    let x = 0, y = 0, row = 0; for (const T of [...tiles].sort((p, q) => q.h - p.h)) { if (x + T.w > AW) { x = 0; y += row + 1; row = 0; } T.x = x; T.y = y; x += T.w + 1; row = Math.max(row, T.h); } for (const e of U) b.soft(e[0].s.i, b.tex.get(e[0].s.c)); b.tray(y + row);
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.a.f); gl.viewport(0, 0, AW, b.ah); gl.scissor(0, 0, AW, Math.min(b.ah, y + row + 1)); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); /* 叠着的影子不会越叠越黑 */ gl.useProgram(b.p.s.p); gl.uniform3f(b.p.s.u.uAt, AW, b.ah, q);
    each(b.p.s, U.map(e => [e[0], e[1]]), (l, top) => { const e = U.find(e => e[0] === l && e[1] === top), on = tiles.filter(T => T.on.includes(e)), v = e[4] * (l.s.weigh ?? 1) * (l.s.alpha ?? 1); if (!on.length || v <= .002) return; tex(4, b.tex.get(l.s.i + 'b')); gl.bindVertexArray(b.coarse);
      for (let n = 0; n < on.length; n += MOST) { const part = on.slice(n, n + MOST); part.forEach((T, i) => { const d = clamp((e[3] - T.z) / 120), s = d * d * (3 - 2 * d), o = (DROP[0] + DROP[1] * s) * k; b.I.set([T.x, T.y, T.ox - x0, T.oy - y0, T.w, T.h, v * (DROP[2] + DROP[3] * s), v * (DROP[4] + DROP[5] * s), o * .756, o * .654, DROP[6] + DROP[7] * s, 0], i * 12); }); gl.uniform4fv(b.p.s.u.uI, b.I); gl.drawElementsInstanced(gl.TRIANGLES, b.few, gl.UNSIGNED_SHORT, 0, part.length); } });
  }
  const back = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.viewport(0, oy, w, h); gl.scissor(0, oy, w, h); if (b.a) tex(3, b.a.t); }; back(); const com = u => { gl.uniform4f(u.uOff, 0, oy, 0, 0); if (u.uMax) gl.uniform2i(u.uMax, w - 1, h - 1); }, out = op => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); if (op) c.globalCompositeOperation = op; c.drawImage(b.cv, 0, 0, w, h, x0, y0, w, h); c.restore(); };
  if (sheet) { const P = b.p.p, T = sheet; gl.useProgram(P.p); gl.clear(gl.COLOR_BUFFER_BIT); com(P.u); gl.uniform4f(P.u.uTs, 1 / q / AW, -1 / q / b.ah, (T.x + (x0 - T.ox) / q) / AW, (T.y + (y0 + h - T.oy) / q) / b.ah); gl.uniform4f(P.u.uSh, cast.a ?? 1, ...shadow.map(v => v / 255)); gl.bindVertexArray(b.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); out('source-atop'); }
  const colour = over => { gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(b.p.c.p); com(b.p.c.u); if (!over) { tex(2, b.g[two ? 1 : 0].t); each(b.p.c, L.filter(l => l.lo).map(l => [l, false])); } tex(2, b.g[0].t); each(b.p.c, L.filter(l => l.hi && !!l.s.over === over).map(l => [l, true])); gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null); }; colour(false); out();
  if (!L.some(l => l.hi && l.s.over) || B !== b) return null; return (c2, X, Y, S) => { if (B !== b) return; back(); colour(true); c2.drawImage(b.cv, 0, 0, w, h, X + x0 * S, Y + y0 * S, w * S, h * S); }; // 悬在上面的那几枝，等底下的都贴好了再画
}
