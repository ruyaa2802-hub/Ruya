// PISCES — "İki Okyanus" · Burç Serisi 01
// 30 s vertical surrealist 3D short. Deterministic: window.renderFrame(frame) -> JPEG data URL.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const RW = 720, RH = 1280, OW = 1080, OH = 1920, FPS = 30;
const B = [0, 4.3, 9.6, 15.2, 20.6, 28.0, 30.0];          // shot boundaries
const XF = 0.28;                                          // half-length of each cross-dissolve

// ------------------------------------------------------------------ utils
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const easeOut = x => { x = clamp(x); return 1 - Math.pow(1 - x, 3); };
const easeIn = x => { x = clamp(x); return x * x * x; };
const easeIO = x => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const pulse = (t, c, w) => clamp(1 - Math.abs(t - c) / w);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = mulberry32(1903);
const R = (a, b) => a + (b - a) * rand();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HDR = (r, g, b) => new THREE.Color().setRGB(r, g, b);

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(RW, RH);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x06232b, 0.03);
const camera = new THREE.PerspectiveCamera(40, RW / RH, 0.05, 900);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.35, 0.5, 0.9);
composer.addPass(bloom); composer.addPass(new OutputPass());

// image-based lighting: bright surface above, abyss below
{
  const pm = new THREE.PMREMGenerator(renderer);
  const es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 d; void main(){ vec3 c=mix(vec3(0.005,0.03,0.04),vec3(0.35,0.62,0.68),smoothstep(-0.3,0.9,d.y)); c+=vec3(1.0,0.98,0.94)*pow(max(d.y,0.0),24.0)*6.0; gl_FragColor=vec4(c,1.0); }'
  })));
  scene.environment = pm.fromScene(es, 0.03).texture;
  scene.environmentIntensity = 0.9;
}
const hemi = new THREE.HemisphereLight(0x9fd6dc, 0x02090c, 0.55); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xeef8ff, 2.4); sun.position.set(2, 10, 1); scene.add(sun);
const rim = new THREE.DirectionalLight(0x3fb8c4, 1.2); rim.position.set(-4, -2, -6); scene.add(rim);
const moonLight = new THREE.PointLight(0xdfefff, 0, 120, 1.4); scene.add(moonLight);
const warm = new THREE.PointLight(0xffb070, 0, 12, 2); scene.add(warm);

