// The look: three flat bands of light, coloured shadows, rim light and ink outlines.
import * as THREE from 'three';
import { THEMES } from './palette.js';

export const COLS = 80, ROWS = 21, STUB = .12; // STUB: height of walls that must not hide anything
const C = c => { const v = new THREE.Vector3(); v.set((c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255); return v; };
export const vec = C;

// shared by every material
export const G = {
  uTime: { value: 0 }, uLight: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
  uKey: { value: C(0xffffff) }, uShade: { value: C(0x303060) }, uRim: { value: C(0xffc070) },
  uVoid0: { value: C(0) }, uVoid1: { value: C(0) }, uFloor: { value: C(0) }, uFloorB: { value: C(0) }, uLine: { value: C(0) }, uOrn: { value: C(0) },
  uWall: { value: C(0) }, uCap: { value: C(0) }, uTrim: { value: C(0) }, uPath: { value: C(0) }, uPattern: { value: 0 }, uFire: { value: C(0) },
  uKeyDir: { value: new THREE.Vector3(-0.28, 0.80, 0.53).normalize() }, uView: { value: new THREE.Vector3(1, 1, 1).normalize() }, uSide: { value: new THREE.Vector2(.35, 0) }, uInk: { value: 0.016 }, uCam: { value: new THREE.Vector2() },
};
export function applyTheme(name) {
  const t = THEMES[name], S = (u, c) => G[u].value.copy(C(c));
  S('uKey', t.key); S('uShade', t.shade); S('uRim', t.fire); S('uVoid0', t.void0); S('uVoid1', t.void1); S('uFloor', t.floor); S('uFloorB', t.floorB); S('uLine', t.line); S('uOrn', t.orn);
  S('uWall', t.wall); S('uCap', t.cap); S('uTrim', t.trim); S('uPath', t.path); S('uFire', t.fire); G.uPattern.value = { greek: 0, rough: 1, diamond: 2, cracked: 3 }[t.pattern]; return t;
}

const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(234.34,435.345)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15; }`;
const FRAG = `
precision highp float;
uniform float uTime,uPattern; uniform sampler2D uLight; uniform vec2 uRes,uSide;
uniform vec3 uKey,uShade,uRim,uVoid0,uVoid1,uFloor,uFloorB,uLine,uOrn,uWall,uCap,uTrim,uPath,uFire,uKeyDir,uView;
varying vec3 vN,vCol,vW; varying float vGlow; varying vec2 vLp;
${NOISE}
vec3 voidCol(){ return mix(uVoid1,uVoid0,smoothstep(0.,1.,gl_FragCoord.y/uRes.y)); }
vec4 lightAt(vec2 xz){ vec4 l=texture2D(uLight,(xz+.5)/vec2(${COLS}.,${ROWS}.)); return vec4(l.rgb*2.,l.a); }
vec3 shade(vec3 alb,vec3 n,vec4 L,float glow,float rimK){
  float d=dot(n,uKeyDir), b=.48*smoothstep(-.06,.02,d)+.52*smoothstep(.50,.58,d);
  vec3 dk=alb*(uShade*1.25+.16), lt=alb*uKey*1.08; vec3 c=mix(dk,lt,b);
  float r=pow(1.-max(dot(n,uView),0.),2.6)*smoothstep(-.2,.6,n.y+dot(n.xz,uSide)); c+=uRim*r*rimK*(.35+alb);
  c*=L.rgb; c+=alb*glow*1.15;
  float s=smoothstep(.55,.95,L.a), g=dot(c,vec3(.3,.55,.15)); c=mix(mix(vec3(g),uVoid1*1.4+g*.5,.55)*.8,c,mix(.15,1.,s));
  return c;
}
vec3 finish(vec3 c,float a){ c=c/(1.+max(max(c.r,max(c.g,c.b))-1.,0.)*.8); return mix(voidCol(),c,smoothstep(.04,.42,a)); }
`;
const VERT = `
precision highp float;
attribute vec3 aCol,aAnim,aPiv,aOut; attribute float aGlow,aUp; attribute vec4 aBend; // the last two only on jointed figures, else 0
#ifdef INST
attribute vec4 iPos; attribute vec4 iDat;
#endif
uniform float uTime,uMove,uAtk,uPh,uInk; uniform vec4 uSwing; // right shoulder when winding up and striking, elbow, turn of the body
varying vec3 vN,vCol,vW; varying float vGlow; varying vec2 vLp;
#ifdef INST
varying vec4 vDat; varying vec3 vObj;
#endif
mat2 R(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
void bend(inout vec3 p,inout vec3 n,float a){ mat2 m=R(a*aBend.w); vec3 j=p-aBend.xyz; j.yz=m*j.yz; n.yz=m*n.yz; p=j+aBend.xyz; }
void anim(inout vec3 p,inout vec3 n){
  if(aBend.w>0.){ float s=uTime*11.+aAnim.y; if(aAnim.x<1.5) bend(p,n,max(0.,-cos(s))*1.25*uMove*aAnim.z); else bend(p,n,-.3*uMove*aAnim.z+(aPiv.x<0.?uSwing.z*max(uAtk,uAtk*.2):0.)); }
  float k=aAnim.x,ph=aAnim.y,am=aAnim.z,t=uTime; vec3 q=p-aPiv;
  if(k<.5){}
  else if(k<1.5){ mat2 m=R(sin(t*11.+ph)*.62*uMove*am); q.yz=m*q.yz; n.yz=m*n.yz; p=q+aPiv; }
  else if(k<2.5||(k>7.5&&k<8.5)){ float a=sin(t*11.+ph)*.5*uMove*am+sin(t*1.8+ph+uPh)*.05; a+=aPiv.x<0.?(uAtk<0.?-uAtk*uSwing.x:uAtk*uSwing.y):-.5*max(uAtk,0.); mat2 m=R(a); q.yz=m*q.yz; n.yz=m*n.yz; p=q+aPiv; }
  else if(k<3.5){ float a=sin(t*(6.+am*4.)+uPh)*.38*am*sign(aPiv.x+1e-4); mat2 m=R(a); q.xy=m*q.xy; n.xy=m*n.xy; p=q+aPiv; }
  else if(k<4.5){ float d=length(q),a=sin(t*2.6+ph+uPh-d*3.)*.24*am*min(1.,d*2.2)*(1.+uMove); mat2 m=R(a); q.xz=m*q.xz; q.xy=R(a*.4)*q.xy; p=q+aPiv; }
  else if(k<5.5){ mat2 m=R(sin(t*1.1+ph+uPh)*.13+uAtk*.1), m2=R(sin(t*1.9+ph)*.05-uAtk*.3); q.xz=m*q.xz; n.xz=m*n.xz; q.yz=m2*q.yz; n.yz=m2*n.yz; p=q+aPiv; }
  else if(k<6.5){ float s=sin(t*3.1+uPh)*.06+uAtk*.25; p.y*=1.+s; p.xz*=1.-s*.5; p.x+=sin(t*2.3+p.y*4.+uPh)*.02; }
  else if(k<7.5){ mat2 m=R(-t*3.2*am+ph); p.xz=m*p.xz; n.xz=m*n.xz; }
  else if(k>9.5){ p.z-=sin(t*11.)*.42*am*uMove*max(0.,aPiv.y-p.y)*clamp(p.x*8.,-1.,1.); p.x+=sin(t*1.7+p.y*5.+uPh)*.02*max(0.,aPiv.y-p.y); }
  else { p.xz+=vec2(sin(t*7.+ph+p.y*7.),cos(t*6.+ph*2.+p.y*6.))*.09*p.y; p.y*=1.+.14*sin(t*10.+ph); }
  if(aUp>0.){ float y=(sin(t*11.)*.17*uMove+sin(t*.9+uPh)*.03+uAtk*uSwing.w)*min(1.,aUp*7.); mat2 m=R(y); p.xz=m*p.xz; n.xz=m*n.xz; p.z+=aUp*(.14*uMove+.22*max(uAtk,0.)*abs(uSwing.w)*3.); }
  p.y*=1.+.012*sin(t*2.+uPh);
}
void main(){
  vec3 p=position,n=normal,o=aOut; anim(p,n);
  #ifdef INST
  vObj=p; vDat=iDat; p.y=p.y>0.?p.y*iDat.x:p.y; { mat2 m=R(iPos.w); p.xz=m*p.xz; n.xz=m*n.xz; o.xz=m*o.xz; }
  vec4 w=modelMatrix*vec4(p+iPos.xyz,1.); vLp=iPos.xz; mat3 nm=mat3(modelMatrix);
  #else
  vec4 w=modelMatrix*vec4(p,1.); vLp=(modelMatrix*vec4(0.,0.,0.,1.)).xz; mat3 nm=mat3(modelMatrix);
  #endif
  vN=normalize(nm*n); vCol=aCol; vGlow=aGlow; vW=w.xyz;
  #ifdef OUTLINE
  float ol=length(o); w.xyz+=normalize(nm*o+vec3(0.,1e-5,0.))*uInk*ol;
  #endif
  gl_Position=projectionMatrix*viewMatrix*w;
  #ifdef OUTLINE
  gl_Position.z+=.0006;
  #endif
}`;
const own = () => ({ uSwing: { value: new THREE.Vector4(0, -1.5, 0, 0) }, uMove: { value: 0 }, uAtk: { value: 0 }, uPh: { value: 0 }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uFlash: { value: 0 }, uAlpha: { value: 1 }, uLit: { value: 0 } });
const mk = (frag, { defs = {}, u = {}, ...o } = {}) => new THREE.ShaderMaterial({ uniforms: { ...G, ...own(), ...u }, vertexShader: VERT, fragmentShader: frag, defines: defs, ...o });

const F_MODEL = FRAG + `
uniform vec4 uTint; uniform float uFlash,uAlpha,uLit;
void main(){
  vec4 L=lightAt(vLp); L.rgb=max(L.rgb,vec3(uLit)); if(uLit>0.)L.a=max(L.a,1.); if(L.a<.05) discard;
  vec3 a=vCol; float g=dot(a,vec3(.3,.55,.15)); a=mix(a,uTint.rgb*(.35+g*1.1),uTint.a); vec3 n=normalize(vN);
  vec3 c=shade(a,n,L,vGlow*(1.-uTint.a),.85); c=mix(c,vec3(1.,.95,.85),uFlash);
  gl_FragColor=vec4(finish(c,L.a),uAlpha);
}`;
const F_INK = FRAG + `uniform float uAlpha,uLit;
#ifdef INST
varying vec4 vDat;
#endif
void main(){ vec4 L=lightAt(vLp); float a=max(L.a,uLit),o=uAlpha; if(a<.05) discard;
  #ifdef INST
  if(vDat.z>0.){ if(vW.y<${STUB}) discard; o=vDat.z; }
  #endif
  vec3 c=uVoid0*.35;
  #ifdef GHOST
  c=mix(mix(uCap,uTrim,.5)*(.45+L.rgb*.6),c,smoothstep(.4,1.,o)); o=max(o,.62); // a bright edge shows where the wall still stands
  #endif
  gl_FragColor=vec4(finish(c,a),o); }`;

export function modelMats(opts = {}) { // [body, ink]; independent uniforms, same compiled program
  const t = opts.alpha !== undefined && opts.alpha < 1, u = own(), body = mk(F_MODEL, { u, transparent: t }), ink = mk(F_INK, { u, defs: { OUTLINE: 1 }, side: THREE.BackSide, transparent: t });
  if (t) u.uAlpha.value = opts.alpha; if (opts.tint) u.uTint.value.set(...C(opts.tint[0]).toArray(), opts.tint[1]); if (opts.lit) u.uLit.value = opts.lit; return { body, ink, u };
}
// see-through version, drawn after everything else: depth alone first, so that only the nearest faces are blended
const ghost = (order, o) => ({ transparent: true, depthWrite: order === 9, colorWrite: order !== 9, ...o });
const ordered = (m, order) => { m.userData.order = order; return m; };
export function ghostMats() { const u = own(), f = (frag, n, o) => ordered(mk(frag, ghost(n, { u, ...o })), n); return { u, all: [f(F_MODEL, 9), f(F_INK, 10, { defs: { OUTLINE: 1, GHOST: 1 }, side: THREE.BackSide }), f(F_MODEL, 11)] }; }
export const ghostWall = () => [ordered(wallMat(ghost(9)), 9), ordered(mk(F_INK, ghost(10, { defs: { OUTLINE: 1, INST: 1, GHOST: 1 }, side: THREE.BackSide })), 10), ordered(wallMat(ghost(11)), 11)];
export function instInk() { return mk(F_INK, { defs: { OUTLINE: 1, INST: 1 }, side: THREE.BackSide }); }
export function instModel() { return mk(F_MODEL, { defs: { INST: 1 } }); }

// floors: painted per theme from world position. iDat = height, kind (0 room, 1 corridor, 2 rough), neighbour mask (N E S W void or wall), seed
export const floorMat = () => mk(FRAG + `
varying vec4 vDat; varying vec3 vObj;
float key(vec2 q){ // one meander unit in 0..1
  q=fract(q); vec2 g=floor(q*6.); float o=0.; if(g.y<1.||g.y>4.) o=1.; if(g.x<1.) o=max(o,step(1.,g.y)*step(g.y,4.)); if(g.x>1.&&g.x<5.&&g.y>1.5&&g.y<3.) o=1.; if(g.x>3.&&g.x<5.&&g.y<3.) o=1.; return o; }
void main(){
  vec2 w=vW.xz, t=floor(w+.5), f=w-t; vec4 L=lightAt(w); if(vDat.w>=0.) L.a=max(L.a,lightAt(vLp).a*.9); vec3 n=normalize(vN); float sd=h21(t+3.1), top=step(.5,n.y), pt=uPattern;
  float br=fbm(w*2.3), fine=vn(w*13.); vec3 c; float e=max(abs(f.x),abs(f.y));
  if(vDat.y<.5){ // laid stone
    float ck=mod(t.x+t.y,2.); c=mix(uFloor,uFloorB,ck*.65+(sd-.5)*.5); c*=.80+br*.45; 
    float gr=smoothstep(.455,.49,e); 
    if(pt<.5){ if(mod(t.x,3.)==0.&&mod(t.y,3.)==0.){ float d=abs(f.x)+abs(f.y); float o=smoothstep(.03,.015,abs(d-.36))+smoothstep(.02,.008,abs(d-.27)); float r=length(f); o+=smoothstep(.09,.07,r)-smoothstep(.055,.04,r); c=mix(c,uOrn*.8,clamp(o,0.,1.)*.62*(.6+fine*.6)); } }
    else if(pt<1.5){ float a=vn(w*3.1+sd), b=abs(fbm(w*1.7+5.)-.5); c=mix(uFloorB*.8,uFloor*1.12,a); c=mix(c,uLine,smoothstep(.028,.0,b)*.7); gr*=.18; }
    else if(pt<2.5){ float d=abs(f.x)+abs(f.y); c=mix(c,uFloorB*.72,smoothstep(.485,.5,d)*.75); float r=abs(d-.40); c=mix(c,uOrn,smoothstep(.016,.006,r)*.38); }
    else { float b=abs(fbm(w*1.9+2.)-.5), gl=.6+.4*sin(uTime*1.6+w.x+w.y); c=mix(c,uFire*1.15*gl,smoothstep(.018,.0,b)*.85); c=mix(c,uLine,smoothstep(.045,.02,b)*(1.-smoothstep(.018,.0,b))*.8); }
    c=mix(c,uLine,gr*.85); c+=smoothstep(.40,.455,max(-f.x,-f.y))*(1.-gr)*.05;
  } else { // walkway cobbles
    vec2 q=w*2.6; q.x+=step(1.,mod(floor(q.y),2.))*.5; vec2 id=floor(q),g=fract(q)-.5; float r=h21(id); float d=max(abs(g.x)*1.0,abs(g.y)); c=mix(uPath*.72,uPath*1.18,r)*(.82+br*.36); c=mix(c,uLine,smoothstep(.36,.46,d)*.9);
  }
  if(top>.5){ // contact shade and gilded border where the floor ends
    float m=vDat.z, ao=1., bd=0.; vec4 dd=vec4(f.y+.5,.5-f.x,.5-f.y,f.x+.5); vec4 on=vec4(mod(m,2.),mod(floor(m/2.),2.),mod(floor(m/4.),2.),mod(floor(m/8.),2.));
    vec2 V=normalize(uView.xz); vec4 sh=vec4(.5,.42,.5,.42)*on*smoothstep(0.,.6,vec4(V.y,-V.x,-V.y,V.x))*smoothstep(.55,0.,dd); ao*=(1.-sh.x)*(1.-sh.y)*(1.-sh.z)*(1.-sh.w); // below the walls behind
    if(vDat.y<.5&&pt!=1.){ vec4 b=smoothstep(.022,.010,abs(dd-.085))+smoothstep(.014,.006,abs(dd-.145))*.7; b*=on; bd=clamp(max(max(b.x,b.y),max(b.z,b.w)),0.,1.); }
    c=mix(c,uTrim*(.75+fine*.35),bd*.7); c*=ao;
    c=shade(c,vec3(0.,1.,0.),L,0.,0.)*(.93+fine*.1);
  } else { float k=clamp(-vW.y/.5,0.,1.); vec3 s=mix(uWall,uFloorB,.5)*(.7+.4*vn(vec2((w.x+w.y)*5.,vW.y*9.))); c=shade(s,n,L,0.,0.)*(1.-k*.72); c=mix(c,uTrim*L.rgb*.7,step(vW.y,-.05)*step(-.09,vW.y)*.7*step(vDat.y,.5)); c=mix(c,voidCol(),k*k); }
  gl_FragColor=vec4(finish(c,L.a),1.);
}`, { defs: { INST: 1 } });

// walls: a plain block; mouldings, pilasters and meander are drawn on it. iDat = height, style, opacity (0 = solid), seed
export const wallMat = (o = {}) => mk(FRAG + `
varying vec4 vDat; varying vec3 vObj;
void main(){
  if(vDat.z>0.&&vW.y<${STUB}) discard;
  vec3 n=normalize(vN); vec2 w=vW.xz; vec4 L=lightAt(vLp); vec2 ff=vLp+n.xz*.75; vec4 L2=lightAt(ff); L.rgb=mix(max(L.rgb,L2.rgb),L2.rgb,.35); float h=vDat.x,y=vW.y; float fine=vn(vec2((w.x-w.y)*11.,y*11.)+w*3.); vec3 c;
  float along=abs(n.x)>.5?w.y:w.x, a=fract(along+.5)-.5, br=fbm(vec2(along*1.7,y*2.1)+vDat.w*3.);
  if(n.y>.5){ vec2 f=w-vLp; float e=max(abs(f.x),abs(f.y)); c=mix(uCap,uWall,.45)*(.72+fbm(w*2.6)*.36); c=mix(c,uWall*.75,smoothstep(.02,.0,abs(e-.33))*.6*step(uPattern,.5)); if(uPattern>.5&&uPattern<1.5) c*=.72+.5*vn(w*4.); L.rgb*=.92; }
  else {
    c=uWall*(.78+br*.5); 
    if(uPattern>.5&&uPattern<1.5){ float b=abs(fbm(vec2(along*2.3,y*2.6))-.5); c*=.8+.5*vn(vec2(along*4.,y*5.)); c=mix(c,uLine,smoothstep(.03,.0,b)*.6); }
    else if(y>.0){ float yy=y/h; 
      vec2 bk=vec2(along*2.+step(1.,mod(floor(y*4.2),2.))*.5,y*4.2), bf=fract(bk)-.5; c*=.88+.24*h21(floor(bk)); c=mix(c,uLine,smoothstep(.42,.49,max(abs(bf.x),abs(bf.y)))*.5);
      if(h>.6){ float pil=smoothstep(.13,.11,abs(abs(a)-.5)); c=mix(c,uCap*(.74+fine*.2),pil*.75); c=mix(c,uLine,smoothstep(.02,.0,abs(abs(abs(a)-.5)-.13))*.7);
        float bnd=step(h-.27,y)*step(y,h-.07); vec2 g=floor(vec2(fract(along*3.)*6.,(y-h+.27)/.2*6.)); float k=0.; if(g.y<1.||g.y>4.) k=1.; if(g.x<1.) k=1.; if(g.x>1.&&g.x<5.&&g.y>1.5&&g.y<3.) k=1.; if(g.x>3.&&g.x<5.&&g.y<3.) k=1.; c=mix(c,uLine*1.2,bnd*.85); c=mix(c,uTrim*(.8+fine*.3),bnd*k*.9); }
      c=mix(c,uTrim*(.8+fine*.3),step(h-.055,y)); float ba=step(y,.13); c=mix(c,uCap*.62,ba); c=mix(c,uLine,smoothstep(.018,.0,abs(y-.13))*.8);
      if(uPattern>2.5){ float b=abs(fbm(vec2(along*2.,y*2.)+4.)-.5); c=mix(c,uFire*(1.+.3*sin(uTime*2.+along)),smoothstep(.02,.0,b)*.8*step(y,h*.75)); }
      c*=.72+.38*smoothstep(0.,.5,y); }
  }
  c=shade(c,n,L,0.,.55); if(y<0.){ float k=clamp(-y/.8,0.,1.); c=mix(c*(1.-k*.6),voidCol(),k*k); }
  gl_FragColor=vec4(finish(c,L.a),vDat.z>0.?vDat.z:1.);
}`, { defs: { INST: 1 }, ...o });

// liquids and sky: iDat.y kind 0 water, 1 lava, 2 ice, 3 air, 4 cloud
export const fluidMat = () => mk(FRAG + `
varying vec4 vDat; varying vec3 vObj;
void main(){
  vec2 w=vW.xz; vec4 L=lightAt(w); L.a=max(L.a,lightAt(vLp).a*.9); float k=vDat.y,t=uTime; vec3 n=normalize(vN),c; float g=0.;
  vec2 f=w-vLp; float m=vDat.z; vec4 dd=vec4(f.y+.5,.5-f.x,.5-f.y,f.x+.5), on=vec4(mod(m,2.),mod(floor(m/2.),2.),mod(floor(m/4.),2.),mod(floor(m/8.),2.)); vec4 sh=smoothstep(.20+.05*sin(t*1.6+w.x*3.+w.y*4.),.05,dd)*on; float shore=max(max(sh.x,sh.y),max(sh.z,sh.w));
  if(k<.5){ float a=vn(w*2.2+vec2(t*.25,-t*.18)),b=vn(w*3.7-vec2(t*.2,t*.31)); float r=abs(a-b); c=mix(vec3(.05,.22,.42),vec3(.10,.50,.62),a); c=mix(c,vec3(.72,.97,1.),smoothstep(.05,.0,r)*.75); c=mix(c,vec3(.8,1.,1.),shore*.7); g=.12; }
  else if(k<1.5){ float a=fbm(w*1.6+vec2(t*.10,t*.07)),b=fbm(w*2.6-vec2(t*.08,-t*.12)); float r=abs(a-b); c=mix(vec3(.93,.25,.05),vec3(1.,.62,.12),a); c=mix(vec3(.26,.05,.05),c,smoothstep(.0,.13,r)); c=mix(c,vec3(1.,.93,.5),smoothstep(.26,.36,r)); c=mix(c,vec3(1.,.8,.3),shore*.6); g=.85; }
  else if(k<2.5){ float b=abs(fbm(w*2.1)-.5); c=mix(vec3(.62,.84,.96),vec3(.82,.96,1.),fbm(w*3.)); c=mix(c,vec3(1.),smoothstep(.03,.0,b)*.8); c+=.12*smoothstep(.45,.5,fract((w.x-w.y)*.5+t*.03)); }
  else { float a=fbm(w*.8+vec2(t*.1,0.)); c=mix(vec3(.36,.62,.90),vec3(.96,.98,1.),smoothstep(k<3.5?.52:.25,.8,a)); g=.25; }
  c=n.y>.5?shade(c,vec3(0.,1.,0.),L,g,0.):mix(c*.4,voidCol(),clamp(-vW.y*1.6,0.,1.));
  gl_FragColor=vec4(finish(c,L.a),1.);
}`, { defs: { INST: 1 } });

// the abyss below everything
export function backdrop() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: G, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,.999,1.); }', fragmentShader: `
precision highp float; varying vec2 vU; uniform float uTime; uniform vec2 uRes,uCam; uniform vec3 uVoid0,uVoid1,uFire; ${NOISE}
void main(){ float as=uRes.x/uRes.y; vec2 p=vec2((vU.x-.5)*as,vU.y-.5); vec3 c=mix(uVoid1,uVoid0,smoothstep(0.,1.,vU.y));
  for(int i=0;i<2;i++){ float k=float(i),s=2.2-k*.8; vec2 q=p*s+uCam*(.035+.03*k)*vec2(1.,-1.); float cx=floor(q.x*1.6),fx=fract(q.x*1.6)-.5,r=h21(vec2(cx,k*7.)); float wd=.12+.12*r, tp=-.25+r*.55; float col=smoothstep(wd,wd-.02,abs(fx))*smoothstep(tp+.02,tp,q.y*.5); float cap=smoothstep(wd+.08,wd+.06,abs(fx))*step(abs(q.y*.5-tp),.03); c=mix(c,mix(uVoid0,uVoid1,.35+.3*k+.3*(1.-vU.y)),max(col,cap)*step(.35,r)*.7); }
  float f=fbm(p*2.4+uCam*.05*vec2(1.,-1.)+vec2(uTime*.02,-uTime*.012)); c+=uVoid1*smoothstep(.42,.85,f)*(1.05-vU.y)*.9; float g=smoothstep(.45,-.1,vU.y); c+=uFire*g*g*.10*(.7+.3*f);
  gl_FragColor=vec4(c,1.); }` }));
  m.frustumCulled = false; m.renderOrder = -10; return m;
}
// blob shadow plus allegiance ring
const RV = 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
export const ringMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: { value: new THREE.Vector4(0, 0, 0, 0) }, uTime: G.uTime, uR: { value: .74 }, uDark: { value: .5 } }, vertexShader: RV, fragmentShader: 'varying vec2 vU; uniform vec4 uC; uniform float uTime,uR,uDark; void main(){ float r=length(vU); float s=smoothstep(.8,.25,r)*uDark; float a=atan(vU.y,vU.x); float g=smoothstep(.055,.03,abs(r-uR))*uC.a; g+=smoothstep(.10,.07,abs(r-uR-.02))*step(.80,abs(sin(a*2.+uTime*.5)))*uC.a*.8; g=min(g,1.); float o=max(s*(1.-g),g); if(o<.01) discard; gl_FragColor=vec4(uC.rgb*g*1.1/max(o,.01),o); }' });
export const cursorMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uC: { value: new THREE.Vector4(1, .85, .4, 1) }, uTime: G.uTime }, vertexShader: RV, fragmentShader: 'varying vec2 vU; uniform vec4 uC; uniform float uTime; void main(){ vec2 q=abs(vU); float e=max(q.x,q.y),b=smoothstep(.80,.84,e)*smoothstep(.97,.93,e)*step(.45+.06*sin(uTime*5.),min(q.x,q.y)); float f=.10*step(e,.8); float a=max(b,f)*uC.a; if(a<.01) discard; gl_FragColor=vec4(uC.rgb,a); }' });
// additive soft dots
export const dotMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 40 } }, vertexShader: 'attribute vec4 aC; attribute float aS; varying vec4 vC; uniform float uPx; void main(){ vC=aC; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=aS*uPx; }', fragmentShader: 'varying vec4 vC; void main(){ float r=length(gl_PointCoord*2.-1.); float a=smoothstep(1.,.0,r); a=a*a*.7+smoothstep(.42,.25,r)*.8; gl_FragColor=vec4(vC.rgb*a*vC.a,1.); }' });
export const moteMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 40 }, uTime: G.uTime, uC: { value: new THREE.Vector3() }, uAt: { value: new THREE.Vector2() } }, vertexShader: 'attribute vec3 aR; varying float vA; uniform float uPx,uTime; uniform vec2 uAt; void main(){ vec3 p=position; float t=uTime*(.12+aR.x*.22)+aR.y*9.; float l=fract(t); p.xz=mod(p.xz-uAt+vec2(sin(uTime*.4+aR.z*6.)*.7,cos(uTime*.3+aR.y*6.)*.7)+14.,28.)-14.+uAt; p.y=-1.5+l*5.; vA=sin(l*3.1416)*(.5+.5*sin(uTime*3.+aR.z*20.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); gl_PointSize=(.05+aR.z*.08)*uPx*1.6; }', fragmentShader: 'varying float vA; uniform vec3 uC; void main(){ float r=length(gl_PointCoord*2.-1.); gl_FragColor=vec4(uC*vA*(smoothstep(1.,0.,r)*.5+smoothstep(.4,.2,r)),1.); }' });
