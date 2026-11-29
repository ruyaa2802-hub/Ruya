// Pisces — 30 s vertical 3D short. Deterministic: window.renderFrame(frame) renders one frame.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const RW = 720, RH = 1280;          // 3D render resolution
const OW = 1080, OH = 1920;         // output resolution
const FPS = 30;
const B = [0, 4.6, 11.0, 15.6, 21.6, 27.0, 30.0];   // scene boundaries

// ------------------------------------------------------------------ utils
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const easeOut = x => { x = clamp(x); return 1 - Math.pow(1 - x, 3); };
const easeIn = x => { x = clamp(x); return x * x * x; };
const back = x => { x = clamp(x); const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const pulse = (t, c, w) => clamp(1 - Math.abs(t - c) / w);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = mulberry32(20261129);
const R = (a, b) => a + (b - a) * rand();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HDR = (r, g, b) => new THREE.Color().setRGB(r, g, b);

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(RW, RH);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x2a0d5c, 0.016);
const camera = new THREE.PerspectiveCamera(45, RW / RH, 0.05, 700);
const rt = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.32, 0.3, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

scene.add(new THREE.HemisphereLight(0x8ff8ff, 0x6a1a9a, 0.75));
const fill = new THREE.DirectionalLight(0xfff0fa, 1.1); scene.add(fill);
const key = new THREE.DirectionalLight(0xfff0f8, 1.6); key.position.set(3, 6, 8); scene.add(key);
const rimL = new THREE.DirectionalLight(0x30f0ff, 1.5); rimL.position.set(-6, 3, -6); scene.add(rimL);
const rimR = new THREE.DirectionalLight(0xff4fd8, 1.3); rimR.position.set(6, -1, -5); scene.add(rimR);

// ------------------------------------------------------------------ textures
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const glowTex = canvasTex(256, 256, (g) => {
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.6)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
});
function glowSprite(color, scale, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const s = new THREE.Sprite(m); s.scale.setScalar(scale); return s;
}
function glyphTex(ch, color = '#ffffff', glow = '#7ff') {
  return canvasTex(256, 256, (g) => {
    g.font = '170px "DejaVu Sans"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = glow; g.shadowBlur = 30; g.fillStyle = color;
    g.fillText(ch, 128, 136); g.shadowBlur = 0; g.fillText(ch, 128, 136);
  });
}

// ------------------------------------------------------------------ shader chunks
const NOISE = `
vec3 hash3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return -1.0+2.0*fract(sin(p)*43758.5453123);}
float noise(vec3 p){vec3 i=floor(p);vec3 f=fract(p);vec3 u=f*f*(3.0-2.0*f);
return mix(mix(mix(dot(hash3(i),f),dot(hash3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),
mix(dot(hash3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(hash3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
mix(mix(dot(hash3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(hash3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),
mix(dot(hash3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(hash3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);}
float fbm(vec3 p){float s=0.0,a=0.5;for(int i=0;i<5;i++){s+=a*noise(p);p*=2.03;a*=0.5;}return s;}`;
const FRESNEL_VS = `varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec2 vUv;
void main(){ vUv=uv; vP=position; vec4 wp=vec4(position,1.0); vec3 n=normal;
#ifdef USE_INSTANCING
 wp=instanceMatrix*wp; n=mat3(instanceMatrix)*n;
#endif
 vec4 mv=modelViewMatrix*wp; vN=normalize(normalMatrix*n); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;

// ------------------------------------------------------------------ sky
const skyU = { uTime: { value: 0 }, cTop: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cBot: { value: new THREE.Color() }, cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 64, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: `varying vec3 vDir; void main(){ vDir=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }`,
  fragmentShader: NOISE + `uniform float uTime; uniform vec3 cTop,cMid,cBot,cA,cB; varying vec3 vDir;
  void main(){ vec3 d=normalize(vDir); float h=d.y;
   vec3 col=mix(cBot,cMid,smoothstep(-0.7,0.05,h)); col=mix(col,cTop,smoothstep(0.05,0.85,h));
   float n1=fbm(d*2.2+vec3(0.0,uTime*0.04,uTime*0.03)); float n2=fbm(d*4.3-vec3(uTime*0.03,0.0,0.0)+5.0);
   col+=cA*pow(clamp(n1+0.38,0.0,1.0),3.0)*0.85; col+=cB*pow(clamp(n2+0.33,0.0,1.0),3.0)*0.7;
   col+=vec3(0.1,0.8,1.0)*exp(-pow((h+0.05)*5.0,2.0))*0.22;
   gl_FragColor=vec4(col,1.0); }`
}));
sky.renderOrder = -10; scene.add(sky);
const PAL = {
  hook: ['#ff3fb4', '#1b5bd6', '#12002e', '#00e5ff', '#ff2fd0'],
  myth: ['#2a0a6a', '#0c6a9a', '#08001c', '#ffb02e', '#00e0ff'],
  dream: ['#ff7ad9', '#36d6ff', '#3a0a7a', '#ffd36e', '#b15cff'],
  comedy: ['#7a1ea8', '#13a9d6', '#140030', '#ff4fa0', '#00ffd0'],
  ending: ['#ff5fc8', '#5a2cff', '#16003a', '#00f0ff', '#ffd040'],
  final: ['#3a0f8a', '#0b3f9a', '#05000f', '#ff3fd0', '#00e8ff'],
};
function setSky(p) { const k = ['cTop', 'cMid', 'cBot', 'cA', 'cB']; k.forEach((n, i) => skyU[n].value.set(p[i])); scene.fog.color.set(p[2]).lerp(new THREE.Color(p[1]), 0.35); }

// ------------------------------------------------------------------ stars
function makeStars(n, rMin, rMax, sizeMin, sizeMax) {
  const pos = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n), col = new Float32Array(n * 3);
  const cols = [HDR(1, 1, 1), HDR(1, 0.85, 0.4), HDR(0.4, 1, 1), HDR(1, 0.5, 0.9)];
  for (let i = 0; i < n; i++) {
    const v = V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(R(rMin, rMax));
    pos.set([v.x, v.y, v.z], i * 3); size[i] = R(sizeMin, sizeMax) * (rand() < 0.08 ? 2.5 : 1); ph[i] = rand();
    const c = cols[Math.floor(rand() * 4)]; col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  g.setAttribute('phase', new THREE.BufferAttribute(ph, 1)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute float size; attribute float phase; attribute vec3 aColor; uniform float uTime; varying vec3 vC; varying float vA;
    void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); float tw=0.55+0.45*sin(uTime*(1.5+phase*4.0)+phase*30.0);
     vA=tw; vC=aColor; gl_PointSize=clamp(size*tw*(${RH * 0.5}.0/ max(-mv.z,0.5)), 0.0, 48.0); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 c=gl_PointCoord-0.5; float d=clamp(1.0-length(c)*2.0,0.0,1.0);
     float core=d*d*d; float cx=clamp(1.0-abs(c.x)*18.0,0.0,1.0)*clamp(1.0-abs(c.y)*2.0,0.0,1.0); float cy=clamp(1.0-abs(c.y)*18.0,0.0,1.0)*clamp(1.0-abs(c.x)*2.0,0.0,1.0);
     float a=clamp((core+max(cx,cy)*0.7)*vA,0.0,1.0); if(a<0.004) discard; gl_FragColor=vec4(vC*1.6, a); }`
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}
const farStars = makeStars(2600, 120, 320, 1.2, 3.0); scene.add(farStars);
const nearSparks = makeStars(500, 3, 22, 0.05, 0.14); scene.add(nearSparks);

// ------------------------------------------------------------------ bubbles (instanced)
const bubbleMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uGain: { value: 1 } },
  vertexShader: FRESNEL_VS,
  fragmentShader: `uniform float uTime; uniform float uGain; varying vec3 vN; varying vec3 vV;
  void main(){ float f=clamp(1.0-abs(dot(vN,vV)),0.0,1.0); vec3 irid=0.5+0.5*cos(6.2831*(f*1.3+vN.y*0.4+uTime*0.1+vec3(0.0,0.33,0.67)));
   vec3 col=mix(vec3(0.3,0.95,1.0),irid,0.55)*pow(f,2.2)*1.5;
   float sp=pow(max(dot(vN,normalize(vec3(-0.4,0.6,0.7))),0.0),36.0)*2.5;
   vec3 o=(col+sp)*uGain; if(!(o.r>=0.0&&o.g>=0.0&&o.b>=0.0&&o.r<10.0&&o.g<10.0&&o.b<10.0)) o=vec3(0.0); gl_FragColor=vec4(o,1.0); }`
});
const BN = 140;
const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), bubbleMat, BN);
bubbles.frustumCulled = false; scene.add(bubbles);
const bubbleData = [];
for (let i = 0; i < BN; i++) bubbleData.push({ x: R(-9, 9), y: R(0, 22), z: R(-14, 5), s: R(0.04, 0.32) * (rand() < 0.1 ? 2 : 1), sp: R(0.6, 2.2), ph: R(0, 6.28) });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _p = V();
function updateBubbles(t, anchor) {
  for (let i = 0; i < BN; i++) {
    const b = bubbleData[i];
    const y = ((b.y + t * b.sp) % 22) - 11;
    _p.set(anchor.x + b.x + Math.sin(t * 1.3 + b.ph) * 0.3, anchor.y + y, anchor.z + b.z + Math.cos(t + b.ph) * 0.2);
    const w = 1 + 0.08 * Math.sin(t * 7 + b.ph);
    _s.set(b.s * w, b.s / w, b.s * w);
    _m.compose(_p, _q, _s); bubbles.setMatrixAt(i, _m);
  }
  bubbles.instanceMatrix.needsUpdate = true;
}

// ------------------------------------------------------------------ light rays
const rayMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uCol: { value: HDR(0.4, 1.0, 1.0) }, uA: { value: 0.05 } },
  vertexShader: FRESNEL_VS,
  fragmentShader: `uniform vec3 uCol; uniform float uA; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
  void main(){ float e=pow(abs(dot(vN,vV)),2.0); float f=pow(vUv.y,1.6); gl_FragColor=vec4(uCol, e*f*uA); }`
});
const rays = new THREE.Group(); scene.add(rays);
for (let i = 0; i < 7; i++) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(R(1.2, 2.6), 40, 32, 1, true), rayMat);
  m.position.set(R(-12, 12), 8, R(-18, -2)); m.rotation.z = R(-0.35, 0.35); m.rotation.x = R(-0.2, 0.1); m.userData.ph = R(0, 6);
  rays.add(m);
}