// ------------------------------------------------------------------ textures
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const glowTex = canvasTex(256, 256, (g) => {
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
});
function glowSprite(color, scale, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(scale); return s;
}
// marble with soft grey veins
const marbleTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#d9dedf'; g.fillRect(0, 0, w, h);
  const r = mulberry32(11);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${170 + r() * 60},${180 + r() * 50},${185 + r() * 50},0.08)`; g.beginPath(); g.arc(r() * w, r() * h, 8 + r() * 60, 0, 7); g.fill(); }
  for (let v = 0; v < 26; v++) {
    let x = r() * w, y = r() * h, a = r() * 6.28; g.strokeStyle = `rgba(60,72,78,${0.15 + r() * 0.35})`; g.lineWidth = 0.6 + r() * 2.2; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 140; k++) { a += (r() - 0.5) * 0.5; x += Math.cos(a) * 7; y += Math.sin(a) * 7; g.lineTo(x, y); } g.stroke();
  }
});
marbleTex.wrapS = marbleTex.wrapT = THREE.RepeatWrapping;
const MARBLE = new THREE.MeshPhysicalMaterial({ map: marbleTex, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.25, color: 0xe9f1f2 });
const STONE = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.85, color: 0x8fa3a6 });
const CHROME = new THREE.MeshPhysicalMaterial({ color: 0xdfe8ea, metalness: 1, roughness: 0.12, clearcoat: 1 });
const SILHOUETTE = new THREE.MeshStandardMaterial({ color: 0x0a1416, roughness: 0.9 });

// ------------------------------------------------------------------ shader chunks
const NOISE = `
vec3 hash3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return -1.0+2.0*fract(sin(p)*43758.5453123);}
float noise(vec3 p){vec3 i=floor(p);vec3 f=fract(p);vec3 u=f*f*(3.0-2.0*f);
return mix(mix(mix(dot(hash3(i),f),dot(hash3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),mix(dot(hash3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(hash3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
mix(mix(dot(hash3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(hash3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),mix(dot(hash3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(hash3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);}
float fbm(vec3 p){float s=0.0,a=0.5;for(int i=0;i<5;i++){s+=a*noise(p);p*=2.03;a*=0.5;}return s;}
vec3 safe(vec3 c){ if(!(c.r>=0.0&&c.g>=0.0&&c.b>=0.0&&c.r<30.0&&c.g<30.0&&c.b<30.0)) return vec3(0.0); return c; }`;
const FRESNEL_VS = `varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec2 vUv; varying vec3 vW;
void main(){ vUv=uv; vP=position; vec4 wp=vec4(position,1.0); vec3 n=normal;
#ifdef USE_INSTANCING
 wp=instanceMatrix*wp; n=mat3(instanceMatrix)*n;
#endif
 vW=(modelMatrix*wp).xyz; vec4 mv=modelViewMatrix*wp; vN=normalize(normalMatrix*n); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;

// ------------------------------------------------------------------ backdrop: deep-water gradient
const skyU = { uTime: { value: 0 }, cTop: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cBot: { value: new THREE.Color() }, uMoon: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 64, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: `varying vec3 vDir; void main(){ vDir=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }`,
  fragmentShader: NOISE + `uniform float uTime; uniform vec3 cTop,cMid,cBot; uniform float uMoon; varying vec3 vDir;
  void main(){ vec3 d=normalize(vDir); float h=d.y;
   vec3 col=mix(cBot,cMid,smoothstep(-0.8,0.15,h)); col=mix(col,cTop,smoothstep(0.15,1.0,h));
   float n=fbm(d*3.0+vec3(0.0,uTime*0.02,0.0)); col*=0.85+0.3*n;
   col+=vec3(0.75,0.85,0.9)*pow(max(-h,0.0),40.0)*uMoon;
   gl_FragColor=vec4(safe(col),1.0); }`
}));
sky.renderOrder = -10; scene.add(sky);
const PAL = {
  deep: ['#3f7f88', '#0b3a44', '#010a0d'],
  ruins: ['#2c6a73', '#08303a', '#010709'],
  door: ['#4b8a91', '#0d3f47', '#02100f'],
  abyss: ['#0b2f37', '#041a20', '#0a1c22'],
  museum: ['#0c2e35', '#051b21', '#010708'],
  final: ['#06202a', '#031218', '#000405'],
};
function setLook(p, fogDensity, fogMix = 0.5) {
  skyU.cTop.value.set(p[0]); skyU.cMid.value.set(p[1]); skyU.cBot.value.set(p[2]);
  scene.fog.color.set(p[1]).lerp(new THREE.Color(p[2]), fogMix); scene.fog.density = fogDensity;
}

// ------------------------------------------------------------------ water surface seen from below (Snell's window)
const surfU = { uTime: { value: 0 }, uCam: { value: V() } };
const surface = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShaderMaterial({
  uniforms: surfU, side: THREE.DoubleSide, fog: false,
  vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: NOISE + `uniform float uTime; uniform vec3 uCam; varying vec3 vW;
  void main(){ vec3 v=normalize(vW-uCam); float c=v.y;
   vec2 p=vW.xz*0.04; float n=fbm(vec3(p*2.0,uTime*0.12)); float n2=fbm(vec3(p*7.0+n*2.0,uTime*0.25));
   float win=smoothstep(0.6,0.7,c+(n2-0.5)*0.12);
   vec3 inside=mix(vec3(0.12,0.27,0.3),vec3(0.5,0.66,0.7),pow(clamp(c,0.0,1.0),6.0))*(0.6+0.7*n2);
   inside+=vec3(1.0,0.98,0.94)*pow(max(dot(v,normalize(vec3(0.12,1.0,0.05))),0.0),900.0)*2.0;
   vec3 outside=vec3(0.02,0.09,0.11)*(0.6+0.9*n2);
   vec3 col=mix(outside,inside,win);
   col+=vec3(0.7,0.95,1.0)*pow(1.0-abs(n2*2.0-1.0),14.0)*0.3*win;
   float d=length(vW.xz-uCam.xz); col=mix(col,vec3(0.03,0.15,0.18),clamp(d/350.0,0.0,1.0));
   gl_FragColor=vec4(safe(col),1.0); }`
}));
surface.rotation.x = Math.PI / 2; scene.add(surface);

// light shafts
const rayMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 0.06 } },
  vertexShader: FRESNEL_VS,
  fragmentShader: `uniform float uA; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
  void main(){ float e=pow(abs(dot(vN,vV)),2.0); float f=pow(vUv.y,1.3); gl_FragColor=vec4(vec3(0.75,0.95,1.0), clamp(e*f*uA,0.0,1.0)); }`
});
const rays = new THREE.Group(); scene.add(rays);
for (let i = 0; i < 12; i++) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(R(0.5, 2.2), 70, 24, 1, true), rayMat);
  m.position.set(R(-25, 25), 0, R(-35, 5)); m.rotation.set(R(-0.12, 0.12), 0, R(-0.15, 0.15) + 0.12); m.userData.ph = R(0, 6); rays.add(m);
}

// seabed: pale sand with caustics
const seabedU = { uTime: { value: 0 }, uFog: { value: new THREE.Color() }, uCam: { value: V() }, uBright: { value: 1 } };
const seabed = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.ShaderMaterial({
  uniforms: seabedU, fog: false,
  vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: NOISE + `uniform float uTime; uniform vec3 uFog; uniform vec3 uCam; uniform float uBright; varying vec3 vW;
  float caustic(vec2 uv,float t){ vec2 p=mod(uv*6.2831,6.2831)-250.0; vec2 i=p; float c=1.0; float inten=0.005;
   for(int n=0;n<4;n++){ float tt=t*(1.0-(3.5/float(n+1))); i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x)); c+=1.0/length(vec2(p.x/(sin(i.x+tt)/inten),p.y/(cos(i.y+tt)/inten))); }
   c/=4.0; c=1.17-pow(c,1.4); return pow(abs(c),8.0); }
  void main(){ float c=clamp(caustic(vW.xz*0.045,uTime*0.45),0.0,1.0); float n=fbm(vec3(vW.xz*0.15,0.0));
   vec3 base=mix(vec3(0.16,0.2,0.2),vec3(0.26,0.3,0.29),n+0.5)*0.55; vec3 col=(base+vec3(0.6,0.85,0.9)*c*0.45)*uBright;
   float d=length(vW.xz-uCam.xz); col=mix(col,uFog,1.0-exp(-d*0.05)); gl_FragColor=vec4(safe(col),1.0); }`
}));
seabed.rotation.x = -Math.PI / 2; scene.add(seabed);

// marine snow
function makePoints(n, box, size, col, seed) {
  const r = mulberry32(seed), pos = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([(r() - 0.5) * box, (r() - 0.5) * box, (r() - 0.5) * box], i * 3); ph[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uCol: { value: col }, uSize: { value: size } },
    vertexShader: `attribute float phase; uniform float uTime; uniform float uSize; varying float vA;
     void main(){ vec3 p=position; p.y+=sin(uTime*0.3+phase*30.0)*0.3-mod(uTime*0.15*(0.5+phase),2.0)*0.5; vec4 mv=modelViewMatrix*vec4(p,1.0);
      vA=0.5+0.5*sin(uTime*(1.0+phase*2.0)+phase*20.0); gl_PointSize=clamp(uSize*${RH * 0.5}.0/max(-mv.z,0.5),0.0,10.0); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ float d=clamp(1.0-length(gl_PointCoord-0.5)*2.0,0.0,1.0); float a=d*d*vA; if(a<0.01) discard; gl_FragColor=vec4(uCol,a); }`
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}
const snow = makePoints(1400, 40, 0.035, HDR(0.8, 0.95, 1.0), 4); scene.add(snow);

// ------------------------------------------------------------------ dynamic tube
class Tube {
  constructor(seg, rad, mat) {
    this.seg = seg; this.rad = rad; const n = (seg + 1) * (rad + 1); const g = new THREE.BufferGeometry();
    this.p = new Float32Array(n * 3); this.n = new Float32Array(n * 3); const uv = new Float32Array(n * 2); const idx = [];
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = (i + 1) * (rad + 1) + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; uv[k * 2] = j / rad; uv[k * 2 + 1] = i / seg; }
    g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo = g; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.pts = []; for (let i = 0; i <= seg; i++) this.pts.push(V());
  }
  update(rf) {
    const seg = this.seg, rad = this.rad, pts = this.pts, T = V(), N = V(), Bv = V(), tmp = V();
    for (let i = 0; i <= seg; i++) {
      T.subVectors(pts[Math.min(seg, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (i === 0) { tmp.set(0, 1, 0); if (Math.abs(T.dot(tmp)) > 0.9) tmp.set(1, 0, 0); N.crossVectors(T, tmp).normalize(); } else N.addScaledVector(T, -N.dot(T)).normalize();
      Bv.crossVectors(T, N).normalize(); const r = rf(i / seg), p = pts[i];
      for (let j = 0; j <= rad; j++) { const a = j / rad * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); const nx = c * N.x + s * Bv.x, ny = c * N.y + s * Bv.y, nz = c * N.z + s * Bv.z, k = (i * (rad + 1) + j) * 3;
        this.p[k] = p.x + nx * r; this.p[k + 1] = p.y + ny * r; this.p[k + 2] = p.z + nz * r; this.n[k] = nx; this.n[k + 1] = ny; this.n[k + 2] = nz; }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ fish (realistic proportions, PBR scales, body undulation)
function scaleTexture(back, belly, accent) {
  return canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);   // u around the body: back at u=0.5
    gr.addColorStop(0, belly); gr.addColorStop(0.32, accent); gr.addColorStop(0.5, back); gr.addColorStop(0.68, accent); gr.addColorStop(1, belly);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 1.4;
    for (let y = 0; y < h + 20; y += 12) for (let x = (y / 12 % 2) * 9; x < w + 20; x += 18) { g.beginPath(); g.arc(x, y, 10, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    const lt = g.createLinearGradient(0, 0, 0, h); lt.addColorStop(0, 'rgba(0,0,0,0.35)'); lt.addColorStop(0.15, 'rgba(0,0,0,0)'); lt.addColorStop(0.85, 'rgba(0,0,0,0)'); lt.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = lt; g.fillRect(0, 0, w, h);
  });
}
function finTexture(c0, c1) {
  return canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1.2;
    for (let i = 0; i < 40; i++) { const y = i / 40 * h; g.beginPath(); g.moveTo(0, h / 2 + (y - h / 2) * 0.1); g.quadraticCurveTo(w * 0.5, h / 2 + (y - h / 2) * 0.6, w, y); g.stroke(); }
  });
}
class Fish {
  constructor({ L = 10, back = '#1c3a42', belly = '#c9d6d8', accent = '#6f8f96', fin0 = 'rgba(150,190,198,0.55)', fin1 = 'rgba(210,230,235,0.12)', metal = 0.65, rough = 0.3, veil = false, emissive = 0x000000 }) {
    this.L = L; this.g = new THREE.Group(); this.body = new THREE.Group(); this.g.add(this.body);
    const prof = [[0, 0], [0.03, 0.02], [0.05, 0.08], [0.1, 0.2], [0.16, 0.34], [0.2, 0.5], [0.205, 0.62], [0.18, 0.76], [0.13, 0.88], [0.07, 0.96], [0.0, 1.0]].map(([r, u]) => new THREE.Vector2(r * L, (u - 0.5) * L));
    const geo = new THREE.LatheGeometry(prof, 64); geo.rotateX(Math.PI / 2); geo.scale(0.52, 1, 1);
    this.base = geo.attributes.position.array.slice(); this.geo = geo;
    const mat = new THREE.MeshPhysicalMaterial({ map: scaleTexture(back, belly, accent), metalness: metal, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.2, iridescence: 0.35, iridescenceIOR: 1.4, emissive });
    this.mesh = new THREE.Mesh(geo, mat); this.body.add(this.mesh);
    const fm = new THREE.MeshPhysicalMaterial({ map: finTexture(fin0, fin1), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.3, clearcoat: 0.6, emissive });
    // forked caudal fin
    const s = new THREE.Shape(); const k = L;
    if (!veil) { s.moveTo(0, 0); s.quadraticCurveTo(0.1 * k, 0.08 * k, 0.26 * k, 0.24 * k); s.quadraticCurveTo(0.17 * k, 0.1 * k, 0.15 * k, 0); s.quadraticCurveTo(0.17 * k, -0.1 * k, 0.26 * k, -0.24 * k); s.quadraticCurveTo(0.1 * k, -0.08 * k, 0, 0); }
    else { s.moveTo(0, 0); s.bezierCurveTo(0.2 * k, 0.25 * k, 0.55 * k, 0.35 * k, 0.6 * k, 0.1 * k); s.bezierCurveTo(0.5 * k, 0.0, 0.62 * k, -0.15 * k, 0.5 * k, -0.32 * k); s.bezierCurveTo(0.3 * k, -0.3 * k, 0.1 * k, -0.1 * k, 0, 0); }
    const tg = new THREE.ShapeGeometry(s, 24); this.uvFromBox(tg); tg.rotateY(Math.PI / 2);
    this.tail = new THREE.Mesh(tg, fm); this.body.add(this.tail);
    const d = new THREE.Shape(); d.moveTo(0, 0); d.quadraticCurveTo(0.05 * k, (veil ? 0.2 : 0.12) * k, 0.16 * k, (veil ? 0.22 : 0.13) * k); d.quadraticCurveTo(0.2 * k, 0.04 * k, 0.3 * k, 0); d.lineTo(0, 0);
    const dg = new THREE.ShapeGeometry(d, 16); this.uvFromBox(dg); dg.rotateY(Math.PI / 2);
    this.dorsal = new THREE.Mesh(dg, fm); this.dorsal.position.set(0, 0.18 * k, 0.12 * k); this.body.add(this.dorsal);
    const pc = new THREE.Shape(); pc.moveTo(0, 0); pc.quadraticCurveTo(0.08 * k, 0.04 * k, 0.15 * k, -0.02 * k); pc.quadraticCurveTo(0.08 * k, -0.04 * k, 0, 0);
    const pg = new THREE.ShapeGeometry(pc, 12); this.uvFromBox(pg);
    this.pecs = [-1, 1].map(sd => { const m = new THREE.Mesh(pg, fm); m.position.set(sd * 0.09 * k, -0.06 * k, 0.22 * k); m.rotation.set(0, sd > 0 ? Math.PI * 0.85 : Math.PI * 0.15, sd * -0.5); this.body.add(m); return m; });
    const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x020405, roughness: 0.02, clearcoat: 1, metalness: 0.2 });
    const ringM = new THREE.MeshPhysicalMaterial({ color: veil ? 0xffc27a : 0xc8d6d8, metalness: 1, roughness: 0.2 });
    for (const sd of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.024 * k, 20, 14), eyeM); e.position.set(sd * 0.06 * k, 0.03 * k, 0.4 * k); e.scale.z = 0.7; this.body.add(e);
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.025 * k, 0.004 * k, 8, 24), ringM); r.position.copy(e.position); r.rotation.y = Math.PI / 2; r.position.x += sd * 0.004 * k; this.body.add(r);
    }
  }
  uvFromBox(g) { g.computeBoundingBox(); const bb = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y)); }
  swim(t, amp = 1, freq = 1) {
    const L = this.L, p = this.geo.attributes.position, b = this.base;
    for (let i = 0; i < p.count; i++) { const z = b[i * 3 + 2], u = clamp((L / 2 - z) / L); p.setX(i, b[i * 3] + Math.sin(z / L * 6.0 - t * 4.2 * freq) * 0.07 * L * u * u * amp); }
    p.needsUpdate = true; this.geo.computeVertexNormals();
    const tailX = Math.sin(-0.5 * 6.0 - t * 4.2 * freq) * 0.07 * L * amp;
    this.tail.position.set(tailX, 0, -0.5 * L); this.tail.rotation.y = Math.cos(-3.0 - t * 4.2 * freq) * 0.45 * amp;
    this.dorsal.rotation.y = Math.sin(t * 3 * freq) * 0.05;
    this.pecs.forEach((m, i) => { m.rotation.z = (i ? 1 : -1) * (-0.5 + 0.25 * Math.sin(t * 3 * freq + i)); });
  }
  mouth() { return V(0, 0, 0.5 * this.L).applyMatrix4(this.g.matrixWorld); }
}

// ------------------------------------------------------------------ cast
const giantA = new Fish({ L: 24 }); scene.add(giantA.g);
const giantB = new Fish({ L: 24, back: '#11262c', belly: '#aebdc0', accent: '#4d6e74' }); scene.add(giantB.g);
const cord = new Tube(90, 8, CHROME); scene.add(cord.mesh);
const cordGlint = glowSprite(HDR(1.6, 1.8, 1.9), 3, 0.7); scene.add(cordGlint);
const school = [];
for (let i = 0; i < 26; i++) { const f = new Fish({ L: R(0.7, 1.1), back: '#2a4b52', belly: '#d6e0e1', accent: '#7d9ba1' }); scene.add(f.g); school.push({ f, o: V(R(-3, 3), R(-1.5, 1.5), R(-3, 3)), ph: R(0, 6) }); }
const goldfish = new Fish({ L: 1.4, back: '#d4561c', belly: '#ffd2a1', accent: '#f0802e', fin0: 'rgba(255,150,70,0.75)', fin1: 'rgba(255,230,200,0.15)', metal: 0.15, rough: 0.35, veil: true, emissive: 0x2a0a00 });
scene.add(goldfish.g);

// tiny human figure (seen from afar)
function makeFigure() {
  const g = new THREE.Group();
  const coat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.95, 16, 1, true), SILHOUETTE); coat.position.y = 0.95; g.add(coat);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.35, 4, 8), SILHOUETTE); torso.position.y = 1.25; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), SILHOUETTE); head.position.y = 1.62; g.add(head);
  const legs = [-1, 1].map(s => { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.5, 4, 8), SILHOUETTE); l.position.set(s * 0.06, 0.32, 0); g.add(l); return l; });
  g.userData.legs = legs; return g;
}
const figure = makeFigure(); scene.add(figure);
function walk(fg, t) { fg.userData.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 5 + i * Math.PI) * 0.35; }); }