// ------------------------------------------------------------------ seabed with caustics
const seabedU = { uTime: { value: 0 }, uFog: { value: new THREE.Color() }, uCam: { value: V() } };
const seabed = new THREE.Mesh(new THREE.PlaneGeometry(260, 260, 1, 1), new THREE.ShaderMaterial({
  uniforms: seabedU, fog: false,
  vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform float uTime; uniform vec3 uFog; uniform vec3 uCam; varying vec3 vW;
  float caustic(vec2 uv,float t){ vec2 p=mod(uv*6.2831,6.2831)-250.0; vec2 i=p; float c=1.0; float inten=0.005;
   for(int n=0;n<4;n++){ float tt=t*(1.0-(3.5/float(n+1))); i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x));
    c+=1.0/length(vec2(p.x/(sin(i.x+tt)/inten),p.y/(cos(i.y+tt)/inten))); }
   c/=4.0; c=1.17-pow(c,1.4); return pow(abs(c),8.0); }
  void main(){ vec2 uv=vW.xz*0.06; float c=caustic(uv,uTime*0.5);
   vec3 base=mix(vec3(0.16,0.04,0.32),vec3(0.03,0.22,0.38),0.5+0.5*sin(vW.x*0.08+vW.z*0.05));
   vec3 col=base+vec3(0.25,1.0,1.0)*clamp(c,0.0,1.0)*0.75;
   float d=length(vW.xz-uCam.xz); col=mix(col,uFog,1.0-exp(-d*0.035));
   gl_FragColor=vec4(col,1.0); }`
}));
seabed.rotation.x = -Math.PI / 2; scene.add(seabed);

// ------------------------------------------------------------------ dynamic tube
class Tube {
  constructor(seg, rad, mat, colorFn) {
    this.seg = seg; this.rad = rad; const n = (seg + 1) * (rad + 1);
    const g = new THREE.BufferGeometry();
    this.p = new Float32Array(n * 3); this.n = new Float32Array(n * 3); const uv = new Float32Array(n * 2);
    const idx = [];
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = (i + 1) * (rad + 1) + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; uv[k * 2] = j / rad; uv[k * 2 + 1] = i / seg; }
    g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (colorFn) {
      const c = new Float32Array(n * 3);
      for (let i = 0; i <= seg; i++) { const col = colorFn(i / seg); for (let j = 0; j <= rad; j++) { const k = (i * (rad + 1) + j) * 3; c[k] = col.r; c[k + 1] = col.g; c[k + 2] = col.b; } }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    this.geo = g; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
    this.pts = []; for (let i = 0; i <= seg; i++) this.pts.push(V());
  }
  update(radiusFn) {
    const seg = this.seg, rad = this.rad, pts = this.pts;
    const T = V(), N = V(), Bv = V(), tmp = V();
    for (let i = 0; i <= seg; i++) {
      T.subVectors(pts[Math.min(seg, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (i === 0) { tmp.set(0, 1, 0); if (Math.abs(T.dot(tmp)) > 0.9) tmp.set(1, 0, 0); N.crossVectors(T, tmp).normalize(); }
      else { N.addScaledVector(T, -N.dot(T)).normalize(); }
      Bv.crossVectors(T, N).normalize();
      const r = radiusFn(i / seg), p = pts[i];
      for (let j = 0; j <= rad; j++) {
        const a = j / rad * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const nx = c * N.x + s * Bv.x, ny = c * N.y + s * Bv.y, nz = c * N.z + s * Bv.z, k = (i * (rad + 1) + j) * 3;
        this.p[k] = p.x + nx * r; this.p[k + 1] = p.y + ny * r; this.p[k + 2] = p.z + nz * r;
        this.n[k] = nx; this.n[k + 1] = ny; this.n[k + 2] = nz;
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
  }
}
function staticTube(points, r, mat, seg = 40) {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, 10, false), mat);
}

// ------------------------------------------------------------------ fins
const finTex = canvasTex(256, 256, (g) => {
  const gr = g.createLinearGradient(0, 256, 0, 0);
  gr.addColorStop(0, 'rgba(120,255,255,0.55)'); gr.addColorStop(0.55, 'rgba(160,120,255,0.55)'); gr.addColorStop(1, 'rgba(255,90,210,0.85)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3;
  for (let i = 1; i < 12; i++) { const x = i / 12 * 256; g.beginPath(); g.moveTo(x, 256); g.lineTo(x, 10); g.stroke(); }
  const e = g.createLinearGradient(0, 30, 0, 0); e.addColorStop(0, 'rgba(255,255,255,0)'); e.addColorStop(1, 'rgba(255,230,255,0.95)');
  g.fillStyle = e; g.fillRect(0, 0, 256, 30);
});
function finGeometry(len, spread, scallops = 6) {
  const shape = new THREE.Shape(); const N = 64;
  shape.moveTo(0, 0);
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = lerp(-spread, spread, u);
    const r = len * (0.82 + 0.18 * Math.abs(Math.sin(u * Math.PI * scallops)));
    shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(shape, 1);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    uv.setXY(i, clamp((Math.atan2(y, x) / spread + 1) / 2), clamp(Math.hypot(x, y) / len));
  }
  return g;
}
function finMaterial(tint = 0xffffff, emissive = 0xff3fbf) {
  return new THREE.MeshPhysicalMaterial({ map: finTex, color: tint, emissive, emissiveIntensity: 0.45, transparent: true, roughness: 0.25, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 });
}

// ------------------------------------------------------------------ Pisces symbol
function makePisces(color, glowColor, radius = 0.16) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, fog: false });
  const gmat = new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 20; i++) { const a = lerp(-0.95, 0.95, i / 20); pts.push(V(s * (-2.55 + 1.6 * Math.cos(a)), 1.6 * Math.sin(a) * 1.15, 0)); }
    g.add(staticTube(pts, radius, mat, 60)); g.add(staticTube(pts, radius * 2.6, gmat, 60));
  }
  const bar = [V(-1.15, 0, 0), V(0, 0, 0), V(1.15, 0, 0)];
  g.add(staticTube(bar, radius, mat, 10)); g.add(staticTube(bar, radius * 2.6, gmat, 10));
  return g;
}

// ------------------------------------------------------------------ the Pisces spirit
const SKIN = new THREE.MeshPhysicalMaterial({ color: 0xffeaf6, roughness: 0.48, sheen: 1, sheenColor: new THREE.Color(0xff9fdc), sheenRoughness: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.4, emissive: 0x2a1530 });
const HAIR = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, sheen: 1, sheenColor: new THREE.Color(0x8ffcff), clearcoat: 0.7, emissive: 0x2a0a55, emissiveIntensity: 0.9 });
const HAIRCAP = new THREE.MeshPhysicalMaterial({ color: 0x1fc6e6, roughness: 0.35, sheen: 1, sheenColor: new THREE.Color(0xb48cff), clearcoat: 0.7, emissive: 0x0a3a55 });
const GOLD = new THREE.MeshPhysicalMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.22, emissive: 0xff9a1a, emissiveIntensity: 0.55 });
const hairColor = (u) => {
  const a = new THREE.Color(0x0d5bd8), b = new THREE.Color(0x17e6ff), c = new THREE.Color(0x9a4dff), d = new THREE.Color(0xff4fc8);
  if (u < 0.3) return a.lerp(b, u / 0.3); if (u < 0.7) return b.lerp(c, (u - 0.3) / 0.4); return c.lerp(d, (u - 0.7) / 0.3);
};
const robeTex = canvasTex(512, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, h, 0, 0); // v=0 hem (canvas bottom)
  gr.addColorStop(0, '#ff3fb8'); gr.addColorStop(0.18, '#5b23d8'); gr.addColorStop(0.6, '#2a0f7a'); gr.addColorStop(1, '#1a3fb0');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const r = mulberry32(5);
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,${200 + r() * 55},${120 + r() * 100},${0.4 + r() * 0.6})`; const x = r() * w, y = r() * h * 0.9, s = r() * 3 + 1; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
  g.fillStyle = '#ffcf5a'; g.fillRect(0, h - 26, w, 12); g.fillRect(0, h - 44, w, 4); g.fillRect(0, 4, w, 10);
  g.font = '28px "DejaVu Sans"'; g.fillStyle = '#ffd86e';
  for (let i = 0; i < 8; i++) g.fillText('♓', i * 64 + 18, h - 60);
});
robeTex.wrapS = THREE.RepeatWrapping;
const ROBE = new THREE.MeshPhysicalMaterial({ map: robeTex, emissiveMap: robeTex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.55, sheen: 1, sheenColor: new THREE.Color(0x9ff6ff), side: THREE.DoubleSide });
const SLEEVE = new THREE.MeshPhysicalMaterial({ color: 0x4a1fc8, roughness: 0.5, sheen: 1, sheenColor: new THREE.Color(0x7ff6ff), emissive: 0x220a60 });