// ------------------------------------------------------------------ architecture
function archShape(w, h, t) {
  const s = new THREE.Shape(); s.moveTo(-w / 2 - t, 0); s.lineTo(-w / 2 - t, h); s.absarc(0, h, w / 2 + t, Math.PI, 0, true); s.lineTo(w / 2 + t, 0); s.lineTo(-w / 2 - t, 0);
  const hole = new THREE.Path(); hole.moveTo(-w / 2, 0); hole.lineTo(-w / 2, h); hole.absarc(0, h, w / 2, Math.PI, 0, true); hole.lineTo(w / 2, 0); hole.lineTo(-w / 2, 0); s.holes.push(hole);
  return s;
}
function makeArch(w, h, t, depth, mat = MARBLE) {
  const g = new THREE.ExtrudeGeometry(archShape(w, h, t), { depth, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 48 });
  g.translate(0, 0, -depth / 2);
  const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.15 + p.getZ(i) * 0.15, p.getY(i) * 0.15);
  return new THREE.Mesh(g, mat);
}
function makeColumn(h, r, mat = MARBLE) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(r, r * 1.05, h, 32, 1);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 - 0.04 * Math.pow(Math.abs(Math.cos(a * 8)), 0.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  geo.computeVertexNormals();
  const sh = new THREE.Mesh(geo, mat); sh.position.y = h / 2; g.add(sh);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(r * 2.8, r * 0.5, r * 2.8), mat); cap.position.y = h + r * 0.25; g.add(cap);
  const base = new THREE.Mesh(new THREE.BoxGeometry(r * 2.8, r * 0.5, r * 2.8), mat); base.position.y = r * 0.25; g.add(base);
  return g;
}
const ruins = new THREE.Group(); scene.add(ruins);
for (let i = 0; i < 9; i++) { const c = makeColumn(R(6, 14), R(0.6, 0.9), STONE); c.position.set(R(-30, 30), 0, R(-40, -5)); c.rotation.z = R(-0.12, 0.12); ruins.add(c); }
for (let i = 0; i < 4; i++) { const a = makeArch(R(3, 5), R(4, 7), 0.8, 1.2, STONE); a.position.set(R(-25, 25), 0, R(-45, -15)); a.rotation.y = R(-0.6, 0.6); ruins.add(a); }
const pillarTop = makeColumn(9, 0.75, STONE); ruins.add(pillarTop); pillarTop.position.set(0, 0, -6);

// the lone doorway, its view into an above-water world, water walls, sonar rings, upside-down stairs
const doorway = new THREE.Group(); scene.add(doorway);
doorway.add(makeArch(2.4, 3.4, 0.45, 0.7));
const elsewhereMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } }, fog: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `uniform float uTime; varying vec2 vUv;
  float fishSil(vec2 p, vec2 c, float s){ vec2 q=(p-c)/s; float body=length(q*vec2(1.0,2.6))-0.5; vec2 tq=q-vec2(-0.62,0.0); float tail=max(abs(tq.y)-(-tq.x)*0.9-0.02, max(tq.x,-0.28-tq.x)); return 1.0-smoothstep(0.0,0.03,min(body,tail)); }
  void main(){ vec2 p=vUv; float hz=0.36;
   vec3 sky=mix(vec3(0.86,0.9,0.9),vec3(0.28,0.47,0.56),smoothstep(hz,1.0,p.y));
   float cl=fbm(vec3(p.x*2.5+uTime*0.03,p.y*5.0,1.0)); float cl2=fbm(vec3(p.x*6.0+uTime*0.05,p.y*12.0,3.0));
   float cm=smoothstep(0.02,0.3,cl+cl2*0.3)*smoothstep(hz+0.04,0.85,p.y);
   sky=mix(sky,mix(vec3(0.62,0.68,0.7),vec3(1.0),smoothstep(-0.1,0.25,cl2)),cm*0.85);
   sky+=vec3(1.0,0.95,0.85)*pow(max(0.0,1.0-length((p-vec2(0.68,0.5))*vec2(1.0,0.6))*3.0),5.0)*0.9;
   vec3 sea=mix(vec3(0.04,0.14,0.17),vec3(0.35,0.48,0.5),smoothstep(0.0,hz,p.y));
   sea+=vec3(1.0,0.95,0.85)*pow(max(0.0,sin(p.x*220.0+fbm(vec3(p*24.0,uTime))*7.0)),24.0)*smoothstep(0.15,hz,p.y)*smoothstep(0.35,0.0,abs(p.x-0.68))*0.6;
   vec3 col=p.y>hz?sky:sea;
   float fx=fract(uTime*0.06)*1.6-0.3; float f=fishSil(p,vec2(1.0-fx,0.7+0.02*sin(uTime*2.0)),0.12);
   col=mix(col,vec3(0.05,0.08,0.09),f*0.9);
   gl_FragColor=vec4(safe(col*0.8),1.0); }`
});;
const elsewhere = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.6), elsewhereMat); elsewhere.position.set(0, 2.3, -0.02); doorway.add(elsewhere);
const doorLight = glowSprite(HDR(0.9, 1.0, 1.0), 7, 0.1); doorLight.position.set(0, 2.6, -0.5); doorway.add(doorLight);
const waterWallMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uA: { value: 1 } },
  vertexShader: FRESNEL_VS,
  fragmentShader: NOISE + `uniform float uTime; uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main(){ float n=fbm(vec3(vUv.x*4.0,vUv.y*2.0-uTime*0.6,uTime*0.2)); float s=pow(abs(sin(vUv.x*40.0+n*8.0)),20.0);
   float f=clamp(1.0-abs(dot(vN,vV)),0.0,1.0); vec3 col=vec3(0.55,0.85,0.9)*(0.12+0.6*s+0.5*f+0.3*n);
   float edge=smoothstep(0.0,0.08,vUv.x)*smoothstep(1.0,0.92,vUv.x)*smoothstep(0.0,0.05,vUv.y)*smoothstep(1.0,0.9,vUv.y);
   gl_FragColor=vec4(safe(col),clamp((0.18+0.45*s+0.3*f)*edge*uA,0.0,1.0)); }`
});
const walls = [];
for (const [x, z, ry] of [[-3.6, 0.6, 0.35], [3.6, 0.6, -0.35], [-6.5, -4, 0.9], [6.5, -4, -0.9]]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5.5, 1, 1), waterWallMat); w.position.set(x, 2.75, z); w.rotation.y = ry; doorway.add(w); walls.push(w); }
const sonar = [];
for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 160), new THREE.MeshBasicMaterial({ color: HDR(1.2, 1.5, 1.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); r.rotation.x = Math.PI / 2; doorway.add(r); sonar.push(r); }
const invStairs = new THREE.Group(); scene.add(invStairs);
for (let i = 0; i < 22; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 0.6), MARBLE); s.position.set(0, -i * 0.32, -i * 0.55); invStairs.add(s); }

// spiral staircase into the abyss + moon
const spiral = new THREE.Group(); scene.add(spiral);
for (let i = 0; i < 140; i++) {
  const a = i * 0.32, y = -i * 0.42;
  const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.85), STONE);
  step.position.set(Math.cos(a) * 4.2, y, Math.sin(a) * 4.2); step.rotation.y = -a; spiral.add(step);
  if (i % 4 === 0) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 8), CHROME); post.position.set(Math.cos(a) * 5.3, y + 0.55, Math.sin(a) * 5.3); spiral.add(post); }
}
const railPts = []; for (let i = 0; i <= 560; i++) { const a = i * 0.08, y = -i * 0.105 + 1.1; railPts.push(V(Math.cos(a) * 5.3, y, Math.sin(a) * 5.3)); }
spiral.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 1200, 0.03, 6, false), CHROME));
const moonTex = canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#dfe6e8'; g.fillRect(0, 0, w, h); const r = mulberry32(21);
  for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * h, rad = Math.pow(r(), 3) * 40 + 2; g.fillStyle = `rgba(${120 + r() * 60},${130 + r() * 60},${140 + r() * 60},${0.15 + r() * 0.25})`; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.stroke(); }
});
const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 96, 48), new THREE.MeshStandardMaterial({ map: moonTex, emissiveMap: moonTex, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 1 }));
scene.add(moon);
const moonHalo = glowSprite(HDR(0.4, 0.6, 0.65), 60, 0.18); scene.add(moonHalo);

// ------------------------------------------------------------------ memory museum
const glassMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 1 } }, vertexShader: FRESNEL_VS,
  fragmentShader: NOISE + `uniform float uA; varying vec3 vN; varying vec3 vV;
  void main(){ float f=clamp(1.0-abs(dot(vN,vV)),0.0,1.0); float sp=pow(max(dot(vN,normalize(vec3(-0.5,0.7,0.5))),0.0),60.0);
   vec3 col=vec3(0.75,0.9,0.95)*(pow(f,3.0)*0.8)+vec3(1.0)*sp*0.7; gl_FragColor=vec4(safe(col*uA),1.0); }`
});
const memories = new THREE.Group(); scene.add(memories);
const phoneScreen = canvasTex(512, 1024, () => {});
function drawPhone(msg) {
  const g = phoneScreen.image.getContext('2d'), w = 512, h = 1024;
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1416'); gr.addColorStop(1, '#152428'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = '600 46px Manrope'; g.textAlign = 'center'; g.fillText('02:14', w / 2, 150);
  g.font = '500 22px Manrope'; g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillText('Salı, 14 Mart', w / 2, 190);
  if (msg) {
    g.fillStyle = 'rgba(235,245,247,0.14)'; g.beginPath(); g.roundRect(36, 420, w - 72, 170, 34); g.fill();
    g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '600 24px Manrope'; g.fillText('MESAJLAR · 3 yıl önce', 66, 466);
    g.fillStyle = '#ffffff'; g.font = '700 30px Manrope'; g.fillText('Deniz', 66, 512); g.font = '500 34px Manrope'; g.fillText('Tamam.', 66, 560);
  }
  phoneScreen.needsUpdate = true;
}
function memoryObject(kind) {
  const g = new THREE.Group();
  if (kind === 0) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 16, 48), new THREE.MeshPhysicalMaterial({ color: 0xd9dfe0, metalness: 1, roughness: 0.15 })); r.rotation.x = 0.6; g.add(r); const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshPhysicalMaterial({ color: 0xeaf6f8, roughness: 0, metalness: 0.2, clearcoat: 1 })); gem.position.y = 0.2; g.add(gem); }
  else if (kind === 1) { const k = new THREE.Group(); const bow = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 12, 32), CHROME); bow.position.y = 0.2; k.add(bow); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 12), CHROME); k.add(sh); const bit = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.02), CHROME); bit.position.set(0.04, -0.15, 0); k.add(bit); k.rotation.z = 0.5; g.add(k); }
  else if (kind === 2) { const t = canvasTex(256, 300, (c, w, h) => { c.fillStyle = '#eef1ef'; c.fillRect(0, 0, w, h); const gr = c.createLinearGradient(0, 20, 0, 230); gr.addColorStop(0, '#9fbcc4'); gr.addColorStop(1, '#3a5a62'); c.fillStyle = gr; c.fillRect(18, 18, w - 36, 210); c.fillStyle = '#1b2b2f'; c.fillRect(18, 160, w - 36, 68); c.fillStyle = '#556'; c.font = 'italic 22px "Cormorant Garamond"'; c.fillText('ağustos, kaş', 40, 270); });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.5), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.6 })); p.rotation.set(0.1, 0.4, -0.15); g.add(p); }
  else if (kind === 3) { const s = new THREE.Shape(); s.moveTo(-0.25, 0); s.lineTo(0.25, 0); s.lineTo(0.17, -0.1); s.lineTo(-0.17, -0.1); s.lineTo(-0.25, 0);
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xe9ecea, roughness: 0.8, side: THREE.DoubleSide })); hull.position.z = -0.06; g.add(hull);
    const sail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 3), hull.material); sail.position.y = 0.1; g.add(sail); }
  else if (kind === 4) { const c = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.27, 0.06, 3, 0.02), new THREE.MeshPhysicalMaterial({ color: 0x1b2427, roughness: 0.4, clearcoat: 0.5 })); g.add(c); for (const x of [-0.09, 0.09]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.065, 20), CHROME); w.rotation.x = Math.PI / 2; w.position.x = x; g.add(w); } }
  else { const sh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xf2e9e2, roughness: 0.35, clearcoat: 1, iridescence: 1 })); sh.scale.set(1, 0.6, 1.2); g.add(sh); }
  return g;
}
const orbs = [];
for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) {
  const g = new THREE.Group(); const x = (i - 4) * 1.55 + (row % 2) * 0.7, y = (row - 1.5) * 1.6, z = -row * 2.2 - i * 0.05;
  g.position.set(x, y, z); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 28), glassMat));
  const obj = memoryObject((row * 9 + i) % 6); g.add(obj); g.userData = { obj, ph: R(0, 6), base: g.position.clone() };
  memories.add(g); orbs.push(g);
}
// hero orb with the old phone
const heroOrb = new THREE.Group(); scene.add(heroOrb);
heroOrb.add(new THREE.Mesh(new THREE.SphereGeometry(0.75, 48, 32), glassMat));
const phone = new THREE.Group(); heroOrb.add(phone);
phone.add(new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.72, 0.05, 4, 0.05), new THREE.MeshPhysicalMaterial({ color: 0x0d1214, metalness: 0.6, roughness: 0.25, clearcoat: 1 })));
const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.64), new THREE.MeshBasicMaterial({ map: phoneScreen, color: 0x666666 })); screen.position.z = 0.027; phone.add(screen);
phone.rotation.set(-0.15, -0.35, 0.12);
const plinths = new THREE.Group(); scene.add(plinths);
for (let i = 0; i < 7; i++) { const c = makeColumn(16, 0.55, MARBLE); c.position.set((i - 3) * 4.2, -9, -10 - (i % 2) * 3); plinths.add(c); }

// ------------------------------------------------------------------ final emblem: two small silver fish forming the sign
const emblem = new THREE.Group(); scene.add(emblem);
const efA = new Fish({ L: 2.2, back: '#9fb2b6', belly: '#f0f4f5', accent: '#c6d3d6', metal: 0.9, rough: 0.15 }); emblem.add(efA.g);
const efB = new Fish({ L: 2.2, back: '#9fb2b6', belly: '#f0f4f5', accent: '#c6d3d6', metal: 0.9, rough: 0.15 }); emblem.add(efB.g);
const emblemCord = new Tube(60, 6, CHROME); emblem.add(emblemCord.mesh);
const ringM = new THREE.MeshBasicMaterial({ color: HDR(0.75, 0.85, 0.88), transparent: true, opacity: 0.5 });
const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.006, 6, 200), ringM); emblem.add(ring);