const irisMat = new THREE.ShaderMaterial({
  uniforms: { uPupil: { value: 0.36 }, uGlow: { value: 1.0 }, uTime: { value: 0 } },
  vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform float uPupil; uniform float uGlow; uniform float uTime; varying vec3 vP;
  void main(){ float a=acos(clamp(vP.y/1.012,-1.0,1.0)); float r=a/0.82; float ang=atan(vP.z,vP.x);
   vec3 c1=vec3(0.05,1.0,0.92), c2=vec3(0.05,0.45,0.95), c3=vec3(0.45,0.1,0.85);
   vec3 col=mix(c1,c2,smoothstep(0.3,0.85,r)); col=mix(col,c3,smoothstep(0.72,1.0,r)*0.75);
   col*=0.82+0.3*sin(ang*24.0+r*7.0+sin(ang*5.0));
   col+=vec3(0.3,0.8,0.7)*smoothstep(0.62,0.42,r)*smoothstep(uPupil,uPupil+0.12,r)*0.5;
   col=mix(col,vec3(0.02,0.0,0.07),smoothstep(0.9,1.0,r));
   col=mix(col,vec3(0.02,0.0,0.06),smoothstep(uPupil+0.03,uPupil-0.03,r));
   col+=vec3(1.0,0.5,0.9)*smoothstep(0.08,0.0,abs(r-uPupil-0.05))*0.25;
   gl_FragColor=vec4(col*0.78*uGlow,1.0); }`
});

class Spirit {
  constructor() {
    this.root = new THREE.Group(); this.torso = new THREE.Group(); this.head = new THREE.Group();
    this.root.add(this.torso); this.torso.add(this.head);
    const H = this.head;
    // aura
    this.aura = glowSprite(HDR(0.25, 0.9, 1.0), 7, 0.16); this.aura.position.set(0, -1.2, -1.5); this.torso.add(this.aura);
    // head
    const hm = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), SKIN); hm.scale.set(1, 1.06, 0.96); H.add(hm);
    // nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), SKIN); nose.position.set(0, -0.14, 0.955); H.add(nose);
    // cheeks
    for (const s of [-1, 1]) {
      const bl = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshBasicMaterial({ map: glowTex, color: HDR(1.0, 0.35, 0.65), transparent: true, opacity: 0.7, depthWrite: false }));
      const n = V(s * 0.58, -0.22, 0.74).normalize(); bl.position.copy(V(s * 0.6, -0.24, 0.76)); bl.quaternion.setFromUnitVectors(V(0, 0, 1), n); H.add(bl);
    }
    // eyes
    this.eyes = [-1, 1].map(s => this.makeEye(s));
    // brows
    this.brows = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 0.42, 0.5, 0.86); g.rotation.y = s * 0.35;
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 24, 1.5), new THREE.MeshStandardMaterial({ color: 0x2a1a7a, emissive: 0x1a3a8a }));
      m.rotation.z = Math.PI / 2 - 0.75; m.position.y = -0.2; g.add(m); H.add(g); return g;
    });
    // mouth
    this.mouth = new THREE.Group(); this.mouth.position.set(0, -0.43, 0.84); this.mouth.rotation.x = 0.3; H.add(this.mouth);
    this.mInner = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshStandardMaterial({ color: 0x4a0a32, roughness: 0.9 }));
    this.mTongue = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0xff6f9a, roughness: 0.6 }));
    this.mTeeth = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    this.mLips = new THREE.Mesh(new THREE.TorusGeometry(1, 0.16, 10, 40), new THREE.MeshPhysicalMaterial({ color: 0xff5f9e, roughness: 0.3, clearcoat: 1, emissive: 0x501030 }));
    this.mouth.add(this.mInner, this.mTongue, this.mTeeth, this.mLips);
    this.lipLine = new Tube(14, 6, new THREE.MeshStandardMaterial({ color: 0xc02a70, emissive: 0x400818 }));
    this.mouth.add(this.lipLine.mesh);
    // ear fins
    this.ears = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 0.95, 0.12, -0.08);
      const f = new THREE.Mesh(finGeometry(1.0, 0.75, 4), finMaterial()); f.rotation.y = s > 0 ? -0.35 : Math.PI + 0.35; f.rotation.z = s * 0.35;
      g.add(f); H.add(g); return g;
    });
    // hair cap
    const cap1 = new THREE.Mesh(new THREE.SphereGeometry(1.07, 48, 24, 0, Math.PI * 2, 0, 0.92), HAIRCAP); cap1.scale.set(1, 1.06, 0.96); H.add(cap1);
    const cap2 = new THREE.Mesh(new THREE.SphereGeometry(1.07, 48, 24, Math.PI, Math.PI, 0, 2.25), HAIRCAP); cap2.scale.set(1, 1.06, 0.96); H.add(cap2);
    // hair strands
    this.strands = [];
    const NS = 26;
    for (let k = 0; k < NS; k++) {
      const al = lerp(-1.65, 1.65, k / (NS - 1)) + R(-0.06, 0.06), th = R(0.3, 1.45);
      const dir = V(Math.sin(al) * Math.sin(th), Math.cos(th), -Math.cos(al) * Math.sin(th));
      const tube = new Tube(36, 9, HAIR, hairColor); H.add(tube.mesh);
      this.strands.push({ tube, dir, L: R(2.6, 3.8), fl: R(-0.2, 0.75), ph: R(0, 6.28), r0: R(0.1, 0.15), bang: false });
    }
    for (let k = 0; k < 4; k++) {      // front locks framing the face
      const s = k < 2 ? -1 : 1, al = Math.PI - s * (0.62 + (k % 2) * 0.3), th = 0.62 + (k % 2) * 0.18;
      const dir = V(Math.sin(al) * Math.sin(th), Math.cos(th), -Math.cos(al) * Math.sin(th));
      const tube = new Tube(30, 9, HAIR, hairColor); H.add(tube.mesh);
      this.strands.push({ tube, dir, L: R(2.0, 2.6), fl: 0, ph: R(0, 6.28), r0: 0.15, bang: true, side: s }); this.strands[this.strands.length - 1].r0 = 0.11;
    }
    // tiara: tiny glowing Pisces glyph + gem
    const tiara = makePisces(HDR(3.0, 2.0, 0.6), HDR(1.0, 0.7, 0.2), 0.12); tiara.scale.setScalar(0.12);
    tiara.position.set(0, 0.86, 0.6); tiara.rotation.x = -0.75; H.add(tiara); this.tiara = tiara;
    this.tiaraGlow = glowSprite(HDR(1.0, 0.75, 0.3), 0.9, 0.8); this.tiaraGlow.position.copy(tiara.position); H.add(this.tiaraGlow);
    // neck + robe
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.6, 24), SKIN); neck.position.y = -1.1; this.torso.add(neck);
    const prof = [[1.35, -4.75], [1.25, -4.35], [1.02, -3.75], [0.76, -3.05], [0.52, -2.4], [0.44, -2.0], [0.54, -1.72], [0.74, -1.55], [0.6, -1.38], [0.26, -1.27]].map(([r, y]) => new THREE.Vector2(r, y));
    const lg = new THREE.LatheGeometry(prof, 72); this.robeBase = lg.attributes.position.array.slice();
    this.robe = new THREE.Mesh(lg, ROBE); this.torso.add(this.robe);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 10, 40), GOLD); collar.position.y = -1.36; collar.rotation.x = Math.PI / 2; this.torso.add(collar);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 10, 40), GOLD); belt.position.y = -2.0; belt.rotation.x = Math.PI / 2; this.torso.add(belt);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: HDR(0.3, 2.2, 2.4) })); gem.position.set(0, -1.62, 0.6); gem.scale.y = 1.4; this.torso.add(gem);
    const gemGlow = glowSprite(HDR(0.2, 1, 1), 0.9, 0.8); gemGlow.position.copy(gem.position); this.torso.add(gemGlow);
    // shoulder fins
    this.shoulderFins = [-1, 1].map(s => {
      const f = new THREE.Mesh(finGeometry(0.8, 0.6, 3), finMaterial(0xffffff, 0x8f3fff)); f.position.set(s * 0.6, -1.48, -0.05);
      f.rotation.set(0, s > 0 ? 0 : Math.PI, s * 0.5); this.torso.add(f); return f;
    });
    // tail fins below the hem
    this.tail = new THREE.Group(); this.tail.position.y = -4.6; this.torso.add(this.tail);
    for (const s of [-1, 1]) { const f = new THREE.Mesh(finGeometry(1.9, 0.55, 5), finMaterial()); f.rotation.z = -Math.PI / 2 + s * 0.45; this.tail.add(f); }
    // sash ribbons
    this.ribbons = [-1, 1].map(s => { const t = new Tube(30, 6, new THREE.MeshBasicMaterial({ color: s < 0 ? HDR(1.8, 1.2, 0.3) : HDR(1.8, 0.4, 1.4) })); this.torso.add(t.mesh); return { t, s }; });
    // arms
    this.arms = [-1, 1].map(s => {
      const tube = new Tube(20, 10, SLEEVE); this.torso.add(tube.mesh);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), SKIN); hand.scale.set(1, 1.1, 0.8); this.torso.add(hand);
      const cuff = new THREE.Mesh(finGeometry(0.45, 0.9, 3), finMaterial()); hand.add(cuff); cuff.position.set(0, 0, 0); cuff.scale.setScalar(1);
      return { s, tube, hand, cuff, sh: V(s * 0.66, -1.56, 0) };
    });
    this.handTargets = { l: V(-0.95, -2.7, 0.4), le: V(-1.1, -2.1, -0.1), r: V(0.95, -2.7, 0.4), re: V(1.1, -2.1, -0.1) };
    // sparkles that orbit the spirit
    this.orbit = makeStars(60, 1.6, 3.2, 0.08, 0.16); this.root.add(this.orbit);
  }
  makeEye(s) {
    const g = new THREE.Group(); g.position.set(s * 0.4, 0.02, 0.8); g.rotation.y = s * 0.38; this.head.add(g);
    const sc = new THREE.Group(); sc.scale.set(0.3, 0.35, 0.17); g.add(sc);
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xf4f8ff, roughness: 0.3, clearcoat: 0.6, emissive: 0x1a2030 })));
    const ip = new THREE.Group(); sc.add(ip);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(1.012, 48, 24, 0, Math.PI * 2, 0, 0.82), irisMat); iris.rotation.x = Math.PI / 2; ip.add(iris);
    const hl = new THREE.MeshBasicMaterial({ color: HDR(1.25, 1.25, 1.25) });
    const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), hl); h1.position.set(-0.32, 0.38, 0.93); sc.add(h1);
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), hl); h2.position.set(0.32, -0.28, 0.95); sc.add(h2);
    const lid = new THREE.Group(); sc.add(lid);
    lid.add(new THREE.Mesh(new THREE.SphereGeometry(1.07, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), SKIN));
    const liner = new THREE.Mesh(new THREE.TorusGeometry(1.07, 0.09, 8, 64), new THREE.MeshStandardMaterial({ color: 0x1a0a40, emissive: 0x120830 })); liner.rotation.x = Math.PI / 2; lid.add(liner);
    for (let k = 0; k < 3; k++) {   // lashes at the outer corner
      const a = s > 0 ? lerp(0.15, 0.75, k / 2) : Math.PI - lerp(0.15, 0.75, k / 2);
      const l = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 8), liner.material);
      l.position.set(Math.cos(a) * 1.07, 0.05, Math.sin(a) * 1.07); l.rotation.z = -s * (0.9 + k * 0.25); l.rotation.x = 0.4; lid.add(l);
    }
    return { g, sc, ip, lid };
  }
  // P: expression + pose parameters
  update(t, P) {
    const H = this.head;
    // head + torso motion
    H.rotation.set(P.pitch || 0, P.yaw || 0, P.roll || 0);
    this.torso.rotation.z = (P.lean || 0); this.torso.rotation.x = P.leanX || 0;
    // eyes
    const closure = Math.max(P.blink || 0, P.lid || 0);
    for (const e of this.eyes) {
      e.sc.scale.set(0.3 * P.eyeScale, 0.35 * P.eyeScale, 0.17 * P.eyeScale);
      e.lid.rotation.x = lerp(-1.3, 1.3, closure);
      e.ip.rotation.set(-(P.lookY || 0) * 0.42, (P.lookX || 0) * 0.5, 0);
    }
    irisMat.uniforms.uPupil.value = P.pupil ?? 0.36; irisMat.uniforms.uGlow.value = P.irisGlow ?? 1.0;
    // brows
    this.brows.forEach((b, i) => { const s = i ? 1 : -1; b.position.y = 0.5 + (P.browY || 0); b.rotation.z = s * (P.browTilt || 0); });
    // mouth (lip sync)
    const o = clamp(P.open || 0), rd = clamp(P.round || 0), w = (1 - 0.35 * rd) * (1 + 0.15 * (P.smile || 0)) * (P.mouthW || 1);
    const show = o > 0.08;
    this.mInner.visible = this.mTongue.visible = this.mLips.visible = this.mTeeth.visible = show;
    this.lipLine.mesh.visible = !show;
    if (show) {
      const hh = 0.03 + o * 0.15;
      this.mInner.scale.set(0.16 * w, hh, 0.07);
      this.mLips.scale.set(0.16 * w + 0.015, hh + 0.012, 0.06);
      this.mTongue.scale.set(0.09 * w, 0.035, 0.05); this.mTongue.position.set(0, -hh * 0.6, 0.02);
      this.mTeeth.scale.set(0.1 * w, 0.022, 0.04); this.mTeeth.position.set(0, hh * 0.78, 0.03);
    } else {
      const sm = P.smile || 0, ww = 0.17 * (P.mouthW || 1);
      for (let i = 0; i <= 14; i++) { const u = i / 14 * 2 - 1; this.lipLine.pts[i].set(u * ww, -sm * 0.07 * (1 - u * u) + sm * 0.02, 0.07 - 0.03 * u * u); }
      this.lipLine.update(u => 0.022 * (0.6 + 0.4 * Math.sin(u * Math.PI)));
    }
    // ears / fins flutter
    this.ears.forEach((e, i) => { const s = i ? 1 : -1; e.rotation.set(0, s * (0.15 * Math.sin(t * 5 + i)), s * 0.1 * Math.sin(t * 3.3)); });
    this.shoulderFins.forEach((f, i) => { f.rotation.x = 0.25 * Math.sin(t * 4 + i * 2); });
    this.tail.children.forEach((f, i) => { const s = i ? 1 : -1; f.rotation.z = -Math.PI / 2 + s * (0.45 + 0.15 * Math.sin(t * 4.2)); f.rotation.x = 0.35 * Math.sin(t * 3 + i); });
    this.tail.rotation.x = 0.2 * Math.sin(t * 2.1);
    // hair
    const wind = P.wind || 0;
    const tmp = V();
    for (const st of this.strands) {
      const pts = st.tube.pts, n = pts.length - 1;
      for (let i = 0; i <= n; i++) {
        const s = i / n, L = st.L, ph = st.ph;
        const wv = Math.sin(t * 2.4 - s * 5 + ph) * s * 0.42 + wind * s * s * 0.6 * Math.sin(t * 9 + ph);
        const wv2 = Math.cos(t * 1.9 - s * 4 + ph * 1.3) * s * 0.3;
        if (!st.bang) {
          tmp.copy(st.dir).multiplyScalar(1.02 + 0.25 * s);
          tmp.x += st.dir.x * L * s * 0.4 + wv2;
          tmp.y += L * s * (-0.42 + st.fl * 0.55) + wv * 0.6;
          tmp.z += -L * s * 0.72 + wv * 0.5 - wind * s * 0.8;
        } else {
          tmp.copy(st.dir).multiplyScalar(1.03);
          tmp.x += st.side * (0.18 * s + 0.55 * s * s) + wv2 * 0.4;
          tmp.y += -L * s * 0.95 + wv * 0.2;
          tmp.z += -0.45 * s * s + wv * 0.15 - wind * s * 0.5;
        }
        const q = Math.hypot(tmp.x / 1.0, tmp.y / 1.06, tmp.z / 0.96), lim = 1.06 + (st.bang ? 0.04 : 0.08) * Math.min(1, s * 6);
        if (q < lim) tmp.multiplyScalar(lim / q);
        pts[i].copy(tmp);
      }
      st.tube.update(u => st.r0 * Math.pow(1 - u, 0.7) + 0.02);
    }
    // robe sway
    const pos = this.robe.geometry.attributes.position, base = this.robeBase;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
      if (y < -2.2) {
        const k = (-2.2 - y) / 2.55, a = Math.atan2(z, x);
        const rr = 1 + 0.07 * k * Math.sin(a * 5 + t * 3.4) + 0.04 * k * Math.sin(a * 3 - t * 2.1);
        pos.setXYZ(i, x * rr + k * k * 0.22 * Math.sin(t * 1.7) + wind * k * k * 0.3 * Math.sin(t * 8), y + k * 0.05 * Math.sin(a * 4 + t * 3), z * rr - k * k * (0.25 + wind * 0.4));
      }
    }
    pos.needsUpdate = true; this.robe.geometry.computeVertexNormals();
    this.tail.position.set(0.22 * Math.sin(t * 1.7), -4.6, -0.3);
    // ribbons
    for (const rb of this.ribbons) {
      const pts = rb.t.pts, n = pts.length - 1;
      for (let i = 0; i <= n; i++) { const s = i / n; pts[i].set(rb.s * (0.46 + 0.5 * s) + 0.25 * Math.sin(t * 2.5 + s * 5 + rb.s), -2.0 - 1.9 * s + 0.2 * Math.sin(t * 3 + s * 4), -0.2 - 1.3 * s + 0.25 * Math.cos(t * 2 + s * 6)); }
      rb.t.update(u => 0.06 * (1 - u) + 0.015);
    }
    // arms
    const HT = this.handTargets;
    for (const a of this.arms) {
      const hand = a.s < 0 ? HT.l : HT.r, el = a.s < 0 ? HT.le : HT.re;
      const c = new THREE.QuadraticBezierCurve3(a.sh, el, hand);
      for (let i = 0; i <= 20; i++) c.getPoint(i / 20, a.tube.pts[i]);
      a.tube.update(u => 0.16 - 0.05 * u);
      a.hand.position.copy(hand);
      const dir = V().subVectors(hand, el).normalize();
      a.hand.quaternion.setFromUnitVectors(V(0, -1, 0), dir);
      a.cuff.rotation.set(0, 0, Math.PI / 2 + 0.2); a.cuff.position.set(0, 0.12, 0);
    }
    this.orbit.rotation.y = t * 0.6; this.orbit.material.uniforms.uTime.value = t;
    this.aura.material.opacity = 0.14 + 0.04 * Math.sin(t * 2);
    this.tiaraGlow.material.opacity = (P.tiara ?? 0.8);
  }
}
const spirit = new Spirit(); scene.add(spirit.root);

// ------------------------------------------------------------------ fish
function makeFish(cA, cB, s = 1) {
  const g = new THREE.Group(); const inner = new THREE.Group(); inner.scale.setScalar(s); g.add(inner);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshPhysicalMaterial({ color: cA, emissive: cA, emissiveIntensity: 0.55, roughness: 0.25, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color(cB) }));
  body.scale.set(0.5, 0.62, 1.0); inner.add(body);
  const tg = finGeometry(1.1, 0.7, 4); tg.rotateY(Math.PI / 2);
  const tail = new THREE.Mesh(tg, finMaterial(cB, cB)); tail.position.z = -0.85; inner.add(tail);
  const dg = finGeometry(0.7, 0.5, 3); dg.rotateZ(Math.PI / 2); dg.rotateY(Math.PI / 2);
  const dorsal = new THREE.Mesh(dg, finMaterial(cB, cB)); dorsal.position.set(0, 0.45, -0.1); dorsal.rotation.x = -0.5; inner.add(dorsal);
  for (const sd of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })); e.position.set(sd * 0.36, 0.15, 0.62); inner.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshBasicMaterial({ color: 0x14062a })); p.position.set(sd * 0.45, 0.17, 0.7); inner.add(p);
  }
  const gl = glowSprite(new THREE.Color(cA), 3.5 * s, 0.3); inner.add(gl);
  g.userData = { tail, dorsal, inner };
  // trail
  const n = 40, tp = new Float32Array(n * 3), ts = new Float32Array(n), tph = new Float32Array(n), tc = new Float32Array(n * 3);
  const cc = new THREE.Color(cA);
  for (let i = 0; i < n; i++) { ts[i] = 0.35 * s * (1 - i / n) + 0.04; tph[i] = i / n; tc.set([cc.r * 1.5, cc.g * 1.5, cc.b * 1.5], i * 3); }
  const tg2 = new THREE.BufferGeometry();
  tg2.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg2.setAttribute('size', new THREE.BufferAttribute(ts, 1));
  tg2.setAttribute('phase', new THREE.BufferAttribute(tph, 1)); tg2.setAttribute('aColor', new THREE.BufferAttribute(tc, 3));
  const trail = new THREE.Points(tg2, farStars.material.clone()); trail.frustumCulled = false; scene.add(trail);
  g.userData.trail = trail;
  return g;
}
function placeFish(f, pathFn, t, scale = 1) {
  const p = pathFn(t), q = pathFn(t + 0.03);
  f.position.copy(p); f.lookAt(q); f.userData.inner.scale.setScalar(scale);
  f.userData.tail.rotation.y = Math.sin(t * 14) * 0.5; f.userData.dorsal.rotation.z = Math.sin(t * 9) * 0.1;
  const tr = f.userData.trail, a = tr.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) { const pp = pathFn(t - i * 0.025); a.setXYZ(i, pp.x, pp.y, pp.z); }
  a.needsUpdate = true; tr.material.uniforms.uTime.value = t; tr.visible = f.visible && scale > 0.05;
}
const fishA = makeFish(0x14f0ff, 0x8f5bff, 1); scene.add(fishA);
const fishB = makeFish(0xff3fc0, 0xffc24a, 1); scene.add(fishB);

// ------------------------------------------------------------------ giant symbol (hook / final)
const bigSymbol = new THREE.Group(); scene.add(bigSymbol);
const symCore = makePisces(HDR(0.9, 2.4, 2.6), HDR(0.1, 0.6, 0.8), 0.17); bigSymbol.add(symCore);
const symHalo = glowSprite(HDR(0.6, 0.3, 1.2), 14, 0.3); bigSymbol.add(symHalo);
const runeRing = new THREE.Group(); bigSymbol.add(runeRing);
const ZOD = '♈♉♊♋♌♍♎♏♐♑♒♓';
for (let i = 0; i < 12; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTex(ZOD[i], '#fff6d0', '#ffb030'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: HDR(1.6, 1.3, 0.8), fog: false }));
  const a = i / 12 * Math.PI * 2; sp.position.set(Math.cos(a) * 4.1, Math.sin(a) * 4.1, 0); sp.scale.setScalar(0.9); runeRing.add(sp);
}
const ring1 = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.035, 8, 128), new THREE.MeshBasicMaterial({ color: HDR(2.2, 1.6, 0.6), fog: false })); bigSymbol.add(ring1);
const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.03, 8, 128), new THREE.MeshBasicMaterial({ color: HDR(0.6, 2.0, 2.4), fog: false })); bigSymbol.add(ring2);

// yin-yang "two oceans" swirl disc
const swirlMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uA: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `uniform float uTime; uniform float uA; varying vec2 vUv;
  void main(){ vec2 p=vUv*2.0-1.0; float r=length(p); float a=atan(p.y,p.x);
   float sw=a+r*4.0-uTime*0.9; float side=sin(sw);
   float n=fbm(vec3(p*3.0,uTime*0.2));
   vec3 c1=vec3(0.0,0.9,1.0), c2=vec3(1.0,0.2,0.75);
   vec3 col=mix(c1,c2,smoothstep(-0.25,0.25,side+n*0.6));
   float ring=smoothstep(1.0,0.55,r)*smoothstep(0.05,0.35,r);
   col*= (0.35+0.9*pow(abs(sin(sw*3.0+n*3.0)),6.0))*ring;
   gl_FragColor=vec4(col*1.3, ring*uA); }`
});
const swirl = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), swirlMat); scene.add(swirl);

// ------------------------------------------------------------------ portal (myth)
const portal = new THREE.Group(); scene.add(portal);
const portalRing = new THREE.Mesh(new THREE.TorusGeometry(4, 0.38, 24, 120), GOLD); portal.add(portalRing);
const portalRing2 = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.08, 8, 120), new THREE.MeshBasicMaterial({ color: HDR(2.5, 1.7, 0.5) })); portal.add(portalRing2);
const vortexMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uFlare: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `uniform float uTime; uniform float uFlare; varying vec2 vUv;
  void main(){ vec2 p=vUv*2.0-1.0; float r=length(p); float a=atan(p.y,p.x);
   float n=fbm(vec3(cos(a)*1.5+r*3.0-uTime*0.8, sin(a)*1.5, r*2.0+uTime*0.3));
   float sw=sin(a*5.0+r*14.0-uTime*5.0+n*4.0);
   vec3 col=mix(vec3(0.0,0.85,1.0),vec3(0.65,0.15,1.0),0.5+0.5*sw);
   col=mix(col,vec3(1.0,0.3,0.75),smoothstep(0.35,0.95,r)*0.55);
   col*=0.75*(1.0-r*r)+0.2; col+=vec3(1.0,0.95,0.8)*pow(1.0-r,8.0)*(0.7+uFlare*4.0);
   gl_FragColor=vec4(col*(1.0+uFlare),smoothstep(1.0,0.9,r)); }`
});
const vortex = new THREE.Mesh(new THREE.CircleGeometry(3.85, 96), vortexMat); portal.add(vortex);
const portalStars = new THREE.Group(); portal.add(portalStars);
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 1; i ? starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.25, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }); starGeo.center();
const starGold = new THREE.MeshBasicMaterial({ color: HDR(2.6, 1.8, 0.5) });
for (let i = 0; i < 16; i++) { const st = new THREE.Mesh(starGeo, starGold); const a = i / 16 * Math.PI * 2; st.position.set(Math.cos(a) * 5.6, Math.sin(a) * 5.6, R(-0.5, 0.5)); st.scale.setScalar(R(0.18, 0.32)); st.userData.a = a; portalStars.add(st); }
const columns = new THREE.Group(); scene.add(columns);
const stoneMat = new THREE.MeshPhysicalMaterial({ color: 0x6a7ad8, roughness: 0.8, emissive: 0x1a1050, sheen: 1, sheenColor: new THREE.Color(0x60ffe0) });
for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
  const c = new THREE.Group();
  const h = R(7, 10), x = s * (6.2 + k * 3), z = -10 - k * 4;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, h, 24, 1), stoneMat); shaft.position.y = h / 2; c.add(shaft);
  for (let j = 0; j < 3; j++) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: HDR(0.3, 2.0, 2.2) })); band.rotation.x = Math.PI / 2; band.position.y = 1.5 + j * h / 3.5; c.add(band); }
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.4, 1.7), stoneMat); cap.position.y = h; c.add(cap);
  c.position.set(x, -6, z); c.rotation.z = s * 0.05; columns.add(c);
}
// magic waves (ribbons)
const waves = [];
for (let i = 0; i < 4; i++) { const t = new Tube(60, 6, new THREE.MeshBasicMaterial({ color: i % 2 ? HDR(0.3, 1.8, 2.2) : HDR(1.8, 0.5, 1.8), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(t.mesh); waves.push({ t, ph: R(0, 6), y: R(-3, 5), z: R(-9, -3) }); }
// legend: Aphrodite & Eros (glowing figures) + monster
function glowFigure(col) {
  const g = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: col });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.0, 8, 16), m); g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), m); head.position.y = 0.95; g.add(head);
  const sp = glowSprite(col, 3, 0.35); g.add(sp); g.scale.setScalar(1.3); return g;
}
const aphro = glowFigure(HDR(1.6, 0.45, 1.2)); scene.add(aphro);
const eros = glowFigure(HDR(1.6, 1.15, 0.35)); scene.add(eros);
const monster = new THREE.Group(); scene.add(monster);
const monsterBody = new Tube(60, 12, new THREE.MeshPhysicalMaterial({ color: 0x1a0830, roughness: 0.4, emissive: 0x2a0040, sheen: 1, sheenColor: new THREE.Color(0xff2060) }));
monster.add(monsterBody.mesh);
const mEyes = [glowSprite(HDR(3, 0.3, 0.3), 1.2, 1), glowSprite(HDR(3, 0.3, 0.3), 1.2, 1)]; mEyes.forEach(e => monster.add(e));
const transformBurst = makeStars(160, 0.1, 2.5, 0.1, 0.3); scene.add(transformBurst);

// ------------------------------------------------------------------ dream world bits
function makeCloud(s, tint = 0xffffff) {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 1, emissive: 0x9a6ab8, emissiveIntensity: 0.45 });
  [[-0.9, 0, 0.7], [0, 0.35, 1.0], [0.95, 0.05, 0.75], [0.35, -0.2, 0.7], [-0.4, -0.2, 0.65]].forEach(([x, y, r]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), m); b.position.set(x, y, R(-0.2, 0.2)); g.add(b); });
  g.scale.setScalar(s); return g;
}
const planetMat = (c1, c2) => new THREE.ShaderMaterial({
  uniforms: { c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } }, vertexShader: FRESNEL_VS,
  fragmentShader: NOISE + `uniform vec3 c1,c2; varying vec3 vN; varying vec3 vV; varying vec3 vP;
  void main(){ float b=sin(vP.y*7.0+fbm(vP*2.0)*4.0); vec3 col=mix(c1,c2,0.5+0.5*b);
   float l=0.35+0.75*max(dot(vN,normalize(vec3(0.5,0.6,0.7))),0.0); float f=pow(clamp(1.0-abs(dot(vN,vV)),0.0,1.0),3.0);
   gl_FragColor=vec4(col*l+vec3(0.5,1.0,1.0)*f*1.4,1.0); }`
});
function makePlanet(r, c1, c2, ring) {
  const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 40, 24), planetMat(c1, c2)));
  if (ring) { const rg = new THREE.Mesh(new THREE.TorusGeometry(r * 1.7, r * 0.08, 6, 64), new THREE.MeshBasicMaterial({ color: HDR(1.6, 1.3, 0.6), transparent: true, opacity: 0.85 })); rg.rotation.x = Math.PI / 2.3; rg.scale.z = 0.3; g.add(rg); }
  return g;
}
const dream = new THREE.Group(); scene.add(dream);
const dreamClouds = [], dreamPlanets = [];
for (let i = 0; i < 9; i++) { const c = makeCloud(R(0.6, 1.4), [0xffffff, 0xffd6f4, 0xd6f6ff][i % 3]); c.position.set(R(-10, 10), R(-5, 6), R(-18, -7)); dream.add(c); dreamClouds.push(c); }
const bigPlanets = [makePlanet(2.2, 0xff4fc8, 0x7a3cff, true), makePlanet(1.3, 0x18e8ff, 0x1a4cff, false), makePlanet(0.9, 0xffc44a, 0xff6a3a, true)];
bigPlanets[0].position.set(-6, 5, -16); bigPlanets[1].position.set(6.5, 2.5, -13); bigPlanets[2].position.set(4, -2.5, -9);
bigPlanets.forEach(p => dream.add(p));
// coral castle
const castle = new THREE.Group(); scene.add(castle);
const towerMats = [new THREE.MeshPhysicalMaterial({ color: 0xff7ad0, roughness: 0.4, emissive: 0x5a0a50, sheen: 1, sheenColor: new THREE.Color(0x60ffff) }), new THREE.MeshPhysicalMaterial({ color: 0x3ae0ff, roughness: 0.4, emissive: 0x0a3a5a, sheen: 1, sheenColor: new THREE.Color(0xff80ff) })];
[[0, 7, 1.2], [-2.2, 5, 0.9], [2.3, 5.5, 0.95], [-3.8, 3.4, 0.7], [3.9, 3.8, 0.7], [1.1, 9, 0.6]].forEach(([x, h, r], i) => {
  const m = towerMats[i % 2];
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, h, 28), m); t.position.set(x, h / 2, 0); castle.add(t);
  const sp = new THREE.Mesh(new THREE.ConeGeometry(r * 1.2, r * 2.6, 28), towerMats[(i + 1) % 2]); sp.position.set(x, h + r * 1.3, 0); castle.add(sp);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 16, 12), new THREE.MeshBasicMaterial({ color: HDR(2.5, 2.0, 0.6) })); orb.position.set(x, h + r * 2.75, 0); castle.add(orb);
  for (let w = 0; w < 3; w++) { const win = new THREE.Mesh(new THREE.CircleGeometry(r * 0.22, 16), new THREE.MeshBasicMaterial({ color: HDR(2.4, 2.0, 0.8) })); win.position.set(x, h * (0.3 + w * 0.22), r * 0.95); castle.add(win); }
});
const coralMats = [HDR(2.2, 0.4, 1.4), HDR(0.3, 2.0, 2.2), HDR(1.6, 0.5, 2.4), HDR(2.4, 1.6, 0.4)].map(c => new THREE.MeshBasicMaterial({ color: c }));
for (let i = 0; i < 18; i++) {
  const x = R(-12, 12), z = R(-6, 6), h = R(1.5, 3.5);
  const pts = [V(x, 0, z), V(x + R(-0.5, 0.5), h * 0.4, z), V(x + R(-0.8, 0.8), h * 0.75, z + R(-0.3, 0.3)), V(x + R(-1, 1), h, z)];
  castle.add(staticTube(pts, R(0.08, 0.16), coralMats[i % 4], 20));
  const tip = glowSprite(coralMats[i % 4].color, 0.8, 0.8); tip.position.copy(pts[3]); castle.add(tip);
}
// water swirl around spirit ("su grubu")
const waterSwirl = new Tube(90, 8, new THREE.MeshPhysicalMaterial({ color: 0x40f0ff, transparent: true, opacity: 0.55, roughness: 0.05, transmission: 0, emissive: 0x0a6a9a, emissiveIntensity: 1.2, depthWrite: false }));
scene.add(waterSwirl.mesh);
// things popping out of the head
const popItems = [];
const popPlanetCols = [[0xff4fc8, 0xffd04a], [0x18e8ff, 0x8a4dff], [0xffc44a, 0xff4fa0], [0x50ffb0, 0x1a6cff]];
for (let i = 0; i < 16; i++) {
  let m;
  const kind = i % 3;
  if (kind === 0) m = makePlanet(0.35, ...popPlanetCols[i % 4], i % 2 === 0);
  else if (kind === 1) { m = new THREE.Mesh(starGeo, starGold); m.scale.setScalar(0.35); }
  else m = makeCloud(0.32, 0xffffff);
  scene.add(m);
  popItems.push({ m, t0: 2.2 + i * 0.13 + R(0, 0.05), ang: R(-1.3, 1.3), sp: R(2.0, 3.6), spin: R(-3, 3), kind, base: kind === 0 ? 1 : 0.32 });
}
// jellyfish
const jellyMat = (c) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(c) }, uTime: { value: 0 } },
  vertexShader: FRESNEL_VS,
  fragmentShader: `uniform vec3 uC; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
  void main(){ float f=clamp(1.0-abs(dot(vN,vV)),0.0,1.0); float st=0.5+0.5*sin(atan(vP.z,vP.x)*8.0);
   vec3 col=uC*(0.25+1.6*pow(f,2.0))+uC*st*0.35*(1.0-vP.y)+vec3(1.0)*pow(f,6.0);
   gl_FragColor=vec4(col*1.3,0.35+0.6*f); }`
});
class Jelly {
  constructor(c, s, face = false) {
    this.g = new THREE.Group(); this.c = c; this.s = s; this.ph = R(0, 6);
    this.bell = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), jellyMat(c)); this.g.add(this.bell);
    this.glow = glowSprite(new THREE.Color(c).multiplyScalar(1.2), 3.2, 0.7); this.g.add(this.glow);
    this.tent = [];
    for (let i = 0; i < 7; i++) { const t = new Tube(24, 5, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.8), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); this.g.add(t.mesh); this.tent.push({ t, a: i / 7 * Math.PI * 2 }); }
    if (face) {
      for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshBasicMaterial({ color: 0x14062a })); e.position.set(sd * 0.3, 0.35, 0.88); this.g.add(e); }
      this.faceEyes = this.g.children.slice(-2);
    }
    this.g.scale.setScalar(s);
  }
  update(t) {
    const p = 1 + 0.12 * Math.sin(t * 4 + this.ph);
    this.bell.scale.set(p, 0.95 / p, p); this.bell.material.uniforms.uTime.value = t;
    for (const tt of this.tent) {
      const pts = tt.t.pts, n = pts.length - 1;
      for (let i = 0; i <= n; i++) { const s = i / n; pts[i].set(Math.cos(tt.a) * 0.6 * p * (1 - s * 0.4) + 0.2 * Math.sin(t * 3 + s * 6 + tt.a) * s, -0.05 - 2.2 * s, Math.sin(tt.a) * 0.6 * p * (1 - s * 0.4) + 0.2 * Math.cos(t * 2.6 + s * 5 + tt.a) * s); }
      tt.t.update(u => 0.05 * (1 - u) + 0.01);
    }
  }
}
const jellies = [new Jelly(0xff4fd0, 1.0), new Jelly(0x30e8ff, 0.8), new Jelly(0xb060ff, 1.2), new Jelly(0xffd040, 0.7)];
jellies.forEach(j => scene.add(j.g));
const tinyJelly = new Jelly(0x60f0ff, 0.42, true); scene.add(tinyJelly.g);

// ------------------------------------------------------------------ comedy: chat bubble + meteor
const bubbleTex = canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w, h);
  const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#ffffff'); grd.addColorStop(1, '#ffd6f2');
  g.fillStyle = grd; g.beginPath(); g.roundRect(40, 40, w - 80, h - 160, 110); g.fill();
  g.beginPath(); g.moveTo(170, h - 130); g.lineTo(120, h - 30); g.lineTo(290, h - 125); g.fill();
  g.lineWidth = 14; g.strokeStyle = '#b06cff'; g.beginPath(); g.roundRect(40, 40, w - 80, h - 160, 110); g.stroke();
  g.font = '800 210px Baloo'; g.fillStyle = '#3a1070'; g.textBaseline = 'middle'; g.fillText('Tamam', 150, 205);
});
const chat = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshBasicMaterial({ map: bubbleTex, transparent: true, depthWrite: false, fog: false }));
scene.add(chat);
const dot = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0x240a40, roughness: 0.2, clearcoat: 1, emissive: 0x000000 }));
scene.add(dot);
const meteorMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } }, vertexShader: FRESNEL_VS,
  fragmentShader: NOISE + `uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
  void main(){ float n=fbm(vP*2.5+vec3(0.0,uTime*1.5,0.0)); float f=pow(clamp(1.0-abs(dot(vN,vV)),0.0,1.0),2.0);
   vec3 col=mix(vec3(0.5,0.05,0.6),vec3(3.0,0.9,0.3),smoothstep(-0.2,0.4,n)); col+=vec3(3.0,1.2,2.2)*f;
   gl_FragColor=vec4(col,1.0); }`
});
const meteor = new THREE.Group(); scene.add(meteor);
const meteorCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), meteorMat); meteor.add(meteorCore);
const meteorGlow = glowSprite(HDR(2.5, 0.8, 0.6), 7, 0.9); meteor.add(meteorGlow);
const trailMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `uniform float uTime; varying vec2 vUv; void main(){ float n=fbm(vec3(vUv.x*6.0,vUv.y*3.0-uTime*4.0,0.0));
   float a=pow(vUv.y,1.5)*(0.6+0.6*n); vec3 col=mix(vec3(1.0,0.2,0.8),vec3(3.0,1.5,0.4),vUv.y); gl_FragColor=vec4(col*a*1.6,a); }`
});
const meteorTrail = new THREE.Mesh(new THREE.ConeGeometry(1.1, 9, 32, 1, true), trailMat); meteorTrail.position.y = 4.4; meteor.add(meteorTrail);
const shock = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 8, 96), new THREE.MeshBasicMaterial({ color: HDR(2.5, 1.5, 2.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
shock.rotation.x = Math.PI / 2; scene.add(shock);
const debris = makeStars(220, 0.2, 1.0, 0.15, 0.4); scene.add(debris);

// ------------------------------------------------------------------ ending: strange fish in a dream bubble + rainbow
const odd = new THREE.Group(); scene.add(odd);
const oddBody = new THREE.Mesh(new THREE.SphereGeometry(0.75, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xc8ff3c, roughness: 0.3, clearcoat: 1, emissive: 0x3a6a00, emissiveIntensity: 0.6 }));
oddBody.scale.set(1.1, 0.95, 0.9); odd.add(oddBody);
for (let i = 0; i < 7; i++) { const sp = new THREE.Mesh(new THREE.SphereGeometry(R(0.07, 0.13), 12, 8), new THREE.MeshBasicMaterial({ color: HDR(1.6, 0.4, 1.0) })); const d = V(R(-1, 1), R(-0.2, 1), R(-1, 0.3)).normalize().multiplyScalar(0.74); sp.position.set(d.x * 1.1, d.y * 0.95, d.z * 0.9); odd.add(sp); }
const oddEyes = [];
[[-0.28, 0.2, 0.36], [0.33, 0.24, 0.18]].forEach(([x, y, r], i) => {
  const e = new THREE.Group(); e.position.set(x, y, 0.6); odd.add(e);
  e.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0xffffff, clearcoat: 1, roughness: 0.1 })));
  const p = new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 16, 12), new THREE.MeshBasicMaterial({ color: 0x14062a })); p.position.set(i ? -r * 0.3 : r * 0.35, i ? r * 0.3 : -r * 0.2, r * 0.6); e.add(p);
  oddEyes.push(e);
});
const oddLips = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.05, 10, 24), new THREE.MeshPhysicalMaterial({ color: 0xff4f8f, clearcoat: 1 })); oddLips.position.set(0.05, -0.25, 0.68); odd.add(oddLips);
const oddTailG = finGeometry(0.7, 0.7, 3); oddTailG.rotateY(Math.PI / 2);
const oddTail = new THREE.Mesh(oddTailG, finMaterial(0xff9fdf, 0xff3fbf)); oddTail.position.set(0, 0, -0.7); oddTail.rotation.y = Math.PI / 2.2; odd.add(oddTail);
const antenna = staticTube([V(0, 0.7, 0.1), V(0.1, 1.15, 0.25), V(0.35, 1.3, 0.5), V(0.45, 1.15, 0.7)], 0.03, new THREE.MeshStandardMaterial({ color: 0x8acf20 }), 20); odd.add(antenna);
const lure = glowSprite(HDR(2.5, 2.2, 0.6), 0.9, 1); lure.position.set(0.45, 1.13, 0.72); odd.add(lure);
const lureBall = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), new THREE.MeshBasicMaterial({ color: HDR(3, 2.6, 0.8) })); lureBall.position.copy(lure.position); odd.add(lureBall);
const dreamBubbleMat = bubbleMat.clone();
const dreamBubble = new THREE.Mesh(new THREE.SphereGeometry(1.55, 48, 32), dreamBubbleMat); odd.add(dreamBubble);
const rainbow = new THREE.Group(); scene.add(rainbow);
const RB = [[2.6, 0.4, 0.5], [2.6, 1.2, 0.3], [2.6, 2.4, 0.4], [0.5, 2.6, 0.6], [0.3, 1.6, 2.8], [0.6, 0.4, 2.8], [1.8, 0.4, 2.6]];
const rbRings = RB.map((c, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 128), new THREE.MeshBasicMaterial({ color: HDR(...c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); rainbow.add(m); return m; });
const rbArcs = RB.map((c, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(7.5 - i * 0.42, 0.22, 10, 128, Math.PI), new THREE.MeshBasicMaterial({ color: HDR(c[0] * 0.8, c[1] * 0.8, c[2] * 0.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); rainbow.add(m); return m; });
const confetti = makeStars(400, 0.1, 1.0, 0.15, 0.4); scene.add(confetti);
const confettiDirs = []; { const a = confetti.geometry.attributes.position; for (let i = 0; i < a.count; i++) confettiDirs.push(V(a.getX(i), a.getY(i), a.getZ(i)).normalize().multiplyScalar(R(4, 13))); }
const debrisDirs = []; { const a = debris.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const d = V(a.getX(i), Math.abs(a.getY(i)) + 0.3, a.getZ(i)).normalize().multiplyScalar(R(3, 11)); debrisDirs.push(d); } }
const burstDirs = []; { const a = transformBurst.geometry.attributes.position; for (let i = 0; i < a.count; i++) burstDirs.push(V(a.getX(i), a.getY(i), a.getZ(i)).normalize().multiplyScalar(R(1.5, 5))); }
function explode(points, dirs, center, t, grav = 0) {
  const a = points.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) { const d = dirs[i]; const k = easeOut(t / 1.4) * 1.4; a.setXYZ(i, center.x + d.x * k, center.y + d.y * k - grav * t * t, center.z + d.z * k); }
  a.needsUpdate = true;
}

// ------------------------------------------------------------------ data
let LIP = null;
const blinkTimes = [1.9, 3.9, 6.2, 8.6, 10.4, 12.3, 14.2, 17.1, 22.4, 24.0, 26.5];
function blinkAt(t) { let b = 0; for (const bt of blinkTimes) b = Math.max(b, pulse(t, bt, 0.09)); return b; }
function lip(t) { const f = clamp(Math.round(t * FPS), 0, LIP.open.length - 1); return { open: LIP.open[f], round: LIP.round[f] }; }
function speaking(t) { let s = 0; for (const l of LIP.lines) s = Math.max(s, clamp((t - l.start + 0.1) / 0.2) * clamp((l.end + 0.15 - t) / 0.2)); return s; }

const ALL = [bigSymbol, swirl, portal, columns, aphro, eros, monster, transformBurst, dream, castle, waterSwirl.mesh, chat, dot, meteor, shock, debris, odd, rainbow, confetti, tinyJelly.g, ...jellies.map(j => j.g), ...popItems.map(p => p.m), ...waves.map(w => w.t.mesh), fishA, fishB, seabed, spirit.root];
function show(list) { for (const o of ALL) o.visible = list.includes(o); }

const camPos = V(), camTgt = V();
function defaultExpr(t) {
  const L = lip(t), sp = speaking(t);
  return { open: L.open, round: L.round, smile: 0.35, blink: blinkAt(t), lid: 0, eyeScale: 1, pupil: 0.36, lookX: 0, lookY: 0, browY: 0, browTilt: 0, yaw: 0, pitch: 0, roll: 0, lean: 0, wind: 0, sp, irisGlow: 1, tiara: 0.8 };
}
function idleArms(t, sp) {
  const HT = spirit.handTargets, g = sp * 0.35;
  HT.l.set(-0.98 + 0.05 * Math.sin(t * 1.3), -2.75 + 0.08 * Math.sin(t * 1.7), 0.35);
  HT.le.set(-1.15, -2.1, -0.1);
  HT.r.set(0.98 + 0.12 * g * Math.sin(t * 3), -2.75 + g * (0.9 + 0.25 * Math.sin(t * 4.1)), 0.35 + g * 0.6);
  HT.re.set(1.2, -2.1 + g * 0.3, -0.05);
}

// ------------------------------------------------------------------ SCENES
function scene1(u, t) {   // HOOK 0–4.6
  setSky(PAL.hook);
  show([bigSymbol, fishA, fishB, spirit.root, ...jellies.slice(0, 2).map(j => j.g)]);
  // giant symbol slams in
  const k = back(u / 0.45);
  bigSymbol.position.set(0, 2.6, -15); bigSymbol.scale.setScalar(Math.max(0.001, k * 1.35));
  bigSymbol.rotation.set(0.1 * Math.sin(u * 0.8), 0.25 * Math.sin(u * 0.6), 0);
  runeRing.rotation.z = u * 0.4; ring1.rotation.z = -u * 0.3; symHalo.material.opacity = 0.25 + 0.1 * Math.sin(u * 3);
  // camera: fast push + drift
  const push = easeOut(u / 1.2);
  camPos.set(0.6 * Math.sin(u * 0.5), lerp(-0.4, -0.9, push), lerp(15, 9.2, push));
  camTgt.set(0, lerp(0.5, -1.0, push), 0);
  // two fish spiral around the camera then orbit the symbol
  const fpath = (ph) => (tt) => {
    const s = clamp(tt / 2.4);
    const a = tt * 3.2 + ph, R1 = lerp(1.8, 6.2, ease(s));
    const cz = lerp(9.5, -13, ease(s));
    return V(Math.cos(a) * R1, 1.0 + Math.sin(a) * R1 * 0.75 + lerp(-1, 1.6, s), cz);
  };
  fishA.visible = fishB.visible = true;
  placeFish(fishA, fpath(0), u, 1.0); placeFish(fishB, fpath(Math.PI), u, 1.0);
  // spirit swoops in
  const e = easeOut((u - 0.12) / 0.75);
  spirit.root.position.set(lerp(5.5, 0, e) + 0.12 * Math.sin(u * 1.4), lerp(-9, -0.35, e) + 0.12 * Math.sin(u * 2.1), lerp(2, 0, e));
  spirit.root.rotation.set(0, lerp(-0.9, 0, e) + 0.06 * Math.sin(u * 0.9), lerp(-0.6, 0, e));
  const P = defaultExpr(t);
  P.eyeScale = 1 + 0.08 * pulse(u, 1.0, 0.4);
  P.browY = 0.06 * Math.sin(u * 2) + (u > 3.6 ? 0.08 : 0); P.browTilt = u > 3.2 ? 0.18 : 0;
  P.roll = 0.12 * Math.sin(u * 1.1) + (u > 3.2 ? 0.14 : 0); P.yaw = 0.08 * Math.sin(u * 0.7);
  P.wind = 1 - e;
  spirit.update(t, P);
  idleArms(t, P.sp);
  const HT = spirit.handTargets;
  if (u < 0.9) { HT.l.set(-1.3, -1.9, -0.9); HT.r.set(1.3, -1.9, -0.9); }
  else if (u > 2.6) { const g = ease((u - 2.6) / 0.4); HT.r.lerp(V(0.85, -1.45, 1.25), g); HT.re.set(1.35, -2.0, 0.4); }
  jellies[0].g.position.set(-3.6, 1.8 + 0.3 * Math.sin(u), -4); jellies[1].g.position.set(3.8, -1.5 + 0.3 * Math.sin(u + 1), -3);
}

function scene2(u, t) {   // MYTH 4.6–11.0
  setSky(PAL.myth);
  show([portal, columns, spirit.root, aphro, eros, monster, transformBurst, fishA, fishB, seabed, ...waves.map(w => w.t.mesh)]);
  seabed.position.y = -6;
  portal.position.set(0, 3.0, -11); portal.rotation.set(0, 0, u * 0.05);
  vortexMat.uniforms.uTime.value = t; vortexMat.uniforms.uFlare.value = pulse(u, 6.1, 0.4) * 1.5 + 0.2 * pulse(u, 5.1, 0.3);
  portalStars.children.forEach((s, i) => { const a = s.userData.a + u * 0.25; s.position.x = Math.cos(a) * 5.6; s.position.y = Math.sin(a) * 5.6; s.rotation.z = u * 2 + i; });
  portalRing2.rotation.z = -u * 0.6;
  waves.forEach((w, i) => { const pts = w.t.pts; for (let j = 0; j < pts.length; j++) { const s = j / (pts.length - 1); pts[j].set(lerp(-14, 14, s), w.y + 0.8 * Math.sin(s * 9 + u * 2.2 + w.ph), w.z + 0.6 * Math.cos(s * 6 + u * 1.7)); } w.t.update(uu => 0.07 * Math.sin(uu * Math.PI) + 0.01); });
  // camera dolly toward the portal
  const d = ease(u / 6.4);
  camPos.set(lerp(0.8, 0.2, d) + 0.2 * Math.sin(u * 0.7), lerp(-0.5, 0.3, d), lerp(12.0, 9.6, d) - easeIn((u - 5.6) / 0.8) * 7);
  camTgt.set(lerp(-0.2, 0, d), lerp(-0.6, 0.5, d), -4);
  // spirit lower-left foreground
  spirit.root.position.set(-0.95 + 0.1 * Math.sin(u * 1.2), -0.9 + 0.15 * Math.sin(u * 1.9), 1.2);
  spirit.root.rotation.set(0, 0.3 + 0.05 * Math.sin(u), 0);
  const P = defaultExpr(t);
  const lookBack = ease((u - 1.6) / 0.4) * (1 - ease((u - 3.0) / 0.4)) + ease((u - 4.9) / 0.3) * (1 - ease((u - 5.9) / 0.3));
  P.yaw = -0.25 + 0.55 * lookBack * 0; P.lookX = 0.6 * lookBack; P.lookY = 0.5 * lookBack; P.pitch = -0.15 * lookBack;
  P.yaw = lerp(-0.22, 0.25, lookBack); P.roll = 0.05 * Math.sin(u * 1.3);
  P.browY = u > 3.6 && u < 5 ? 0.07 : 0; P.eyeScale = 1 + 0.08 * pulse(u, 4.2, 0.5) + 0.1 * pulse(u, 5.2, 0.4);
  spirit.update(t, P);
  idleArms(t, P.sp);
  const HT = spirit.handTargets;
  if (u < 1.7) { const g = ease(u / 0.4) * (1 - ease((u - 1.4) / 0.3)); HT.r.lerp(V(0.25, -1.75, 0.75), g); HT.re.lerp(V(0.95, -2.2, 0.6), g); }
  if (u > 1.7 && u < 5) { const g = ease((u - 1.7) / 0.4) * (1 - ease((u - 4.6) / 0.4)); HT.r.lerp(V(1.6, -1.2, 0.2), g); HT.re.lerp(V(1.3, -1.7, -0.2), g); }
  // legend: two figures flee, monster chases, transformation into fish
  const vis = clamp((u - 1.7) / 0.3);
  const fx = lerp(3.6, -2.4, ease((u - 1.7) / 3.4));
  const fig = (o, dy, ph) => { o.position.set(fx + dy * 0.3, 3.4 + dy + 0.3 * Math.sin(u * 4 + ph), -6.5); o.rotation.z = 0.6 + 0.15 * Math.sin(u * 6 + ph); o.scale.setScalar(Math.max(0.001, 1.3 * vis * (1 - ease((u - 5.0) / 0.2)))); };
  fig(aphro, 0.7, 0); fig(eros, -0.6, 1.5);
  aphro.visible = eros.visible = u > 1.6 && u < 5.25;
  // monster serpent
  monster.visible = u > 3.2 && u < 6.2;
  const mx = lerp(9, fx + 2.2, ease((u - 3.2) / 1.8)) + 8 * easeIn((u - 5.1) / 1.0);
  const mpts = monsterBody.pts;
  for (let i = 0; i < mpts.length; i++) { const s = i / (mpts.length - 1); mpts[i].set(mx + s * 9, 3.2 + 1.2 * Math.sin(s * 7 - u * 5) * (0.3 + s), -8.5 + 1.5 * Math.cos(s * 4 - u * 3)); }
  monsterBody.update(s => 0.9 * Math.pow(1 - s, 0.5) * (0.4 + 0.6 * Math.sin(Math.min(1, s * 6) * Math.PI / 2)) + 0.05);
  mEyes[0].position.set(mpts[1].x - 0.3, mpts[1].y + 0.35, mpts[1].z + 0.6); mEyes[1].position.set(mpts[1].x - 0.3, mpts[1].y + 0.35, mpts[1].z - 0.6);
  // transformation flash
  const tb = u - 5.05;
  transformBurst.visible = tb > 0 && tb < 1.2;
  if (transformBurst.visible) explode(transformBurst, burstDirs, V(fx, 3.4, -6.5), tb);
  transformBurst.material.uniforms.uTime.value = t;
  // fish dive into the portal
  const fv = u > 5.05;
  fishA.visible = fishB.visible = fv;
  const fp = (ph) => (tt) => { const s = clamp((tt - 5.05) / 1.35); const a = tt * 6 + ph; const r = lerp(1.0, 0.3, s); return V(lerp(fx, 0, ease(s)) + Math.cos(a) * r, lerp(3.4, 3.0, s) + Math.sin(a) * r, lerp(-6.5, -12.5, easeIn(s))); };
  if (fv) { const sc = back((u - 5.05) / 0.35) * 0.8; placeFish(fishA, fp(0), u, sc); placeFish(fishB, fp(Math.PI), u, sc); }
  else { fishA.userData.trail.visible = fishB.userData.trail.visible = false; }
}

function scene3(u, t) {   // PERSONALITY 11.0–15.6
  setSky(PAL.dream);
  show([dream, castle, spirit.root, waterSwirl.mesh, seabed, ...jellies.map(j => j.g), ...popItems.map(p => p.m)]);
  seabed.position.y = -9; castle.position.set(2, -9, -22); castle.scale.setScalar(1.4);
  dream.rotation.y = u * 0.03;
  dreamClouds.forEach((c, i) => { c.position.x += 0; c.rotation.y = u * 0.1 + i; });
  bigPlanets.forEach((p, i) => p.rotation.y = u * (0.3 + i * 0.1));
  // orbiting camera
  const a = lerp(0.45, -0.35, ease(u / 4.6));
  const dist = 9.4;
  camPos.set(Math.sin(a) * dist, -0.4 + 0.3 * Math.sin(u * 0.8), Math.cos(a) * dist);
  camTgt.set(0, -1.1, 0);
  spirit.root.position.set(0, -0.4 + 0.3 * Math.sin(u * 1.4), 0);
  spirit.root.rotation.set(0.08 * Math.sin(u), a * 0.8 + 0.1 * Math.sin(u * 0.7), 0.14 * Math.sin(u * 0.9));
  const P = defaultExpr(t);
  P.smile = 0.6; P.lid = u < 1.2 ? 0.25 : 0; P.roll = 0.1 * Math.sin(u * 1.2);
  P.irisGlow = 1 + 0.9 * pulse(u, 1.9, 0.7); P.tiara = 0.8 + 2.0 * pulse(u, 1.9, 0.7);
  if (u > 2.4) { P.eyeScale = 1 + 0.12 * ease((u - 3.2) / 0.3); P.browY = 0.08 * ease((u - 3.2) / 0.3); }
  P.wind = 0.3;
  spirit.update(t, P);
  idleArms(t, P.sp);
  const HT = spirit.handTargets;
  if (u < 1.3) { const g = ease(u / 0.3) * (1 - ease((u - 1.1) / 0.3)); HT.l.lerp(V(-1.6, -1.6, 0.4), g); HT.r.lerp(V(1.6, -1.6, 0.4), g); }
  if (u > 1.3 && u < 2.5) { const g = ease((u - 1.3) / 0.3) * (1 - ease((u - 2.3) / 0.3)); HT.r.lerp(V(0.5, -0.4, 1.0), g); HT.re.lerp(V(1.2, -1.4, 0.6), g); }
  if (u > 3.4) { const g = ease((u - 3.4) / 0.3); HT.l.lerp(V(-0.9, -0.7, 0.9), g); HT.r.lerp(V(0.9, -0.7, 0.9), g); HT.le.lerp(V(-1.4, -1.6, 0.4), g); HT.re.lerp(V(1.4, -1.6, 0.4), g); }
  // water swirl spiral
  const ws = ease(u / 0.6) * (1 - ease((u - 2.6) / 0.6) * 0.6);
  const wp = waterSwirl.pts;
  for (let i = 0; i < wp.length; i++) { const s = i / (wp.length - 1); const ang = s * Math.PI * 6 + u * 3; const r = 2.2 + 0.3 * Math.sin(s * 9 + u * 4); wp[i].set(Math.cos(ang) * r, -5 + s * 6.5 + 0.2 * Math.sin(u * 2), Math.sin(ang) * r); }
  waterSwirl.update(s => 0.14 * Math.sin(s * Math.PI) * ws + 0.002);
  waterSwirl.mesh.position.copy(spirit.root.position);
  // jellies drift
  jellies.forEach((j, i) => { j.g.position.set([-4.5, 4.8, -6, 5.5][i], [1.5, -0.5, -2, 3.5][i] + 0.4 * Math.sin(u + i), [-3, -4, -9, -10][i]); j.update(t); });
  // dreams pop out of the head
  const head = V(0, 0.9, 0).applyMatrix4(spirit.root.matrixWorld);
  for (const p of popItems) {
    const a2 = u - p.t0;
    p.m.visible = a2 > 0;
    if (a2 <= 0) continue;
    const dir = V(Math.sin(p.ang), Math.cos(p.ang), 0.25 * Math.sin(p.ang * 3));
    const d = p.sp * a2;
    p.m.position.copy(head).addScaledVector(dir, d).add(V(0, -0.2 * a2 * a2 + 0.6 * a2, 0));
    const sc = back(a2 / 0.4) * p.base * (1 + a2 * 0.25);
    p.m.scale.setScalar(Math.max(0.001, sc)); p.m.rotation.set(a2 * p.spin * 0.3, a2 * p.spin, a2 * p.spin * 0.5);
  }
}

function scene4(u, t) {   // COMEDY 15.6–21.6
  setSky(PAL.comedy);
  show([spirit.root, seabed, castle, chat, dot, meteor, shock, debris, tinyJelly.g, ...jellies.slice(2, 4).map(j => j.g)]);
  seabed.position.y = -5.2; castle.position.set(-4, -5.2, -24); castle.scale.setScalar(1.1);
  const impact = 3.75;
  // camera
  let cp, ct;
  const read = ease((u - 0.9) / 0.5) * (1 - ease((u - 1.7) / 0.35));
  const up = ease((u - 1.75) / 0.4) * (1 - ease((u - 2.35) / 0.4));
  cp = V(0.5, -0.4, 9.4); ct = V(0.3, -1.0, 0);
  cp.lerp(V(1.5, 0.75, 5.6), read); ct.lerp(V(1.7, 1.05, 0.9), read);
  cp.lerp(V(0.8, 0.2, 9), up); ct.lerp(V(1.5, 5.5, -2), up);
  const wide = ease((u - 2.3) / 0.5);
  cp.lerp(V(0.2, -0.6, 10.5), wide); ct.lerp(V(0.6, -0.4, -2), wide);
  const sh = Math.exp(-Math.max(0, u - impact) * 3) * (u > impact ? 0.45 : 0);
  cp.x += sh * Math.sin(u * 63); cp.y += sh * Math.cos(u * 51);
  camPos.copy(cp); camTgt.copy(ct);
  // chat bubble pops near the spirit
  chat.position.set(1.4, 1.25, 0.9); chat.scale.setScalar(Math.max(0.001, back(u / 0.3) * 0.8 * (1 - ease((u - 2.6) / 0.3))));
  chat.visible = u < 2.95; chat.lookAt(camPos.x, chat.position.y, camPos.z);
  // the full stop: pulses, launches, comes back as a meteor
  const dotHome = V(2.17, 1.21, 0.97);
  let dpos = dotHome.clone(), dsc = 0.085 * (1 + 0.25 * pulse(u, 1.3, 0.2) + 0.25 * pulse(u, 1.55, 0.15));
  dot.material.emissive.setRGB(0.6 * (pulse(u, 1.3, 0.2) + pulse(u, 1.55, 0.15)), 0, 0.2 * pulse(u, 1.3, 0.2));
  if (u > 1.75) { const k = easeIn((u - 1.75) / 0.5); dpos.add(V(0.4 * k, 9 * k, -2 * k)); dsc *= 1 + k * 2; }
  dot.position.copy(dpos); dot.scale.setScalar(dsc); dot.visible = u < 2.3;
  meteor.visible = u > 2.15 && u < impact;
  const mk = clamp((u - 2.15) / (impact - 2.15));
  const mStart = V(-3.5, 10, -12), mEnd = V(2.0, -5.2, -10);
  meteor.position.lerpVectors(mStart, mEnd, easeIn(mk) * 0.85 + mk * 0.15);
  meteor.scale.setScalar(lerp(0.5, 2.6, mk));
  const vel = V().subVectors(mEnd, mStart).normalize();
  meteor.quaternion.setFromUnitVectors(V(0, -1, 0), vel);
  meteorCore.rotation.set(u * 2, u * 3, 0); meteorMat.uniforms.uTime.value = t; trailMat.uniforms.uTime.value = t;
  // impact
  const ia = u - impact;
  shock.visible = ia > 0 && ia < 1.5; debris.visible = ia > 0 && ia < 1.8;
  if (ia > 0) {
    shock.position.set(mEnd.x, mEnd.y + 0.2, mEnd.z); shock.scale.setScalar(1 + easeOut(ia / 1.3) * 16); shock.material.opacity = 1 - ia / 1.5;
    explode(debris, debrisDirs, mEnd, ia, 4); debris.material.uniforms.uTime.value = t;
  }
  // the spirit: reads, panics, hides behind a tiny jellyfish
  const P = defaultExpr(t);
  const panic = ease((u - 2.25) / 0.25);
  const hide = ease((u - 2.85) / 0.35);
  const tremble = panic * (0.06 + 0.12 * Math.exp(-Math.max(0, ia) * 2) * (ia > 0 ? 1 : 0));
  spirit.root.position.set(lerp(-0.2, 0.25, hide) + tremble * Math.sin(u * 70), lerp(-0.5, -1.25, hide) + 0.1 * Math.sin(u * 1.6) + (ia > 0 ? 0.35 * Math.exp(-ia * 5) * Math.abs(Math.sin(ia * 18)) : 0), lerp(0, -0.4, hide));
  spirit.root.rotation.set(0, lerp(0.15, -0.05, hide), tremble * 0.5 * Math.sin(u * 53));
  P.lookX = lerp(0.65, 0, panic) - 0.5 * hide * (u > 4.4 ? 0 : 1); P.lookY = lerp(0.45 * (u > 0.4 ? 1 : 0), 0.9, up) * (1 - panic) + panic * 0.6 * (1 - hide);
  P.eyeScale = 1 + 0.28 * panic; P.pupil = lerp(0.36, 0.17, panic); P.browY = 0.16 * panic; P.browTilt = 0.32 * panic;
  P.smile = lerp(0.3, -0.8, panic); P.pitch = -0.12 * up - 0.1 * panic * (1 - hide); P.roll = 0.08 * Math.sin(u * 1.4) * (1 - panic);
  P.mouthW = 1 + 0.2 * panic;
  P.wind = panic * 0.6;
  if (u > 4.6) { P.lookX = 0.7 * Math.sin((u - 4.6) * 3); P.eyeScale = 1.18; }
  spirit.update(t, P);
  idleArms(t, P.sp);
  const HT = spirit.handTargets;
  if (panic > 0) {
    const fl = Math.sin(u * 26) * 0.25 * (1 - hide);
    HT.l.lerp(V(-1.5, -0.3 + fl, 0.6), panic * (1 - hide)); HT.r.lerp(V(1.5, -0.3 - fl, 0.6), panic * (1 - hide));
    HT.le.lerp(V(-1.6, -1.6, 0.1), panic); HT.re.lerp(V(1.6, -1.6, 0.1), panic);
    HT.l.lerp(V(-0.4, -1.9, 1.55), hide); HT.r.lerp(V(0.4, -1.9, 1.55), hide);
  }
  // tiny jellyfish shield
  tinyJelly.g.position.set(0.3 + 0.05 * Math.sin(u * 2), -2.75 + 0.1 * Math.sin(u * 3), 1.7);
  tinyJelly.g.scale.setScalar(0.42 * back((u - 2.55) / 0.3) + 0.001);
  tinyJelly.g.visible = u > 2.5;
  tinyJelly.update(t);
  if (tinyJelly.faceEyes) tinyJelly.faceEyes.forEach(e => e.scale.setScalar(u > 4.4 ? 1.4 : 1));
  jellies[2].g.position.set(-5, 1.5 + 0.3 * Math.sin(u), -6); jellies[3].g.position.set(5, 3, -8); jellies[2].update(t); jellies[3].update(t);
  bloom.strength = 0.32 + 0.45 * pulse(u, impact + 0.05, 0.3);
}

function scene5(u, t) {   // ENDING 21.6–27.0
  setSky(PAL.ending);
  show([spirit.root, odd, rainbow, confetti, dream, ...jellies.slice(0, 2).map(j => j.g)]);
  dream.rotation.y = 1.2 + u * 0.03;
  const P = defaultExpr(t);
  // camera: medium, then serious push-in
  const push = ease((u - 2.5) / 2.2);
  camPos.set(lerp(0.3, 0.05, push), lerp(-0.7, -0.05, push), lerp(9.6, 4.6, push));
  camTgt.set(lerp(0.2, 0, push), lerp(-1.1, -0.15, push), 0);
  spirit.root.position.set(0, -0.3 + 0.12 * Math.sin(u * 1.5), 0);
  spirit.root.rotation.set(0, 0.05 * Math.sin(u), 0);
  // strange fish floats in inside its dream bubble
  const inK = easeOut(u / 0.9);
  const hug = ease((u - 0.75) / 0.4);
  odd.position.set(lerp(-6, 1.25, inK) + 0.05 * Math.sin(u * 2), lerp(1.5, -1.75, inK) + 0.08 * Math.sin(u * 2.5), lerp(0, 1.4, inK));
  odd.rotation.set(0.1 * Math.sin(u * 1.7), lerp(0.8, -0.35, inK), 0.1 * Math.sin(u * 2.3));
  const squish = hug * (0.12 * Math.exp(-Math.max(0, u - 0.9) * 3) * Math.sin((u - 0.75) * 20) + 0.05);
  dreamBubble.scale.set(1 + squish, 1 - squish, 1 + squish * 0.5);
  dreamBubbleMat.uniforms.uTime.value = t;
  oddEyes[0].scale.y = 1 - pulse(u, 3.3, 0.08); oddEyes[1].scale.y = 1 - pulse(u, 4.6, 0.08);
  oddTail.rotation.y = Math.PI / 2.2 + 0.4 * Math.sin(u * 10);
  // expression: joy -> serious
  const serious = ease((u - 2.45) / 0.35);
  P.smile = lerp(0.9, 0.05, serious);
  P.blink = Math.max(P.blink, hug * (1 - serious) * (u > 0.9 ? 1 : 0));
  P.lid = 0.38 * serious; P.browY = -0.05 * serious; P.browTilt = -0.12 * serious;
  P.roll = lerp(0.18 * hug, 0, serious) + 0.03 * Math.sin(u); P.yaw = lerp(0.3 * hug, 0, serious);
  P.lookX = 0; P.lookY = 0;
  spirit.update(t, P);
  idleArms(t, P.sp * (1 - hug * 0.8));
  const HT = spirit.handTargets;
  const op = ease((u - 0.3) / 0.4);
  HT.l.lerp(V(-1.8, -1.6, 0.5), op * (1 - hug)); HT.r.lerp(V(1.8, -1.6, 0.5), op * (1 - hug));
  HT.l.lerp(V(0.0, -2.05, 1.6), hug); HT.r.lerp(V(1.85, -1.85, 1.6), hug);
  HT.le.lerp(V(-1.0, -2.2, 1.0), hug); HT.re.lerp(V(1.5, -2.2, 0.4), hug);
  // rainbow explosion behind
  const ra = u - 1.15;
  rainbow.position.set(0, 0.3, -6);
  rbRings.forEach((r, i) => { const k = clamp((ra - i * 0.05) / 1.6); r.visible = ra > 0 && k < 1; r.scale.setScalar(Math.max(0.001, easeOut(k) * 16)); r.material.opacity = 1 - k; });
  rbArcs.forEach((r, i) => { const k = ease((ra - 0.15 - i * 0.04) / 0.6); r.scale.setScalar(Math.max(0.001, back(k))); r.visible = ra > 0; r.position.y = -2.5; r.material.opacity = 0.85; });
  confetti.visible = ra > 0 && ra < 3.5;
  if (confetti.visible) explode(confetti, confettiDirs, V(0, 0.3, -6), ra, 1.5);
  confetti.material.uniforms.uTime.value = t;
  bloom.strength = 0.32 + 0.7 * pulse(ra, 0.1, 0.4);
  jellies[0].g.position.set(-4, 2.6 + 0.3 * Math.sin(u), -5); jellies[1].g.position.set(4.5, -0.5, -6); jellies[0].update(t); jellies[1].update(t);
}

function scene6(u, t) {   // FINAL 27–30
  setSky(PAL.final);
  show([bigSymbol, swirl, fishA, fishB]);
  camPos.set(0, 0, lerp(13.5, 12, ease(u / 3))); camTgt.set(0, 0, 0);
  bigSymbol.position.set(0, 2.0, 0); bigSymbol.scale.setScalar(Math.max(0.001, back(u / 0.5)) * 0.82); bigSymbol.rotation.set(0, 0.25 * Math.sin(u * 1.2), 0);
  runeRing.rotation.z = u * 0.3; ring1.rotation.z = -u * 0.5;
  swirl.position.set(0, 2.0, -1.5); swirl.scale.setScalar(Math.max(0.001, easeOut(u / 0.8)) * 0.95); swirlMat.uniforms.uTime.value = t;
  const fp = (ph) => (tt) => { const a = tt * 2.4 + ph; return V(Math.cos(a) * 4.4, 2.0 + Math.sin(a) * 4.4, 0.6 * Math.sin(a * 2)); };
  placeFish(fishA, fp(0), u, 0.7); placeFish(fishB, fp(Math.PI), u, 0.7);
}

// ------------------------------------------------------------------ overlay (captions, transitions, title)
const out = document.createElement('canvas'); out.width = OW; out.height = OH;
const ctx = out.getContext('2d');
function wrap(text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const test = cur ? cur + ' ' + w : w; if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test; }
  if (cur) lines.push(cur); return lines;
}
function drawCaption(t) {
  for (const l of LIP.lines) {
    if (t < l.start - 0.05 || t > l.end + 0.3) continue;
    const a = clamp((t - l.start + 0.05) / 0.15) * clamp((l.end + 0.3 - t) / 0.15);
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '800 52px Baloo'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lines = wrap(l.text, 880), lh = 60, h = lines.length * lh + 34;
    const y0 = 1600 - h / 2;
    let wmax = 0; lines.forEach(s => wmax = Math.max(wmax, ctx.measureText(s).width));
    ctx.fillStyle = 'rgba(25,0,60,0.5)'; ctx.beginPath(); ctx.roundRect(540 - wmax / 2 - 34, y0, wmax + 68, h, 34); ctx.fill();
    lines.forEach((s, i) => {
      const y = y0 + 17 + lh * (i + 0.5) + 2;
      ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(120,20,160,0.95)'; ctx.lineJoin = 'round'; ctx.strokeText(s, 540, y);
      ctx.fillStyle = '#ffffff'; ctx.fillText(s, 540, y);
    });
    ctx.restore();
  }
}
function drawTitle(u) {
  const k = back((u - 0.35) / 0.5), k2 = ease((u - 0.9) / 0.5);
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.translate(540, 1330); ctx.scale(Math.max(0.001, k), Math.max(0.001, k));
  ctx.font = '900 175px Cinzel, "DejaVu Sans"';
  const gr = ctx.createLinearGradient(-380, 0, 380, 0); gr.addColorStop(0, '#40f6ff'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#ff5fd6');
  ctx.shadowColor = '#c04dff'; ctx.shadowBlur = 50; ctx.fillStyle = gr; ctx.fillText('PISCES ♓', 0, 0);
  ctx.shadowBlur = 0; ctx.fillText('PISCES ♓', 0, 0);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = k2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '800 74px Baloo'; ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 30; ctx.fillStyle = '#fff4c8';
  ctx.fillText('“Bir bedende iki okyanus.”', 540, 1520 + (1 - k2) * 30);
  ctx.restore();
}
function drawTransitions(t) {
  for (const b of [B[1], B[2], B[3], B[4], B[5]]) {
    const d = t - b;
    if (Math.abs(d) > 0.22) continue;
    const a = Math.pow(1 - Math.abs(d) / 0.22, 1.6);
    const g = ctx.createRadialGradient(540, 960, 0, 540, 960, 1300);
    g.addColorStop(0, `rgba(230,255,255,${a})`); g.addColorStop(0.5, `rgba(120,240,255,${a * 0.85})`); g.addColorStop(1, `rgba(200,80,255,${a * 0.7})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, OW, OH);
    const r = mulberry32(Math.round(b * 10));
    for (let i = 0; i < 26; i++) {
      const x = r() * OW, y = r() * OH, rad = (20 + r() * 90) * (0.4 + (d + 0.22) * 3);
      ctx.strokeStyle = `rgba(255,255,255,${a * 0.8})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.stroke();
    }
  }
}
function drawVignette() {
  const g = ctx.createRadialGradient(540, 900, 500, 540, 960, 1250);
  g.addColorStop(0, 'rgba(20,0,40,0)'); g.addColorStop(1, 'rgba(20,0,45,0.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, OW, OH);
}

// ------------------------------------------------------------------ frame
function renderAt(t) {
  bloom.strength = 0.32;
  for (const u of [skyU.uTime, farStars.material.uniforms.uTime, nearSparks.material.uniforms.uTime, bubbleMat.uniforms.uTime]) u.value = t;
  seabedU.uTime.value = t;
  let si = 0; for (let i = 0; i < 6; i++) if (t >= B[i]) si = i;
  const u = t - B[si];
  [scene1, scene2, scene3, scene4, scene5, scene6][si](u, t);
  camera.position.copy(camPos); camera.lookAt(camTgt); camera.updateMatrixWorld();
  fill.position.copy(camPos).sub(camTgt).normalize().add(V(0.3, 0.5, 0));
  spirit.root.updateMatrixWorld(true);
  sky.position.copy(camera.position); farStars.position.copy(camera.position);
  nearSparks.position.copy(camTgt); updateBubbles(t, camTgt);
  rays.position.set(camTgt.x, camTgt.y, camTgt.z); rays.children.forEach((r, i) => { r.rotation.z = 0.25 * Math.sin(t * 0.3 + r.userData.ph); });
  rays.visible = si < 5 && !window.__noRays;
  if (window.__hook) window.__hook();
  seabedU.uFog.value.copy(scene.fog.color); seabedU.uCam.value.copy(camera.position);
  composer.render();
  ctx.drawImage(renderer.domElement, 0, 0, OW, OH);
  drawVignette();
  if (si < 5) drawCaption(t);
  if (si === 5) drawTitle(u);
  drawTransitions(t);
  if (t > 29.6) { ctx.fillStyle = `rgba(0,0,0,${clamp((t - 29.6) / 0.4)})`; ctx.fillRect(0, 0, OW, OH); }
}
window.__dbg = { rays, nearSparks, farStars, bubbles, sky, bloom, runeRing, symHalo, symCore, spirit, scene };
window.renderFrame = (f) => { renderAt(f / FPS); return out.toDataURL('image/jpeg', 0.93); };
window.renderTime = (t) => { renderAt(t); return out.toDataURL('image/jpeg', 0.93); };

(async () => {
  const faces = [
    new FontFace('Baloo', 'url(./node_modules/@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff2)', { weight: '800', unicodeRange: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' }),
    new FontFace('Baloo', 'url(./node_modules/@fontsource/baloo-2/files/baloo-2-latin-ext-800-normal.woff2)', { weight: '800', unicodeRange: 'U+0100-02AF,U+0304,U+0308,U+0329,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF' }),
    new FontFace('Cinzel', 'url(./node_modules/@fontsource/cinzel-decorative/files/cinzel-decorative-latin-900-normal.woff2)', { weight: '900' }),
  ];
  for (const f of faces) { await f.load(); document.fonts.add(f); }
  bubbleTex.image.getContext('2d'); // re-draw bubble text now that fonts exist
  {
    const g = bubbleTex.image.getContext('2d'), w = 1024, h = 512;
    g.clearRect(0, 0, w, h);
    const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#ffffff'); grd.addColorStop(1, '#ffd6f2');
    g.fillStyle = grd; g.beginPath(); g.roundRect(40, 40, w - 80, h - 160, 110); g.fill();
    g.beginPath(); g.moveTo(170, h - 130); g.lineTo(120, h - 30); g.lineTo(290, h - 125); g.fill();
    g.lineWidth = 14; g.strokeStyle = '#b06cff'; g.beginPath(); g.roundRect(40, 40, w - 80, h - 160, 110); g.stroke();
    g.font = '800 210px Baloo'; g.fillStyle = '#3a1070'; g.textBaseline = 'middle'; g.fillText('Tamam', 150, 215);
    bubbleTex.needsUpdate = true;
  }
  LIP = await (await fetch('./build/lipsync.json')).json();
  renderAt(0.5); // warm up shaders
  window.ready = true;
})();