// ------------------------------------------------------------------ helpers
const ALL = [giantA.g, giantB.g, cord.mesh, cordGlint, ...school.map(s => s.f.g), goldfish.g, figure, ruins, doorway, invStairs, spiral, moon, moonHalo, memories, heroOrb, plinths, emblem, surface, seabed, rays];
function show(list) { for (const o of ALL) o.visible = list.includes(o); }
const camPos = V(), camTgt = V(); let camFov = 40, camRoll = 0;
function catenary(a, b, sag, t, waveAmp = 0.3) {
  const pts = cord.pts, n = pts.length - 1;
  for (let i = 0; i <= n; i++) { const s = i / n; pts[i].lerpVectors(a, b, s); pts[i].y -= sag * 4 * s * (1 - s); pts[i].z += Math.sin(s * Math.PI * 3 - t * 2.2) * waveAmp * Math.sin(s * Math.PI); }
  cord.update(() => 0.07);
}
function placeFish(f, p, look) { f.g.position.copy(p); f.g.lookAt(look); f.g.updateMatrixWorld(true); }

// ------------------------------------------------------------------ SHOTS
function shot1(u, t) {   // HOOK: colossal silhouettes eclipse the light
  setLook(PAL.deep, 0.012, 0.3);
  show([giantA.g, giantB.g, cord.mesh, cordGlint, surface, rays]);
  surface.position.y = 30; scene.environmentIntensity = 0.18; hemi.intensity = 0.15; sun.intensity = 0.6; bloom.strength = 0.22;
  const tilt = easeIO((u - 2.4) / 1.8);
  camPos.set(0, 0, 0); camTgt.set(Math.sin(u * 0.2) * 2, lerp(30, 6, tilt), lerp(-6, -30, tilt)); camFov = lerp(58, 44, tilt); camRoll = 0.05 * Math.sin(u * 0.6);
  const ax = lerp(-38, 46, (u + 0.1) / 2.6), bx = lerp(60, -45, (u - 0.7) / 3.0);
  const pa = V(ax, 11 + Math.sin(u) * 0.5, -4), pb = V(bx, 17, -9);
  if (u > 2.6) { const k = easeIO((u - 2.6) / 1.7); pa.lerp(V(9, 10, -42), k); pb.lerp(V(-9, 11, -44), k); }
  placeFish(giantA, pa, V(pa.x + 10, pa.y - 0.6, pa.z + (u > 2.6 ? -3 : 0)));
  placeFish(giantB, pb, V(pb.x - 10, pb.y + 0.4, pb.z + (u > 2.6 ? -3 : 0)));
  giantA.swim(t, 1, 0.55); giantB.swim(t + 1, 1, 0.55);
  catenary(giantA.mouth(), giantB.mouth(), 6, t, 1.0);
  cordGlint.position.copy(cord.pts[Math.floor(clamp((u % 2) / 2) * 90)]); cordGlint.material.opacity = 0.6;
  rays.position.set(0, 0, -10);
}
function shot2(u, t) {   // WIDE: two fish pulling in opposite directions above ruins; a tiny figure watches
  setLook(PAL.ruins, 0.022, 0.5);
  show([giantA.g, giantB.g, cord.mesh, cordGlint, ruins, figure, seabed, surface, rays, ...school.slice(0, 10).map(s => s.f.g)]);
  surface.position.y = 40; seabed.position.y = 0; seabedU.uBright.value = 1;
  const k = easeIO(u / 5.3);
  camPos.set(lerp(-6, 4, k), lerp(26, 8.5, k), lerp(24, 15, k)); camTgt.set(0, lerp(10, 12, k), -6); camFov = 46; camRoll = lerp(-0.05, 0.02, k);
  const pull = 0.35 * Math.sin(u * 1.3);
  const pa = V(-9 - pull, 15 + Math.sin(u * 0.8) * 0.6, -6), pb = V(9 - pull, 15.6 + Math.cos(u * 0.7) * 0.6, -7);
  placeFish(giantA, pa, V(pa.x - 10, pa.y + 0.3, pa.z - 1.5)); placeFish(giantB, pb, V(pb.x + 10, pb.y - 0.2, pb.z + 1.2));
  giantA.g.scale.setScalar(0.42); giantB.g.scale.setScalar(0.42); giantA.g.updateMatrixWorld(true); giantB.g.updateMatrixWorld(true);
  giantA.swim(t, 1.4, 1.2); giantB.swim(t + 2, 1.4, 1.2);
  const ma = V(0, 0, -0.5 * giantA.L).applyMatrix4(giantA.g.matrixWorld), mb = V(0, 0, -0.5 * giantB.L).applyMatrix4(giantB.g.matrixWorld);
  catenary(ma, mb, 0.4 + 0.15 * Math.sin(u * 2.6), t, 0.15);
  cordGlint.position.copy(cord.pts[Math.floor(clamp(((u * 0.5) % 1)) * 90)]); cordGlint.material.opacity = 0.5;
  figure.position.set(0, 9.15, -6); figure.rotation.y = Math.PI; walk(figure, 0);
  school.slice(0, 10).forEach((s, i) => { const a = u * 0.35 + i * 0.6; const p = V(Math.cos(a) * 14 + s.o.x, 6 + s.o.y, -12 + Math.sin(a) * 6 + s.o.z); placeFish(s.f, p, V(Math.cos(a + 0.1) * 14 + s.o.x, 6 + s.o.y, -12 + Math.sin(a + 0.1) * 6 + s.o.z)); s.f.g.scale.setScalar(1.3); s.f.swim(t + s.ph, 1, 2); });
  rays.position.set(0, 10, -10);
}
function shot3(u, t) {   // INTUITION / BOUNDARIES: lone doorway onto another world, walls made of water
  setLook(PAL.door, 0.035, 0.55);
  show([doorway, invStairs, seabed, surface, rays, ...school.map(s => s.f.g)]);
  surface.position.y = 18; seabed.position.y = 0; seabedU.uBright.value = 1.1;
  doorway.position.set(0, 0, 0);
  const k = easeIO(u / 5.6);
  const through = easeIn((u - 4.6) / 1.0);
  camPos.set(lerp(1.8, 0.2, k), lerp(1.2, 2.0, k), lerp(12, 4.2, k) - through * 4.6); camTgt.set(lerp(0.6, 0, k), 2.1, -4); camFov = lerp(42, 50, through); camRoll = 0.03 * Math.sin(u);
  elsewhereMat.uniforms.uTime.value = t;
  waterWallMat.uniforms.uTime.value = t; waterWallMat.uniforms.uA.value = 0.6 + 0.4 * ease((u - 1.6) / 1.0);
  sonar.forEach((r, i) => { const a = (u - 0.6 - i * 0.45); const v = a > 0 && a < 2.4 && u < 3.8; r.visible = v; const s = 0.5 + easeOut(a / 2.4) * 16; r.scale.setScalar(s); r.position.set(0, 0.05, 0); r.material.opacity = (1 - clamp(a / 2.4)) * 0.8; });
  invStairs.position.set(-4.5, 17.8, -6); invStairs.rotation.set(Math.PI, 0.5, 0);
  school.forEach((s, i) => { const lane = (i % 2 ? 1 : -1); const x = lane * (12 - ((u * 2.2 + i * 0.9) % 24)); const p = V(x + s.o.x * 0.3, 2.4 + s.o.y, -1.5 + s.o.z * 0.5); placeFish(s.f, p, V(p.x - lane * 1, p.y, p.z)); s.f.g.scale.setScalar(1); s.f.swim(t + s.ph, 1, 2.2); });
  rays.position.set(0, 18, -6);
}
function shot4(u, t) {   // DEPTH: top-down vertigo into a spiral staircase, the moon below
  setLook(PAL.abyss, 0.012, 0.4); skyU.uMoon.value = 0;
  show([spiral, moon, moonHalo, figure, giantA.g, giantB.g]);
  spiral.position.set(0, 0, 0); spiral.rotation.y = u * 0.12;
  moon.position.set(0, -78, 0); moon.rotation.y = u * 0.05; moonHalo.position.set(0, -76, 0);
  moonLight.intensity = 22; moonLight.position.set(0, -60, 0);
  const k = easeIO(u / 5.4);
  const h = lerp(22, 6, k); camFov = lerp(30, 64, k);                  // dolly-zoom
  camPos.set(0.01, h, 0.01); camTgt.set(0, -40, 0); camRoll = u * 0.18;
  const fa = 2.2 + u * 0.55, fy = -fa / 0.32 * 0.42;
  figure.position.set(Math.cos(fa) * 4.6, fy + 0.08, Math.sin(fa) * 4.6); figure.rotation.y = -fa - Math.PI / 2 + spiral.rotation.y; walk(figure, u * 1.5);
  figure.position.applyAxisAngle(V(0, 1, 0), -spiral.rotation.y);
  [giantA, giantB].forEach((f, i) => { const a = u * 0.35 * (i ? -1 : 1) + i * Math.PI; const p = V(Math.cos(a) * 16, -55, Math.sin(a) * 16); placeFish(f, p, V(Math.cos(a + 0.1 * (i ? -1 : 1)) * 16, -55, Math.sin(a + 0.1 * (i ? -1 : 1)) * 16)); f.g.scale.setScalar(0.5); f.g.updateMatrixWorld(true); f.swim(t, 1, 1); });
}
function shot5(u, t) {   // MEMORY: museum of glass spheres; a goldfish finds the old message
  setLook(PAL.museum, 0.05, 0.6);
  show([memories, heroOrb, goldfish.g, plinths, rays]);
  const k = easeIO(u / 4.6);
  const push = easeIO((u - 4.4) / 1.4);
  camPos.set(lerp(-5.5, 1.3, k), lerp(1.0, 0.3, k), lerp(4.5, 3.6, k) - push * 0.7); camTgt.set(lerp(-1, 1.5, k), lerp(0.2, 0.1, k), lerp(-3, -1.1, k)); camFov = lerp(44, 38, push); camRoll = 0.02 * Math.sin(u * 0.7);
  orbs.forEach((o, i) => { const b = o.userData.base; o.position.set(b.x, b.y + 0.12 * Math.sin(t * 0.8 + o.userData.ph), b.z); o.userData.obj.rotation.y = t * 0.3 + o.userData.ph; });
  heroOrb.position.set(1.9, 0.1 + 0.05 * Math.sin(t * 0.8), -1.4);
  const lit = u > 5.15;
  screen.material.color.setScalar(lit ? 1.0 : 0.35); warm.intensity = lit ? 2.5 : 0.6; warm.position.set(1.9, 0.2, -0.8);
  // goldfish path: drift through, stop before the phone, then turn to camera
  const g1 = easeIO(u / 3.8), turn = easeIO((u - 5.4) / 0.6);
  const gp = V(lerp(-4.5, 1.0, g1), lerp(0.7, 0.12, g1) + 0.04 * Math.sin(t * 2), lerp(-2.0, -0.95, g1));
  const look = V(gp.x + 1, gp.y - 0.05, gp.z - 0.4).lerp(V(camPos.x - 1.2, camPos.y, camPos.z), turn * 0.55);
  placeFish(goldfish, gp, look); goldfish.swim(t, lerp(1, 0.35, ease((u - 3.6) / 0.6)), 1.4);
  rays.position.set(0, 12, -4);
}
function shot6(u, t) {   // TITLE: two silver fish complete the sign
  setLook(PAL.final, 0.0, 0.5);
  show([emblem]);
  camPos.set(0, 0, 9.5); camTgt.set(0, 0, 0); camFov = 40; camRoll = 0;
  emblem.position.set(0, 1.9, 0); emblem.rotation.z = u * 0.15;
  const a = u * 1.4;
  const pa = V(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0), pb = V(Math.cos(a + Math.PI) * 1.6, Math.sin(a + Math.PI) * 1.6, 0);
  efA.g.position.copy(pa); efA.g.lookAt(V(Math.cos(a + 0.2) * 1.6, Math.sin(a + 0.2) * 1.6, 0).add(emblem.position).sub(emblem.position));
  efB.g.position.copy(pb); efB.g.lookAt(V(Math.cos(a + Math.PI + 0.2) * 1.6, Math.sin(a + Math.PI + 0.2) * 1.6, 0));
  efA.swim(t, 1, 1.5); efB.swim(t + 1, 1, 1.5);
  emblem.updateMatrixWorld(true);
  const n = emblemCord.pts.length - 1;
  for (let i = 0; i <= n; i++) { const s = i / n, aa = a + s * Math.PI - 0.15; emblemCord.pts[i].set(Math.cos(aa) * 0.6 * Math.sin(s * Math.PI) * 0.0 + Math.cos(a) * 1.6 * (1 - s) + Math.cos(a + Math.PI) * 1.6 * s, Math.sin(a) * 1.6 * (1 - s) + Math.sin(a + Math.PI) * 1.6 * s, 0.2 * Math.sin(s * Math.PI * 2 + t)); }
  emblemCord.update(() => 0.012);
  ring.scale.setScalar(easeOut(u / 0.8));
}
const SHOTS = [shot1, shot2, shot3, shot4, shot5, shot6];

// ------------------------------------------------------------------ overlay
const out = document.createElement('canvas'); out.width = OW; out.height = OH; const ctx = out.getContext('2d');
const tmp = document.createElement('canvas'); tmp.width = OW; tmp.height = OH; const tctx = tmp.getContext('2d');
const grains = []; for (let k = 0; k < 6; k++) { const c = document.createElement('canvas'); c.width = 540; c.height = 960; const g = c.getContext('2d'); const img = g.createImageData(540, 960); const r = mulberry32(300 + k); for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (r() - 0.5) * 100; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; } g.putImageData(img, 0, 0); grains.push(c); }
let LINES = [];
const CHAPTER = ['I — İKİLİK', 'II — ZITLIK', 'III — SEZGİ', 'IV — DERİNLİK', 'V — HAFIZA', 'V — HAFIZA'];
function wrap(c, text, maxW) { const words = text.split(' '), lines = []; let cur = ''; for (const w of words) { const tst = cur ? cur + ' ' + w : w; if (c.measureText(tst).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tst; } if (cur) lines.push(cur); return lines; }
function drawText(t) {
  // series label at the very start
  const la = clamp((t - 0.25) / 0.4) * clamp((3.6 - t) / 0.5);
  if (la > 0) { ctx.save(); ctx.globalAlpha = la; ctx.fillStyle = 'rgba(225,238,240,0.85)'; ctx.font = '600 22px Manrope'; ctx.letterSpacing = '7px'; ctx.textBaseline = 'top'; ctx.fillText('BURÇ SERİSİ  ·  01', 80, 110); ctx.fillStyle = 'rgba(225,238,240,0.5)'; ctx.fillText('PISCES', 80, 146); ctx.restore(); }
  LINES.forEach((l, i) => {
    if (t < l.start - 0.1 || t > l.end + 0.45) return;
    const a = clamp((t - l.start + 0.1) / 0.3) * clamp((l.end + 0.45 - t) / 0.3);
    ctx.save(); ctx.globalAlpha = a; ctx.textBaseline = 'alphabetic';
    ctx.font = 'italic 500 66px "Cormorant Garamond"'; const lines = wrap(ctx, l.text, 900); const lh = 74; const y0 = 1560 - (lines.length - 1) * lh;
    ctx.fillStyle = 'rgba(205,222,226,0.75)'; ctx.font = '600 20px Manrope'; ctx.letterSpacing = '6px'; ctx.fillText(CHAPTER[i], 82, y0 - 70);
    ctx.fillStyle = 'rgba(205,222,226,0.6)'; ctx.fillRect(82, y0 - 52, 60 * a, 1.5);
    ctx.letterSpacing = '0px'; ctx.font = 'italic 500 66px "Cormorant Garamond"'; ctx.shadowColor = 'rgba(0,10,14,0.85)'; ctx.shadowBlur = 24; ctx.fillStyle = '#eef6f7';
    lines.forEach((s, k) => ctx.fillText(s, 80, y0 + k * lh));
    ctx.restore();
  });
}
function drawTitle(u) {
  const k = easeOut((u - 0.15) / 0.8), k2 = ease((u - 0.6) / 0.6);
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = k;
  ctx.font = '500 112px Cinzel'; ctx.letterSpacing = `${lerp(50, 30, k)}px`; ctx.fillStyle = '#e6eef0'; ctx.shadowColor = 'rgba(160,210,220,0.35)'; ctx.shadowBlur = 30;
  ctx.fillText('PISCES', 540 + 15, 1290);
  ctx.letterSpacing = '0px'; ctx.globalAlpha = k2; ctx.shadowBlur = 0; ctx.font = 'italic 500 60px "Cormorant Garamond"'; ctx.fillStyle = 'rgba(230,240,242,0.9)';
  ctx.fillText('İki okyanus. Tek beden.', 540, 1400);
  ctx.font = '600 20px Manrope'; ctx.letterSpacing = '7px'; ctx.fillStyle = 'rgba(200,220,224,0.6)'; ctx.fillText('BURÇ SERİSİ  ·  BÖLÜM 01', 540 + 3, 1500);
  ctx.restore();
}
function drawGrade(t) {
  const v = ctx.createRadialGradient(540, 900, 380, 540, 960, 1300); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,4,6,0.7)'); ctx.fillStyle = v; ctx.fillRect(0, 0, OW, OH);
  const b = ctx.createLinearGradient(0, 1250, 0, 1920); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,6,8,0.6)'); ctx.fillStyle = b; ctx.fillRect(0, 1250, OW, 670);
  ctx.save(); ctx.globalAlpha = 0.075; ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(grains[Math.floor(t * FPS) % grains.length], 0, 0, OW, OH); ctx.restore();
}
function renderShot(si, t, target) {
  bloom.strength = 0.3; moonLight.intensity = 0; warm.intensity = 0; skyU.uMoon.value = 0; scene.environmentIntensity = 0.9; hemi.intensity = 0.55; sun.intensity = 2.4;
  [giantA, giantB].forEach(f => f.g.scale.setScalar(1));
  SHOTS[si](t - B[si], t);
  camera.position.copy(camPos); camera.fov = camFov; camera.updateProjectionMatrix(); camera.lookAt(camTgt); camera.rotateZ(camRoll); camera.updateMatrixWorld();
  sky.position.copy(camera.position); snow.position.copy(camTgt);
  rays.children.forEach(r => { r.rotation.z = 0.12 + 0.06 * Math.sin(t * 0.25 + r.userData.ph); });
  surfU.uCam.value.copy(camera.position); seabedU.uCam.value.copy(camera.position); seabedU.uFog.value.copy(scene.fog.color);
  composer.render();
  target.filter = 'contrast(1.06) saturate(0.92)'; target.drawImage(renderer.domElement, 0, 0, OW, OH); target.filter = 'none';
}
function renderAt(t) {
  for (const u of [skyU.uTime, surfU.uTime, seabedU.uTime, snow.material.uniforms.uTime]) u.value = t;
  let si = 0; for (let i = 0; i < 6; i++) if (t >= B[i]) si = i;
  renderShot(si, t, ctx);
  // cross-dissolve with a slow push across each cut
  for (let i = 1; i < 6; i++) {
    const d = t - B[i];
    if (Math.abs(d) < XF) {
      const x = ease((d + XF) / (2 * XF));          // share of the incoming shot
      if (d >= 0) {                                   // base = new shot, old one fades out while pushing in
        renderShot(i - 1, t, tctx); const s = 1 + x * 0.08;
        ctx.save(); ctx.globalAlpha = 1 - x; ctx.drawImage(tmp, OW * (1 - s) / 2, OH * (1 - s) / 2, OW * s, OH * s); ctx.restore();
      } else {                                        // base = old shot (pushing in), new one fades in
        tctx.drawImage(out, 0, 0); renderShot(i, t, ctx); const s = 1 + x * 0.08;
        ctx.save(); ctx.globalAlpha = 1 - x; ctx.drawImage(tmp, OW * (1 - s) / 2, OH * (1 - s) / 2, OW * s, OH * s); ctx.restore();
      }
    }
  }
  drawGrade(t);
  if (si < 5) drawText(t); else drawTitle(t - B[5]);
  if (t < 0.25) { ctx.fillStyle = `rgba(0,0,0,${1 - t / 0.25})`; ctx.fillRect(0, 0, OW, OH); }
  if (t > 29.55) { ctx.fillStyle = `rgba(0,0,0,${clamp((t - 29.55) / 0.45)})`; ctx.fillRect(0, 0, OW, OH); }
}
window.__dbg = { scene, bloom };
window.renderFrame = (f) => { renderAt(f / FPS); return out.toDataURL('image/jpeg', 0.93); };
window.renderTime = (t) => { renderAt(t); return out.toDataURL('image/jpeg', 0.93); };

(async () => {
  const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
  const EXT = 'U+0100-02AF,U+0304,U+0308,U+0329,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
  const faces = [];
  for (const [fam, dir, file, opts] of [
    ['Manrope', 'manrope', 'manrope-%s-600-normal', { weight: '600' }], ['Manrope', 'manrope', 'manrope-%s-700-normal', { weight: '700' }], ['Manrope', 'manrope', 'manrope-%s-500-normal', { weight: '500' }],
    ['Cinzel', 'cinzel', 'cinzel-%s-500-normal', { weight: '500' }],
    ['Cormorant Garamond', 'cormorant-garamond', 'cormorant-garamond-%s-500-italic', { weight: '500', style: 'italic' }],
  ]) for (const [sub, range] of [['latin', LAT], ['latin-ext', EXT]]) faces.push(new FontFace(fam, `url(./node_modules/@fontsource/${dir}/files/${file.replace('%s', sub)}.woff2)`, { ...opts, unicodeRange: range }));
  for (const f of faces) { await f.load(); document.fonts.add(f); }
  LINES = (await (await fetch('./build/lipsync.json')).json()).lines;
  drawPhone(false);
  // the message appears on the phone at 25.75 s
  const origShot5 = SHOTS[4];
  let msgShown = false;
  SHOTS[4] = (u, t) => { const want = t >= 25.75; if (want !== msgShown) { drawPhone(want); msgShown = want; } origShot5(u, t); };
  renderAt(1.0);
  window.ready = true;
})();
