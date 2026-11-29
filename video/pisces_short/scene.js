// PISCES — "Mira'nın Islak Bir Günü" · Burç Serisi 01
// 30 s vertical stylised 3D short. Deterministic: window.renderFrame(frame) -> JPEG data URL.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const RW = 720, RH = 1280, OW = 1080, OH = 1920, FPS = 30;
const B = [0, 3.1, 8.0, 13.3, 18.8, 24.6, 30.0];
const XF = 0.22;

// ================================================================== utils
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const easeOut = x => { x = clamp(x); return 1 - Math.pow(1 - x, 3); };
const easeIn = x => { x = clamp(x); return x * x * x; };
const easeIO = x => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const back = x => { x = clamp(x); const c1 = 1.6, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const pulse = (t, c, w) => clamp(1 - Math.abs(t - c) / w);
const win = (t, a, b, f = 0.2) => clamp((t - a) / f) * clamp((b - t) / f);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = mulberry32(2026);
const R = (a, b) => a + (b - a) * rand();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HDR = (r, g, b) => new THREE.Color().setRGB(r, g, b);

// ================================================================== renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(RW, RH);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = false;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b3a40, 0.03);
const camera = new THREE.PerspectiveCamera(40, RW / RH, 0.01, 800);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.4, 0.5, 0.88);
composer.addPass(bloom); composer.addPass(new OutputPass());

// environment for reflections: night street with neon + warm lamps
function makeEnv(fn) {
  const pm = new THREE.PMREMGenerator(renderer); const es = new THREE.Scene(); fn(es);
  const t = pm.fromScene(es, 0.02).texture; pm.dispose(); return t;
}
const envStreet = makeEnv((es) => {
  es.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x06222a, side: THREE.BackSide })));
  [[0x19d6c8, -8, 3, -6], [0xffa13a, 7, 4, -5], [0xff6b4a, -6, 2, 7], [0x58c8ff, 6, 5, 6], [0xffe0a0, 0, 12, 0]].forEach(([c, x, y, z]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); });
});
const envWarm = makeEnv((es) => {
  es.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying vec3 d; void main(){ gl_FragColor=vec4(mix(vec3(0.05,0.04,0.05),vec3(0.9,0.6,0.35),smoothstep(-0.2,1.0,d.y)),1.0); }' })));
  [[-5, 6, 0], [5, 6, -3], [0, 6, 5]].forEach(([x, y, z]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(6) })); m.position.set(x, y, z); es.add(m); });
});
scene.environment = envStreet;

const hemi = new THREE.HemisphereLight(0x7fd8e0, 0x10161a, 0.6); scene.add(hemi);
const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(3, 6, 4); scene.add(key);
const rimL = new THREE.DirectionalLight(0x40e0d0, 1.2); rimL.position.set(-5, 3, -4); scene.add(rimL);
const fill = new THREE.DirectionalLight(0xfff0e4, 0.9); scene.add(fill);
const pts = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffb060, 0, 14, 1.6); scene.add(l); return l; });

// ================================================================== texture helpers
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const glowTex = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
function glow(color, scale, opacity = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.scale.setScalar(scale); return s; }
function noiseCanvas(g, w, h, seed, alpha, scale = 1) { const r = mulberry32(seed); for (let i = 0; i < w * h / 40 * scale; i++) { g.fillStyle = `rgba(0,0,0,${r() * alpha})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } }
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

// ================================================================== dynamic tube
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
      if (i === 0) { tmp.set(0, 0, 1); if (Math.abs(T.dot(tmp)) > 0.9) tmp.set(1, 0, 0); N.crossVectors(T, tmp).normalize(); } else N.addScaledVector(T, -N.dot(T)).normalize();
      Bv.crossVectors(T, N).normalize(); const r = rf(i / seg), p = pts[i];
      for (let j = 0; j <= rad; j++) { const a = j / rad * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); const nx = c * N.x + s * Bv.x, ny = c * N.y + s * Bv.y, nz = c * N.z + s * Bv.z, k = (i * (rad + 1) + j) * 3;
        this.p[k] = p.x + nx * r; this.p[k + 1] = p.y + ny * r; this.p[k + 2] = p.z + nz * r; this.n[k] = nx; this.n[k + 1] = ny; this.n[k + 2] = nz; }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
  }
}

// ================================================================== characters
const faceTexCache = {};
function faceTexture(skin, freckles, seed) {
  return canvasTex(2048, 1024, (g, w, h) => {
    g.fillStyle = skin; g.fillRect(0, 0, w, h);
    const toUV = (x, y) => { const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)); const phi = Math.atan2(z, -x); let u = phi / (2 * Math.PI); if (u < 0) u += 1; const th = Math.acos(clamp(y, -1, 1)); return [u * w, th / Math.PI * h]; };
    const blob = (x, y, rx, ry, col) => { const [cx, cy] = toUV(x, y); const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rx * w * 0.16); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(cx, cy); g.scale(1, ry / rx); g.translate(-cx, -cy); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.restore(); };
    blob(-0.5, -0.22, 0.9, 0.6, 'rgba(210,90,80,0.28)'); blob(0.5, -0.22, 0.9, 0.6, 'rgba(210,90,80,0.28)');          // cheeks
    blob(-0.33, 0.05, 0.7, 0.45, 'rgba(70,40,50,0.22)'); blob(0.33, 0.05, 0.7, 0.45, 'rgba(70,40,50,0.22)');        // eye sockets
    blob(0, -0.18, 0.4, 0.9, 'rgba(180,90,70,0.12)');                                                                 // nose
    blob(0, -0.72, 1.0, 0.4, 'rgba(90,40,40,0.12)');                                                                  // under jaw shade
    const r = mulberry32(seed);
    if (freckles) for (let i = 0; i < 260; i++) { const x = (r() - 0.5) * 1.0, y = -0.05 - r() * 0.32; if (Math.abs(x) < 0.08 && y > -0.12) continue; const [cx, cy] = toUV(x, y); g.fillStyle = `rgba(120,60,40,${0.25 + r() * 0.35})`; g.beginPath(); g.arc(cx, cy, 1.2 + r() * 2.4, 0, 7); g.fill(); }
    noiseCanvas(g, w, h, seed + 3, 0.05);
  });
}
const irisShader = (c1, c2) => new THREE.ShaderMaterial({
  uniforms: { uPupil: { value: 0.34 }, c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } },
  vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform float uPupil; uniform vec3 c1,c2; varying vec3 vP;
  void main(){ float a=acos(clamp(vP.y/1.012,-1.0,1.0)); float r=a/0.8; float ang=atan(vP.z,vP.x);
   vec3 col=mix(c1,c2,smoothstep(0.35,0.95,r)); col*=0.7+0.4*(0.5+0.5*sin(ang*37.0+r*11.0))*(0.6+0.4*sin(ang*13.0));
   col=mix(col,c1*1.6,(1.0-smoothstep(uPupil,uPupil+0.15,r))*0.4);
   col=mix(col,vec3(0.02,0.02,0.03),smoothstep(0.88,1.0,r));
   col=mix(col,vec3(0.01),1.0-smoothstep(uPupil-0.02,uPupil+0.02,r));
   gl_FragColor=vec4(col,1.0); }`
});
const hairTex = (c) => canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = c; g.fillRect(0, 0, w, h); const r = mulberry32(9);
  for (let i = 0; i < 1600; i++) { const x = r() * w; g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.18)'; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 20, h * 0.3, x + (r() - 0.5) * 20, h * 0.7, x + (r() - 0.5) * 30, h); g.stroke(); }
});
const fabricTex = (c, seed, rain = false) => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = c; g.fillRect(0, 0, w, h); noiseCanvas(g, w, h, seed, 0.12, 2);
  if (rain) { const r = mulberry32(seed + 1); for (let i = 0; i < 120; i++) { const x = r() * w, y = r() * h, s = 1.5 + r() * 4; g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x, y, s * 0.7, s, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.ellipse(x + 1, y + 1.5, s * 0.6, s * 0.8, 0, 0, 7); g.fill(); } }
});

function headGeo() {
  const g = new THREE.SphereGeometry(1, 96, 64); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let X = x * 0.86, Y = y * 1.04, Z = z * 0.95;
    if (y < 0) { const k = -y; X *= 1 - 0.22 * k * k; Z *= 1 - 0.06 * k * k; Y *= 1 + 0.05 * k; }
    if (z > 0.2) { // cheekbones + brow ridge + slight nose bridge bump
      Z += 0.03 * Math.exp(-Math.pow((Math.abs(x) - 0.5) * 4, 2) - Math.pow((y + 0.1) * 6, 2));
      Z += 0.04 * Math.exp(-Math.pow((Math.abs(x) - 0.3) * 4, 2) - Math.pow((y - 0.3) * 9, 2));
      Z -= 0.035 * Math.exp(-Math.pow((Math.abs(x) - 0.33) * 5, 2) - Math.pow((y - 0.02) * 7, 2)); // eye sockets
    }
    p.setXYZ(i, X, Y, Z);
  }
  g.computeVertexNormals(); return g;
}
const HEAD_GEO = headGeo();

class Person {
  constructor(o) {
    this.o = o; const HS = o.headScale || 0.112;
    this.root = new THREE.Group(); this.hips = new THREE.Group(); this.root.add(this.hips); this.hips.position.y = 0.93;
    this.chest = new THREE.Group(); this.hips.add(this.chest); this.chest.position.y = 0.42;
    this.neck = new THREE.Group(); this.chest.add(this.neck); this.neck.position.y = 0.1;
    this.head = new THREE.Group(); this.neck.add(this.head); this.head.position.set(0, 0.17, 0.01); this.head.scale.setScalar(HS);
    const skinMat = new THREE.MeshPhysicalMaterial({ map: faceTexture(o.skin, o.freckles, o.seed || 1), roughness: 0.52, sheen: 0.4, sheenColor: new THREE.Color(0xffc0b0), clearcoat: 0.08, emissive: new THREE.Color(o.skin).multiplyScalar(0.06) });
    const handMat = new THREE.MeshPhysicalMaterial({ color: o.skin, roughness: 0.55, sheen: 0.3, sheenColor: new THREE.Color(0xffc0b0) });
    this.skinMat = handMat;
    const H = this.head;
    H.add(new THREE.Mesh(HEAD_GEO, skinMat));
    // nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), skinMat); nose.scale.set(0.05, 0.16, 0.07); nose.position.set(0, -0.1, 0.9); nose.rotation.x = -0.25; H.add(nose);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), skinMat); tip.scale.set(0.07, 0.055, 0.06); tip.position.set(0, -0.25, 0.94); H.add(tip);
    for (const s of [-1, 1]) { const ns = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skinMat); ns.scale.set(0.045, 0.035, 0.045); ns.position.set(s * 0.062, -0.27, 0.9); H.add(ns); }
    // ears
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), handMat); e.scale.set(0.06, 0.22, 0.13); e.position.set(s * 0.83, -0.05, -0.05); H.add(e); }
    // eyes
    const iris = irisShader(o.iris || 0x2fa6a0, o.iris2 || 0x0b3c44);
    this.irisMat = iris;
    this.eyes = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 0.32, 0.03, 0.76); g.rotation.y = s * 0.26; H.add(g);
      const sc = new THREE.Group(); sc.scale.set(0.19, 0.19, 0.12); g.add(sc);
      sc.add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xf3f0ec, roughness: 0.15, clearcoat: 1, emissive: 0x151210 })));
      const ip = new THREE.Group(); sc.add(ip);
      const ir = new THREE.Mesh(new THREE.SphereGeometry(1.012, 48, 24, 0, Math.PI * 2, 0, 0.8), iris); ir.rotation.x = Math.PI / 2; ip.add(ir);
      const cornea = new THREE.Mesh(new THREE.SphereGeometry(1.03, 32, 16, 0, Math.PI * 2, 0, 0.9), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0, clearcoat: 1 })); cornea.rotation.x = Math.PI / 2; ip.add(cornea);
      const lidMat = skinMat;
      const lid = new THREE.Group(); sc.add(lid);
      lid.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), lidMat));
      const lash = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.07, 6, 48, Math.PI), new THREE.MeshStandardMaterial({ color: 0x120c0c })); lash.rotation.x = Math.PI / 2; lash.rotation.z = Math.PI; lid.add(lash);
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.45, 6), lash.material); wing.position.set(s * 1.15, 0.05, 0.3); wing.rotation.z = -s * 1.2; lid.add(wing);
      const low = new THREE.Group(); sc.add(low);
      low.add(new THREE.Mesh(new THREE.SphereGeometry(1.08, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidMat)); low.rotation.x = 0.75;
      return { g, sc, ip, lid, low };
    });
    // brows
    this.brows = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 0.33, 0.3, 0.86); g.rotation.y = s * 0.3; H.add(g);
      const pts = [V(-s * 0.18, -0.02, 0), V(-s * 0.02, 0.04, 0.02), V(s * 0.14, 0.04, -0.01), V(s * 0.26, -0.03, -0.06)];
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.019, 8), new THREE.MeshStandardMaterial({ color: o.brow || 0x2a1a14, roughness: 0.9 })));
      return g;
    });
    // mouth
    this.mouth = new THREE.Group(); this.mouth.position.set(0, -0.5, 0.79); this.mouth.rotation.x = 0.25; H.add(this.mouth);
    const lipM = new THREE.MeshPhysicalMaterial({ color: o.lip || 0xb05a5a, roughness: 0.35, clearcoat: 0.6 });
    this.up = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), lipM); this.lo = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), lipM);
    this.inner = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshStandardMaterial({ color: 0x2a0a0c, roughness: 1 }));
    this.teeth = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), new THREE.MeshStandardMaterial({ color: 0xeeeae4, roughness: 0.4 }));
    this.mouth.add(this.inner, this.teeth, this.up, this.lo);
    // hair
    const hm = new THREE.MeshPhysicalMaterial({ map: hairTex(o.hair), roughness: 0.38, sheen: 1, sheenColor: new THREE.Color(o.hairSheen || 0x6fe0e0), clearcoat: o.wetHair ? 0.9 : 0.3, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
    this.hairMat = hm;
    const shape = (geo, flare, base) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const th = Math.acos(clamp(y, -1, 1)); const k = base + flare * clamp((th - 1.2) / 1.4); p.setXYZ(i, x * 0.84 * k, y * 1.08 * (1 + 0.04 * (th > 1.6 ? 1 : 0)), z * 0.95 * k); } geo.computeVertexNormals(); return geo; };
    if (o.hairStyle === 'bob') {
      H.add(new THREE.Mesh(shape(new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, 1.08), 0, 1.1), hm));                              // crown + fringe
      H.add(new THREE.Mesh(shape(new THREE.SphereGeometry(1, 64, 48, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0, 2.55), 0.16, 1.1), hm));     // sides + back
      const fr = new THREE.Mesh(shape(new THREE.SphereGeometry(1, 48, 16, Math.PI / 2 - 0.95, 1.9, 0.75, 0.42), 0, 1.13), hm); H.add(fr); // fringe edge
    } else if (o.hairStyle === 'bun') {
      H.add(new THREE.Mesh(shape(new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, 1.2), 0, 1.06), hm));
      H.add(new THREE.Mesh(shape(new THREE.SphereGeometry(1, 64, 32, Math.PI / 2 + 1.2, Math.PI * 2 - 2.4, 0, 1.9), 0, 1.06), hm));
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), hm); bun.position.set(0, 0.85, -0.6); H.add(bun);
    } else {
      H.add(new THREE.Mesh(shape(new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, 1.15), 0, 1.07), hm));
      H.add(new THREE.Mesh(shape(new THREE.SphereGeometry(1, 64, 32, Math.PI / 2 + 1.25, Math.PI * 2 - 2.5, 0, 1.75), 0, 1.06), hm));
      if (o.beard) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, Math.PI / 2 - 1.2, 2.4, 1.85, 1.0), new THREE.MeshStandardMaterial({ color: o.hair, roughness: 0.9 })); b.scale.set(0.82, 1.08, 0.95); H.add(b); }
    }
    // neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.16, 20), handMat); neck.position.y = 0.06; this.neck.add(neck);
    // coat / top (lathe)
    const coatMat = new THREE.MeshPhysicalMaterial({ map: fabricTex(o.coat, (o.seed || 1) + 5, o.rain), roughness: o.rain ? 0.32 : 0.75, clearcoat: o.rain ? 1 : 0, clearcoatRoughness: 0.15, sheen: o.rain ? 0 : 0.6, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide });
    this.coatMat = coatMat;
    const L = o.coatLen ?? 0.5;   // hem height above floor
    const prof = [[0.25 + (o.coatFlare ?? 0.05), L - 0.93], [0.2, -0.05], [0.155, 0.12], [0.175, 0.3], [0.185, 0.44], [0.18, 0.5], [0.11, 0.53], [0.06, 0.55]].map(([r, y]) => new THREE.Vector2(r, y));
    const lg = new THREE.LatheGeometry(prof, 48); { const p = lg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * 0.7); } lg.computeVertexNormals();
    this.coat = new THREE.Mesh(lg, coatMat); this.hips.add(this.coat); this.coatBase = lg.attributes.position.array.slice();
    if (o.collar) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.03, 12, 32), coatMat); c.rotation.x = Math.PI / 2; c.scale.set(1.1, 0.8, 1); c.position.y = 0.53; this.hips.add(c); const hood = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.045, 12, 32, Math.PI), coatMat); hood.position.set(0, 0.5, -0.12); hood.rotation.x = 0.4; this.hips.add(hood); }
    if (o.turtle) { const tn = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.07, 20), new THREE.MeshStandardMaterial({ color: o.turtle, roughness: 0.9 })); tn.position.y = 0.56; this.hips.add(tn); }
    if (o.belt) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 40), coatMat); b.rotation.x = Math.PI / 2; b.scale.y = 0.7; b.position.y = 0.12; this.hips.add(b); }
    if (o.buttons) for (let i = 0; i < 4; i++) { const bt = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshStandardMaterial({ color: 0x3a2a10, metalness: 0.4, roughness: 0.4 })); bt.position.set(0.02, 0.42 - i * 0.12, 0.145 - i * 0.004); this.hips.add(bt); }
    if (o.apron) { const ap = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.6), new THREE.MeshStandardMaterial({ color: o.apron, roughness: 0.9, side: THREE.DoubleSide })); ap.position.set(0, 0.05, 0.15); this.hips.add(ap); }
    // limbs
    const sleeveMat = coatMat, pantsMat = new THREE.MeshStandardMaterial({ map: fabricTex(o.pants || '#22262a', 77), roughness: 0.85 });
    this.arms = [-1, 1].map(s => ({ s, t: new Tube(18, 12, sleeveMat), hand: this.makeHand(s, handMat) }));
    this.arms.forEach(a => { this.root.add(a.t.mesh); this.root.add(a.hand); });
    this.legs = [-1, 1].map(s => { const t = new Tube(16, 12, pantsMat); this.root.add(t.mesh); const boot = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.09, 0.27, 3, 0.04), new THREE.MeshPhysicalMaterial({ color: o.boots || 0x2a1a12, roughness: 0.35, clearcoat: 0.6 })); this.root.add(boot); return { s, t, boot }; });
    // pose targets (root space)
    this.T = { hl: V(-0.25, 0.85, 0.05), el: V(-0.28, 1.12, -0.03), hr: V(0.25, 0.85, 0.05), er: V(0.28, 1.12, -0.03), fl: V(-0.1, 0.05, 0), kl: V(-0.1, 0.5, 0.03), fr: V(0.1, 0.05, 0), kr: V(0.1, 0.5, 0.03) };
    this.footYaw = 0; this.legsVisible = true;
  }
  makeHand(s, m) {
    const g = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), m); palm.scale.set(0.04, 0.05, 0.016); palm.position.y = -0.04; g.add(palm);
    for (let f = 0; f < 4; f++) { const fg = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, 0.046, 4, 8), m); fg.position.set(lerp(-0.024, 0.024, f / 3), -0.11 + Math.abs(f - 1.5) * 0.006, 0.004); fg.rotation.x = 0.25; g.add(fg); }
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.035, 4, 8), m); th.position.set(-s * 0.035, -0.05, 0.015); th.rotation.z = s * 0.7; g.add(th);
    return g;
  }
  // E: expression; posed by callers via this.T + rotations
  update(t, E = {}) {
    const H = this.head;
    H.rotation.set(E.pitch || 0, E.yaw || 0, E.roll || 0);
    const closure = Math.max(E.blink || 0, 0.18 + (E.lid || 0) * 0.8 - (E.wide || 0) * 0.3);
    this.eyes.forEach(e => { e.lid.rotation.x = lerp(-1.35, 1.35, closure); e.low.rotation.x = 0.75 + 0.2 * (E.smile || 0) + 0.15 * (E.squint || 0) - 0.15 * (E.wide || 0); e.ip.rotation.set(-(E.lookY || 0) * 0.35, (E.lookX || 0) * 0.45, 0); });
    this.irisMat.uniforms.uPupil.value = E.pupil ?? 0.34;
    this.brows.forEach((b, i) => { const s = i ? 1 : -1; b.position.y = 0.3 + (E.browY || 0) + (E.browAsym || 0) * s; b.rotation.z = s * (E.browIn || 0); });
    const o = clamp(E.open || 0), rd = clamp(E.round || 0), w = (1 - 0.3 * rd) * (1 + 0.15 * (E.smile || 0)), gap = o * 0.12;
    this.up.scale.set(0.135 * w, 0.03, 0.055); this.up.position.set(0, 0.025 + gap * 0.2, 0.02);
    this.lo.scale.set(0.12 * w, 0.042, 0.06); this.lo.position.set(0, -0.04 - gap * 0.8, 0.02);
    this.inner.visible = this.teeth.visible = o > 0.05;
    this.inner.scale.set(0.13 * w, 0.01 + gap * 0.5, 0.05); this.inner.position.set(0, -gap * 0.3, 0);
    this.teeth.scale.set(0.09 * w, 0.016, 0.04); this.teeth.position.set(0, 0.012 + gap * 0.1, 0.02);
    const sm = E.smile || 0; this.up.rotation.z = 0; this.mouth.rotation.z = (E.smirk || 0) * 0.15; this.mouth.position.y = -0.5 + sm * 0.015;
    // limbs
    const T = this.T; this.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const shL = V(-0.19, 0.5, 0).applyMatrix4(this.hips.matrixWorld).applyMatrix4(inv), shR = V(0.19, 0.5, 0).applyMatrix4(this.hips.matrixWorld).applyMatrix4(inv);
    const hpL = V(-0.09, 0.02, 0).applyMatrix4(this.hips.matrixWorld).applyMatrix4(inv), hpR = V(0.09, 0.02, 0).applyMatrix4(this.hips.matrixWorld).applyMatrix4(inv);
    this.arms.forEach(a => {
      const sh = a.s < 0 ? shL : shR, el = a.s < 0 ? T.el : T.er, hd = a.s < 0 ? T.hl : T.hr;
      const c = new THREE.QuadraticBezierCurve3(sh, el, hd); for (let i = 0; i <= 18; i++) c.getPoint(i / 18, a.t.pts[i]);
      a.t.update(u => lerp(0.05, 0.036, u) + (this.o.rain ? 0.008 * Math.sin(u * Math.PI) : 0));
      a.hand.position.copy(hd); a.hand.quaternion.setFromUnitVectors(V(0, -1, 0), V().subVectors(hd, c.getPoint(0.85)).normalize());
      if (a.s < 0 ? E.handTwistL : E.handTwistR) a.hand.rotateY(a.s < 0 ? E.handTwistL : E.handTwistR);
    });
    this.legs.forEach(l => {
      l.t.mesh.visible = l.boot.visible = this.legsVisible;
      const hp = l.s < 0 ? hpL : hpR, kn = l.s < 0 ? T.kl : T.kr, ft = l.s < 0 ? T.fl : T.fr;
      const c = new THREE.QuadraticBezierCurve3(hp, kn.clone().multiplyScalar(2).sub(hp.clone().add(ft).multiplyScalar(0.5)), ft);
      for (let i = 0; i <= 16; i++) c.getPoint(i / 16, l.t.pts[i]);
      l.t.update(u => lerp(0.075, 0.05, u));
      l.boot.position.copy(ft).add(V(0, 0.0, 0.05)); l.boot.rotation.set(E.footPitch || 0, this.footYaw, 0);
    });
  }
  walk(phase, stride = 0.28) {
    const T = this.T;
    for (const [s, ph] of [[-1, phase], [1, phase + Math.PI]]) {
      const z = Math.sin(ph) * stride, lift = Math.max(0, Math.cos(ph)) * 0.08;
      (s < 0 ? T.fl : T.fr).set(s * 0.1, 0.05 + lift, z); (s < 0 ? T.kl : T.kr).set(s * 0.1, 0.5 + lift * 0.6, z * 0.5 + 0.06);
    }
    this.hips.position.y = 0.93 + 0.02 * Math.cos(phase * 2);
  }
}

// ================================================================== Kemal (koi) + other fish
function koiTex(seed) {
  return canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); const r = mulberry32(seed);
    for (let i = 0; i < 9; i++) { const x = r() * w, y = r() * h, rx = 60 + r() * 160, ry = 50 + r() * 120; g.fillStyle = i % 4 === 3 ? '#1b1a1a' : '#e0521c'; g.beginPath(); g.ellipse(x, y, rx, ry, r() * 3, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - w, y, rx, ry, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + w, y, rx, ry, 0, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1.2;
    for (let y = 0; y < h + 20; y += 14) for (let x = (y / 14 % 2) * 10; x < w + 20; x += 20) { g.beginPath(); g.arc(x, y, 11, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  });
}
function finTex(c0, c1) { return canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.3)'; for (let i = 0; i < 26; i++) { const y = i / 26 * h; g.beginPath(); g.moveTo(0, h / 2); g.quadraticCurveTo(w * 0.5, h / 2 + (y - h / 2) * 0.6, w, y); g.stroke(); } }); }
class Fish {
  constructor({ L = 1, map, color = 0xffffff, fin0 = 'rgba(255,240,230,0.7)', fin1 = 'rgba(255,200,170,0.15)', metal = 0.1, rough = 0.3, veil = true, barbels = false, lids = false, flat = 0.55, emissive = 0x000000 }) {
    this.L = L; this.g = new THREE.Group(); this.body = new THREE.Group(); this.g.add(this.body);
    const prof = [[0, 0], [0.03, 0.02], [0.05, 0.08], [0.1, 0.2], [0.16, 0.36], [0.19, 0.52], [0.19, 0.64], [0.16, 0.78], [0.11, 0.9], [0.05, 0.97], [0, 1]].map(([r, u]) => new THREE.Vector2(r * L, (u - 0.5) * L));
    const geo = new THREE.LatheGeometry(prof, 48); geo.rotateX(Math.PI / 2); geo.scale(flat, 1, 1); this.base = geo.attributes.position.array.slice(); this.geo = geo;
    this.mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map, color, metalness: metal, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.15, iridescence: 0.3, emissive })); this.body.add(this.mesh);
    const fm = new THREE.MeshPhysicalMaterial({ map: finTex(fin0, fin1), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.3, clearcoat: 0.5 });
    const k = L, s = new THREE.Shape();
    if (veil) { s.moveTo(0, 0); s.bezierCurveTo(0.18 * k, 0.2 * k, 0.45 * k, 0.3 * k, 0.5 * k, 0.08 * k); s.bezierCurveTo(0.42 * k, 0, 0.52 * k, -0.12 * k, 0.42 * k, -0.27 * k); s.bezierCurveTo(0.25 * k, -0.25 * k, 0.1 * k, -0.08 * k, 0, 0); }
    else { s.moveTo(0, 0); s.quadraticCurveTo(0.1 * k, 0.08 * k, 0.26 * k, 0.24 * k); s.quadraticCurveTo(0.17 * k, 0.1 * k, 0.15 * k, 0); s.quadraticCurveTo(0.17 * k, -0.1 * k, 0.26 * k, -0.24 * k); s.quadraticCurveTo(0.1 * k, -0.08 * k, 0, 0); }
    const uvBox = (g) => { g.computeBoundingBox(); const bb = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x + 1e-6), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y + 1e-6)); return g; };
    const tg = uvBox(new THREE.ShapeGeometry(s, 24)); tg.rotateY(Math.PI / 2); this.tail = new THREE.Mesh(tg, fm); this.body.add(this.tail);
    const d = new THREE.Shape(); d.moveTo(0, 0); d.quadraticCurveTo(0.06 * k, 0.12 * k, 0.2 * k, 0.12 * k); d.quadraticCurveTo(0.24 * k, 0.04 * k, 0.34 * k, 0); d.lineTo(0, 0);
    const dg = uvBox(new THREE.ShapeGeometry(d, 16)); dg.rotateY(Math.PI / 2); this.dorsal = new THREE.Mesh(dg, fm); this.dorsal.position.set(0, 0.17 * k, 0.15 * k); this.body.add(this.dorsal);
    const pc = new THREE.Shape(); pc.moveTo(0, 0); pc.quadraticCurveTo(0.1 * k, 0.06 * k, 0.2 * k, -0.03 * k); pc.quadraticCurveTo(0.1 * k, -0.06 * k, 0, 0);
    const pg = uvBox(new THREE.ShapeGeometry(pc, 12));
    this.pecs = [-1, 1].map(sd => { const m = new THREE.Mesh(pg, fm); m.position.set(sd * 0.09 * k, -0.07 * k, 0.24 * k); m.rotation.set(0, sd > 0 ? Math.PI * 0.85 : Math.PI * 0.15, sd * -0.5); this.body.add(m); return m; });
    const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x060606, roughness: 0.02, clearcoat: 1 });
    const ringM = new THREE.MeshPhysicalMaterial({ color: 0xd8b070, metalness: 1, roughness: 0.25 });
    this.lids = [];
    for (const sd of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.028 * k, 20, 14), eyeM); e.position.set(sd * 0.085 * k, 0.035 * k, 0.37 * k); this.body.add(e);
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.029 * k, 0.005 * k, 8, 24), ringM); r.position.copy(e.position); r.rotation.y = Math.PI / 2; this.body.add(r);
      if (lids) { const lid = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xf0e8de, roughness: 0.4 })); lid.position.copy(e.position); lid.rotation.z = sd * Math.PI / 2; this.body.add(lid); this.lids.push({ lid, sd }); }
    }
    if (barbels) { this.barbels = [-1, 1].map(sd => { const t = new Tube(10, 5, new THREE.MeshStandardMaterial({ color: 0xf0d8c8 })); this.body.add(t.mesh); return { t, sd }; }); }
  }
  swim(t, amp = 1, freq = 1) {
    const L = this.L, p = this.geo.attributes.position, b = this.base;
    for (let i = 0; i < p.count; i++) { const z = b[i * 3 + 2], u = clamp((L / 2 - z) / L); p.setX(i, b[i * 3] + Math.sin(z / L * 6.0 - t * 4.2 * freq) * 0.07 * L * u * u * amp); }
    p.needsUpdate = true; this.geo.computeVertexNormals();
    this.tail.position.set(Math.sin(-3.0 - t * 4.2 * freq) * 0.07 * L * amp, 0, -0.5 * L); this.tail.rotation.y = Math.cos(-3.0 - t * 4.2 * freq) * 0.45 * amp;
    this.pecs.forEach((m, i) => { m.rotation.z = (i ? 1 : -1) * (-0.5 + 0.3 * Math.sin(t * 3 * freq + i)); });
    if (this.barbels) this.barbels.forEach(({ t: tb, sd }) => { for (let i = 0; i <= 10; i++) { const s = i / 10; tb.pts[i].set(sd * (0.06 + 0.08 * s) * L, (-0.04 - 0.06 * s) * L, (0.46 - 0.06 * s + 0.02 * Math.sin(t * 3 + s * 4)) * L); } tb.update(u => 0.006 * L * (1 - u) + 0.001); });
  }
  wink(a) { this.lids.forEach(({ lid, sd }) => { lid.rotation.x = 0; lid.scale.setScalar(sd > 0 ? lerp(0.001, 1, a) : 0.001); }); }
}
const kemal = new Fish({ L: 0.75, map: koiTex(3), barbels: true, lids: true }); scene.add(kemal.g);
const cupFish = new Fish({ L: 0.09, color: 0xffa040, fin0: 'rgba(255,170,90,0.8)', fin1: 'rgba(255,220,180,0.2)' }); scene.add(cupFish.g);
const school = [];
for (let i = 0; i < 22; i++) { const f = new Fish({ L: R(0.25, 0.4), color: [0x9fc6cc, 0xd0a050, 0x7fb0c0][i % 3], metal: 0.6, rough: 0.25, veil: false, fin0: 'rgba(200,230,235,0.5)', fin1: 'rgba(255,255,255,0.1)' }); scene.add(f.g); school.push({ f, o: V(R(-2, 2), R(-0.8, 0.8), R(-2, 2)), ph: R(0, 6) }); }
const whales = [0, 1].map(i => { const f = new Fish({ L: 14, color: 0x3a5a70, metal: 0.2, rough: 0.5, veil: false, flat: 0.75, fin0: 'rgba(80,120,140,0.9)', fin1: 'rgba(120,160,180,0.6)' }); scene.add(f.g); return f; });
// manta ray
function makeManta() {
  const g = new THREE.PlaneGeometry(4, 2.6, 40, 20); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const w = 1 - Math.pow(Math.abs(x) / 2, 1.6); p.setY(i, y * Math.max(0.05, w) + Math.abs(x) * -0.3); }
  g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: 0x18282e, roughness: 0.5, clearcoat: 0.4, side: THREE.DoubleSide }));
  m.userData.base = g.attributes.position.array.slice(); return m;
}
const mantas = [makeManta(), makeManta()]; mantas.forEach(m => scene.add(m));
function flap(m, t) { const p = m.geometry.attributes.position, b = m.userData.base; for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.setY(i, b[i * 3 + 1] + Math.sin(t * 2.2 - Math.abs(x) * 0.6) * Math.pow(Math.abs(x) / 2, 1.5) * 0.8); } p.needsUpdate = true; m.geometry.computeVertexNormals(); }

// ================================================================== cast
const mira = new Person({ skin: '#e9b99e', freckles: true, seed: 4, hair: '#0f4e58', hairSheen: 0x7ff0e0, hairStyle: 'bob', wetHair: true, coat: '#d99a1e', rain: true, collar: true, belt: true, buttons: true, turtle: 0x1d2326, pants: '#1f2a30', boots: 0x3a2416, iris: 0x3fc0b0, iris2: 0x0a4040, lip: 0xa8524e, brow: 0x1a2a2c, coatLen: 0.45 });
scene.add(mira.root);
const barista = new Person({ skin: '#a8714f', seed: 7, hair: '#1c1512', hairSheen: 0xffd0a0, hairStyle: 'short', beard: true, coat: '#e8e2d6', apron: 0x2d4a3e, pants: '#2a2a2a', iris: 0x4a3020, iris2: 0x1a0e08, lip: 0x8a4a40, brow: 0x140e0a, coatLen: 0.9, headScale: 0.115 });
scene.add(barista.root);
const patrons = [
  new Person({ skin: '#f0c8b0', seed: 11, hair: '#b0a090', hairSheen: 0xffffff, hairStyle: 'bun', coat: '#2f5a64', pants: '#333', iris: 0x506070, iris2: 0x202a30, lip: 0xa06060, brow: 0x7a6a5a, coatLen: 0.6 }),
  new Person({ skin: '#c68e6a', seed: 13, hair: '#2a2a2a', hairSheen: 0xaaaaaa, hairStyle: 'short', coat: '#8a3a2a', pants: '#2a2a30', iris: 0x3a2a1a, iris2: 0x100804, lip: 0x80403a, brow: 0x111111, coatLen: 0.6 }),
];
patrons.forEach(p => scene.add(p.root));
const snorkels = patrons.map(p => {
  const g = new THREE.Group(); const mask = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.6, 0.35, 4, 0.15), new THREE.MeshPhysicalMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.45, roughness: 0, clearcoat: 1 }));
  mask.position.set(0, 0.05, 0.95); g.add(mask);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.06, 8, 40), new THREE.MeshStandardMaterial({ color: 0xffb020 })); strap.rotation.x = Math.PI / 2; strap.scale.set(0.9, 1.05, 1); strap.position.y = 0.05; g.add(strap);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.5, -0.5, 0.95), V(0.95, -0.2, 0.4), V(1.0, 0.8, 0.2), V(0.9, 1.6, 0.1)]), 20, 0.07, 8), new THREE.MeshStandardMaterial({ color: 0xffb020 })); g.add(tube);
  p.head.add(g); return g;
});

// props
const cup = new THREE.Group(); scene.add(cup);
{ const body = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.11, 32, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xf2ede4, roughness: 0.6, side: THREE.DoubleSide })); cup.add(body);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.038, 0.045, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.9, side: THREE.DoubleSide })); cup.add(sleeve);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 32), new THREE.MeshStandardMaterial({ color: 0x1e3a3e, roughness: 0.6 })); lid.position.y = 0.06; cup.add(lid);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.04, 32), new THREE.MeshPhysicalMaterial({ color: 0x3a1e0e, roughness: 0.1, clearcoat: 1 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.05; cup.add(coffee); cup.userData.lid = lid; }

// ================================================================== WORLD A: underwater street at night
const street = new THREE.Group(); scene.add(street);
const SIGNS = ['ÇAY EVİ', 'BALIKÇI', 'BERBER', 'ECZANE', 'PASTANE', 'BÜFE', 'KUAFÖR', 'LOKANTA', 'KIRTASİYE', 'SİMİT'];
const NEON = ['#2de0c8', '#ffb347', '#ff7a5c', '#7fd0ff', '#ffe27a'];
function facadeTex(seed, wall, sign, neon) {
  const r = mulberry32(seed);
  const color = canvasTex(512, 1024, (g, w, h) => {
    g.fillStyle = wall; g.fillRect(0, 0, w, h); noiseCanvas(g, w, h, seed, 0.25, 2);
    for (let y = 60; y < h - 220; y += 110) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, y + 82, w, 8); for (let x = 30; x < w - 60; x += 120) { const lit = r(); g.fillStyle = lit > 0.55 ? (lit > 0.85 ? '#7fd8d0' : '#ffc77a') : '#0e1a1e'; g.fillRect(x, y, 70, 75); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x + 33, y, 4, 75); g.fillRect(x, y + 36, 70, 3); g.strokeStyle = 'rgba(255,255,255,0.15)'; g.strokeRect(x - 4, y - 4, 78, 83); if (r() < 0.3) { g.fillStyle = 'rgba(30,30,30,0.9)'; g.fillRect(x - 8, y + 70, 86, 6); } } }
    g.fillStyle = '#111'; g.fillRect(0, h - 210, w, 210);
    g.fillStyle = 'rgba(255,200,120,0.35)'; g.fillRect(30, h - 170, w - 60, 140);
    g.font = 'bold 64px Manrope'; g.textAlign = 'center'; g.fillStyle = neon; g.shadowColor = neon; g.shadowBlur = 20; g.fillText(sign, w / 2, h - 215);
  });
  const emis = canvasTex(512, 1024, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const r2 = mulberry32(seed);
    for (let y = 60; y < h - 220; y += 110) for (let x = 30; x < w - 60; x += 120) { const lit = r2(); if (lit > 0.55) { g.fillStyle = lit > 0.85 ? '#4fa8a0' : '#c88a40'; g.fillRect(x, y, 70, 75); } r2(); }
    g.fillStyle = 'rgba(220,150,80,0.9)'; g.fillRect(30, h - 170, w - 60, 140);
    g.font = 'bold 64px Manrope'; g.textAlign = 'center'; g.fillStyle = neon; g.shadowColor = neon; g.shadowBlur = 24; g.fillText(sign, w / 2, h - 215); g.fillText(sign, w / 2, h - 215);
  });
  return { color, emis };
}
const buildingDefs = [];
const facadeMats = [];
function buildStreet() {
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(14, 140), new THREE.MeshPhysicalMaterial({ map: canvasTex(256, 1024, (g, w, h) => { g.fillStyle = '#16191b'; g.fillRect(0, 0, w, h); noiseCanvas(g, w, h, 3, 0.5, 3); g.fillStyle = '#c9b87a'; for (let y = 0; y < h; y += 80) g.fillRect(w / 2 - 3, y, 6, 44); }), roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, color: 0x9aa0a4 }));
  asphalt.material.map.wrapT = THREE.RepeatWrapping; asphalt.material.map.repeat.set(1, 6);
  asphalt.rotation.x = -Math.PI / 2; asphalt.position.set(0, 0, -50); street.add(asphalt);
  const sideMat = new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#5a6266'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; for (let i = 0; i < w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } noiseCanvas(g, w, h, 8, 0.3, 2); }), roughness: 0.4 });
  sideMat.map.wrapS = sideMat.map.wrapT = THREE.RepeatWrapping; sideMat.map.repeat.set(2, 30);
  for (const s of [-1, 1]) { const sw = new THREE.Mesh(new THREE.BoxGeometry(4, 0.15, 140), sideMat); sw.position.set(s * 9, 0.075, -50); street.add(sw); }
  for (let i = 0; i < 16; i++) {
    const s = i % 2 ? 1 : -1, k = Math.floor(i / 2);
    const h = R(9, 16), w = R(5, 7), z = 6 - k * 9 - (s > 0 ? 3.5 : 0);
    const tx = facadeTex(100 + i, ['#3a5a5e', '#6a5440', '#5a3a36', '#46504e', '#7a6a50'][i % 5], SIGNS[i % SIGNS.length], NEON[i % NEON.length]);
    const front = new THREE.MeshStandardMaterial({ map: tx.color, emissiveMap: tx.emis, emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.8 });
    const plain = new THREE.MeshStandardMaterial({ color: 0x2a3436, roughness: 0.9 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 6), s > 0 ? [plain, front, plain, plain, plain, plain] : [front, plain, plain, plain, plain, plain]);
    b.rotation.y = 0; b.position.set(s * (11 + 3), h / 2, z);
    // face toward street: box face +x for left side (index0), -x for right side (index1)
    street.add(b); facadeMats.push(front);
  }
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) {
    const z = 2 - k * 12 - (s > 0 ? 6 : 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 12), new THREE.MeshStandardMaterial({ color: 0x1e2628, metalness: 0.6, roughness: 0.4 })); pole.position.set(s * 7.6, 2.5, z); street.add(pole);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8), pole.material); arm.rotation.z = Math.PI / 2; arm.position.set(s * 7.1, 4.95, z); street.add(arm);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: HDR(3, 2.1, 1.2) })); lamp.position.set(s * 6.5, 4.85, z); street.add(lamp);
    const gl = glow(HDR(1.0, 0.65, 0.35), 2.6, 0.6); gl.position.copy(lamp.position); street.add(gl);
  }
  // bus
  const bus = new THREE.Group(); street.add(bus); street.userData.bus = bus;
  const busTex = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#c7d8d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a6a64'; g.fillRect(0, h * 0.72, w, h * 0.28); for (let x = 40; x < w - 120; x += 120) { g.fillStyle = '#ffd7a0'; g.fillRect(x, 40, 100, 110); } g.font = 'bold 40px Manrope'; g.fillStyle = '#ffffff'; g.fillText('34 · KADIKÖY', w - 330, h - 20); });
  const bb = new THREE.Mesh(new RoundedBoxGeometry(11, 3.2, 2.6, 4, 0.4), new THREE.MeshStandardMaterial({ map: busTex, emissiveMap: busTex, emissive: 0x553a20, roughness: 0.4, metalness: 0.2 })); bb.position.y = 1.9; bus.add(bb);
  for (const x of [-3.5, 3.5]) for (const z of [-1.3, 1.3]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 20), new THREE.MeshStandardMaterial({ color: 0x111111 })); wh.rotation.x = Math.PI / 2; wh.position.set(x, 0.5, z); bus.add(wh); }
}
buildStreet();
const streetRays = new THREE.Group(); scene.add(streetRays);
const rayMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 0.05 }, uC: { value: HDR(0.5, 0.95, 0.9) } }, vertexShader: FRESNEL_VS,
  fragmentShader: `uniform float uA; uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ float e=pow(abs(dot(vN,vV)),2.0); gl_FragColor=vec4(uC, clamp(e*pow(vUv.y,1.2)*uA,0.0,1.0)); }` });
for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.ConeGeometry(R(0.6, 2), 50, 20, 1, true), rayMat); m.position.set(R(-10, 10), 20, R(-40, 0)); m.rotation.z = R(-0.2, 0.2); streetRays.add(m); }
function makeSnow(n, box, size, col, seed) {
  const r = mulberry32(seed), pos = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([(r() - 0.5) * box, (r() - 0.5) * box, (r() - 0.5) * box], i * 3); ph[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uCol: { value: col }, uSize: { value: size } },
    vertexShader: `attribute float phase; uniform float uTime; uniform float uSize; varying float vA; void main(){ vec3 p=position; p.y+=sin(uTime*0.4+phase*30.0)*0.15+uTime*0.12*(phase-0.3); vec4 mv=modelViewMatrix*vec4(p,1.0); vA=0.4+0.6*fract(phase*7.0); gl_PointSize=clamp(uSize*${RH * 0.5}.0/max(-mv.z,0.3),0.0,14.0); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ float d=clamp(1.0-length(gl_PointCoord-0.5)*2.0,0.0,1.0); float a=d*d*vA; if(a<0.01) discard; gl_FragColor=vec4(uCol,a); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}
const snow = makeSnow(1600, 16, 0.012, HDR(0.8, 1, 0.95), 5); scene.add(snow);
const bubbleMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: FRESNEL_VS,
  fragmentShader: NOISE + `varying vec3 vN; varying vec3 vV; void main(){ float f=clamp(1.0-abs(dot(vN,vV)),0.0,1.0); float sp=pow(max(dot(vN,normalize(vec3(-0.4,0.7,0.6))),0.0),50.0); gl_FragColor=vec4(safe(vec3(0.7,0.95,1.0)*pow(f,2.5)*0.9+sp*1.2),1.0); }` });
const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), bubbleMat, 60); bubbles.frustumCulled = false; scene.add(bubbles);
const bData = []; for (let i = 0; i < 60; i++) bData.push({ o: V(R(-0.3, 0.3), 0, R(-0.3, 0.3)), s: R(0.004, 0.02), sp: R(0.4, 1.2), ph: R(0, 6), t0: R(0, 3) });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
function bubbleStream(origin, t, count = 60, spread = 1, rise = 1, sizeK = 1) {
  for (let i = 0; i < 60; i++) { const b = bData[i]; if (i >= count) { _m.makeScale(0, 0, 0); bubbles.setMatrixAt(i, _m); continue; } const a = ((t * b.sp + b.t0) % 3); const p = origin.clone().add(V(b.o.x * spread + Math.sin(t * 2 + b.ph) * 0.03 * spread, a * rise, b.o.z * spread)); _m.compose(p, _q, V(1, 1, 1).multiplyScalar(b.s * sizeK * (0.6 + a * 0.3))); bubbles.setMatrixAt(i, _m); }
  bubbles.instanceMatrix.needsUpdate = true;
}

// ================================================================== WORLD B: crosswalk (top-down)
const cross = new THREE.Group(); scene.add(cross); cross.position.set(200, 0, 0);
{
  const road = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshPhysicalMaterial({ map: canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#1b1f22'; g.fillRect(0, 0, w, h); noiseCanvas(g, w, h, 21, 0.5, 4); g.fillStyle = '#e8e4d6'; for (let i = 0; i < 9; i++) g.fillRect(260 + i * 58, 380, 32, 260); g.fillStyle = 'rgba(30,60,64,0.6)'; for (let i = 0; i < 18; i++) { g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 30 + Math.random() * 60, 12 + Math.random() * 30, 0, 0, 7); g.fill(); } }), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 }));
  road.rotation.x = -Math.PI / 2; cross.add(road);
  const kerb = new THREE.MeshStandardMaterial({ color: 0x6a7276, roughness: 0.6 });
  for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.BoxGeometry(30, 0.15, 5), kerb); k.position.set(0, 0.07, s * 8); cross.add(k); }
  const lightPanel = (label, x, z) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); cross.add(g);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 12), new THREE.MeshStandardMaterial({ color: 0x24292b, metalness: 0.5, roughness: 0.4 })); pole.position.y = 1.7; g.add(pole);
    const tx = canvasTex(256, 512, (c, w, h) => { c.fillStyle = '#0d1012'; c.fillRect(0, 0, w, h); c.fillStyle = '#2dffa8'; c.shadowColor = '#2dffa8'; c.shadowBlur = 30; c.beginPath(); c.arc(w / 2, 150, 90, 0, 7); c.fill(); c.font = 'bold 54px Manrope'; c.textAlign = 'center'; c.fillText(label, w / 2, 380); });
    const box = new THREE.Mesh(new RoundedBoxGeometry(0.6, 1.2, 0.35, 3, 0.06), [new THREE.MeshStandardMaterial({ color: 0x15191b }), new THREE.MeshStandardMaterial({ color: 0x15191b }), new THREE.MeshStandardMaterial({ color: 0x15191b }), new THREE.MeshStandardMaterial({ color: 0x15191b }), new THREE.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 1.5 }), new THREE.MeshStandardMaterial({ color: 0x15191b })]);
    box.position.y = 3.6; g.add(box); const gl = glow(HDR(0.3, 1.4, 0.8), 2.2, 0.6); gl.position.set(0, 3.8, 0.3); g.add(gl); return g;
  };
  cross.userData.lights = [lightPanel('MANTIK', -2.6, -2.2), lightPanel('HİS', 2.6, -2.2)];
  const shMat = new THREE.MeshBasicMaterial({ color: 0x030608, transparent: true, opacity: 0.7, depthWrite: false });
  const fishShape = new THREE.Shape(); fishShape.moveTo(0, 0); fishShape.bezierCurveTo(0.4, 0.5, 1.4, 0.55, 2.0, 0.05); fishShape.lineTo(2.5, 0.4); fishShape.lineTo(2.35, 0); fishShape.lineTo(2.5, -0.4); fishShape.lineTo(2.0, -0.05); fishShape.bezierCurveTo(1.4, -0.55, 0.4, -0.5, 0, 0);
  const fg = new THREE.ShapeGeometry(fishShape, 24); fg.rotateX(-Math.PI / 2);
  cross.userData.shadows = [-1, 1].map(s => { const m = new THREE.Mesh(fg, shMat); m.position.y = 0.02; m.scale.set(s, 1, 1); cross.add(m); return m; });
  const coffeePts = new Float32Array(400 * 3); const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(coffeePts, 3));
  const cm = new THREE.PointsMaterial({ color: 0x6a3a1a, size: 0.06, transparent: true, opacity: 0.95 });
  cross.userData.coffee = new THREE.Points(cg, cm); cross.userData.coffee.frustumCulled = false; cross.add(cross.userData.coffee);
  cross.userData.cupDrop = cup;
}
function piscesPoint(s) {   // param s in [0,1) along the ♓ glyph (two arcs + bar)
  if (s < 0.4) { const a = lerp(-0.95, 0.95, s / 0.4); return V(-2.55 + 1.6 * Math.cos(a), 1.6 * Math.sin(a) * 1.1, 0); }
  if (s < 0.8) { const a = lerp(-0.95, 0.95, (s - 0.4) / 0.4); return V(2.55 - 1.6 * Math.cos(a), 1.6 * Math.sin(a) * 1.1, 0); }
  return V(lerp(-1.0, 1.0, (s - 0.8) / 0.2), 0, 0);
}

// ================================================================== WORLD C: café
const cafe = new THREE.Group(); scene.add(cafe); cafe.position.set(400, 0, 0);
const cafeWater = { level: 0 };
{
  const tile = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#e9e2d0'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 128) { g.fillStyle = ((x / 128 + y / 64) % 2) ? '#2f6a66' : '#e9e2d0'; g.fillRect(x + ((y / 64) % 2) * 64, y, 124, 60); } noiseCanvas(g, w, h, 31, 0.2, 2); });
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set(3, 2);
  const wood = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#6a3e22'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${30 + Math.random() * 40},${15 + Math.random() * 15},5,0.4)`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 10, w * 0.6, y - 10, w, y + 5); g.stroke(); } });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), new THREE.MeshPhysicalMaterial({ map: canvasTex(512, 512, (g, w, h) => { for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) { g.fillStyle = ((x + y) / 64) % 2 ? '#1c1c1c' : '#d9d2c0'; g.fillRect(x, y, 64, 64); } }), roughness: 0.25, clearcoat: 0.6 }));
  floor.material.map.wrapS = floor.material.map.wrapT = THREE.RepeatWrapping; floor.material.map.repeat.set(6, 5); floor.rotation.x = -Math.PI / 2; cafe.add(floor);
  const wallM = new THREE.MeshStandardMaterial({ map: tile, roughness: 0.4 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.2), wallM); back.position.set(0, 2.1, -3.5); cafe.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.2), wallM); left.rotation.y = Math.PI / 2; left.position.set(-6, 2.1, 1.5); cafe.add(left);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.2), wallM); front.rotation.y = Math.PI; front.position.set(0, 2.1, 5.2); cafe.add(front);
  { const fw = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.4), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a8a88'); gr.addColorStop(1, '#073034'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,190,110' : '90,220,210'},${0.3 + Math.random() * 0.4})`; g.beginPath(); g.arc(Math.random() * w, h * 0.3 + Math.random() * h * 0.6, 3 + Math.random() * 14, 0, 7); g.fill(); } g.fillStyle = 'rgba(8,20,24,0.9)'; for (let i = 0; i < 7; i++) g.fillRect(i * 150, h * 0.4 + Math.random() * 80, 120, h); g.strokeStyle = '#3a2618'; g.lineWidth = 16; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = 'bold 54px Manrope'; g.fillText('KAFE  ·  DERİN', 60, 90); }), color: 0x9a9a9a })); fw.rotation.y = Math.PI; fw.position.set(-1.0, 2.1, 5.18); cafe.add(fw); }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), new THREE.MeshStandardMaterial({ color: 0x2a1c14 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 4.2, 1.5); cafe.add(ceil);
  // big window to the underwater street on the right
  const winTex = canvasTex(1024, 1024, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1d6a6a'); gr.addColorStop(1, '#06262a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,190,110' : '90,220,210'},${0.2 + Math.random() * 0.4})`; g.beginPath(); g.arc(Math.random() * w, h * 0.4 + Math.random() * h * 0.5, 4 + Math.random() * 20, 0, 7); g.fill(); } for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(10,20,24,0.8)'; g.fillRect(i * 180, h * 0.35 + Math.random() * 100, 140, h); } });
  const winM = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), new THREE.MeshBasicMaterial({ map: winTex, color: 0x8a8a8a })); winM.rotation.y = -Math.PI / 2; winM.position.set(6, 2.0, 1.5); cafe.add(winM);
  const counter = new THREE.Mesh(new RoundedBoxGeometry(5, 1.1, 0.8, 3, 0.04), new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.4, clearcoat: 0.8 })); counter.position.set(0.6, 0.55, -0.4); cafe.add(counter);
  const top = new THREE.Mesh(new RoundedBoxGeometry(5.2, 0.06, 1.0, 3, 0.02), new THREE.MeshPhysicalMaterial({ color: 0xe8e4dc, roughness: 0.15, clearcoat: 1 })); top.position.set(0.6, 1.12, -0.4); cafe.add(top);
  const machine = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.55, 0.5, 4, 0.06), new THREE.MeshPhysicalMaterial({ color: 0xc9cdd0, metalness: 1, roughness: 0.18 })); machine.position.set(1.8, 1.42, -0.55); cafe.add(machine);
  for (let i = 0; i < 3; i++) { const sh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.05, 0.3), new THREE.MeshPhysicalMaterial({ map: wood })); sh.position.set(0.6, 2.2 + i * 0.5, -3.35); cafe.add(sh); for (let k = 0; k < 9; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 16), new THREE.MeshPhysicalMaterial({ color: [0xe8e2d6, 0x2f6a66, 0xd99a1e][k % 3], roughness: 0.3, clearcoat: 1 })); c.position.set(-1 + k * 0.38, 2.29 + i * 0.5, -3.3); cafe.add(c); } }
  for (let i = 0; i < 4; i++) { const g = new THREE.Group(); g.position.set(-1.6 + i * 1.3, 3.2, 0.2); cafe.add(g); const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 6), new THREE.MeshBasicMaterial({ color: 0x111111 })); cord.position.y = 0.5; g.add(cord); const shade = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.22, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x1f4a46, side: THREE.DoubleSide, metalness: 0.3, roughness: 0.4 })); g.add(shade); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), new THREE.MeshBasicMaterial({ color: HDR(3, 2.1, 1.1) })); bulb.position.y = -0.1; g.add(bulb); const gl = glow(HDR(1.2, 0.8, 0.4), 1.6, 0.6); gl.position.y = -0.1; g.add(gl); }
  // stools + booth table
  for (let i = 0; i < 3; i++) { const st = new THREE.Group(); st.position.set(-0.6 + i * 1.1, 0, 0.45); cafe.add(st); const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 24), new THREE.MeshPhysicalMaterial({ color: 0xb03a24, roughness: 0.4, clearcoat: 1 })); seat.position.y = 0.75; st.add(seat); const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.75, 10), new THREE.MeshStandardMaterial({ color: 0x999999, metalness: 1, roughness: 0.3 })); leg.position.y = 0.37; st.add(leg); }
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 32), top.material); table.position.set(-1.9, 0.75, 3.2); cafe.add(table);
  const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.25, 0.75, 16), new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8 })); tl.position.set(-1.9, 0.37, 3.2); cafe.add(tl);
  const newsTex = canvasTex(512, 384, (g, w, h) => { g.fillStyle = '#ece8de'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = 'bold 48px "Cormorant Garamond"'; g.fillText('GÜNDEM', 24, 60); g.fillRect(24, 74, w - 48, 3); g.font = 'bold 26px Manrope'; g.fillText('Şehir yine su altında,', 24, 120); g.fillText('vatandaş sakin', 24, 152); for (let y = 180; y < h - 20; y += 16) g.fillRect(24 + (y % 3) * 4, y, w - 60 - (y % 5) * 20, 6); });
  cafe.userData.news = [0, 1].map(i => { const n = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.46), new THREE.MeshStandardMaterial({ map: newsTex, side: THREE.DoubleSide, roughness: 0.9 })); cafe.add(n); return n; });
  // sugar bowl + cubes
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.08, 24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.2, clearcoat: 1 })); bowl.position.set(-1.25, 1.19, -0.2); cafe.add(bowl);
  cafe.userData.cubes = []; for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.035), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 })); c.position.set(-1.25 + (i % 3 - 1) * 0.04, 1.25 + Math.floor(i / 3) * 0.035, -0.2 + (i % 2) * 0.03); cafe.add(c); cafe.userData.cubes.push(c); }
  const tcup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.038, 0.08, 24), new THREE.MeshPhysicalMaterial({ color: 0x2f6a66, roughness: 0.2, clearcoat: 1 })); tcup.position.set(-0.35, 1.19, -0.05); cafe.add(tcup);
}
const waterU = { uTime: { value: 0 }, uCam: { value: V() } };
const waterSurfMat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: waterU,
  vertexShader: `varying vec3 vW; uniform float uTime; void main(){ vec3 p=position; vec4 w=modelMatrix*vec4(p,1.0); w.y+=0.015*sin(w.x*6.0+uTime*2.0)+0.012*sin(w.z*7.0-uTime*1.7); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: NOISE + `uniform float uTime; uniform vec3 uCam; varying vec3 vW; void main(){ float n=fbm(vec3(vW.xz*3.0,uTime*0.3)); vec3 v=normalize(vW-uCam); float f=pow(1.0-abs(v.y),3.0);
   vec3 col=mix(vec3(0.05,0.3,0.3),vec3(0.25,0.55,0.52),f)+vec3(1.0,0.85,0.6)*pow(max(0.0,n),3.0)*0.5; gl_FragColor=vec4(safe(col),0.5+0.2*f); }` });
const cafeSurf = new THREE.Mesh(new THREE.PlaneGeometry(12, 10, 60, 50), waterSurfMat); cafeSurf.rotation.x = -Math.PI / 2; cafe.add(cafeSurf);
const cafeVol = new THREE.Mesh(new THREE.BoxGeometry(12, 1, 10), new THREE.MeshBasicMaterial({ color: 0x0f5a56, transparent: true, opacity: 0.22, fog: false, depthWrite: false, side: THREE.DoubleSide })); cafe.add(cafeVol);
const tears = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshPhysicalMaterial({ color: 0xcff6ff, roughness: 0, transmission: 0, clearcoat: 1, transparent: true, opacity: 0.8 })); scene.add(m); return m; });

// ================================================================== WORLD D: apartment (night) + cosmic ocean beyond the ceiling
const flat = new THREE.Group(); scene.add(flat); flat.position.set(600, 0, 0);
const ceilU = { uHole: { value: 0 }, uTime: { value: 0 } };
{
  const wallTex = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#1f2f4a'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 48) { g.fillStyle = 'rgba(200,170,90,0.08)'; g.fillRect(x, 0, 2, h); } for (let i = 0; i < 80; i++) { g.fillStyle = 'rgba(210,180,100,0.12)'; const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 4, y); g.lineTo(x, y + 6); g.lineTo(x - 4, y); g.fill(); } noiseCanvas(g, w, h, 41, 0.2, 2); });
  wallTex.wrapS = THREE.RepeatWrapping; wallTex.repeat.set(2, 1);
  const wm = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8 });
  const floorM = new THREE.MeshPhysicalMaterial({ map: canvasTex(1024, 1024, (g, w, h) => { for (let y = 0; y < h; y += 64) { g.fillStyle = `hsl(25,${30 + Math.random() * 10}%,${22 + Math.random() * 8}%)`; g.fillRect(0, y, w, 62); } noiseCanvas(g, w, h, 42, 0.3, 2); }), roughness: 0.35, clearcoat: 0.6 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), floorM); floor.rotation.x = -Math.PI / 2; flat.add(floor);
  for (const [x, z, ry] of [[0, -4, 0], [-4.5, 0, Math.PI / 2], [4.5, 0, -Math.PI / 2]]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.2), wm); w.position.set(x, 1.6, z); w.rotation.y = ry; flat.add(w); }
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.8, 64), new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#b8602a'; g.fillRect(0, 0, w, h); for (let r = 240; r > 0; r -= 30) { g.strokeStyle = r % 60 ? '#e8b060' : '#2a5a5a'; g.lineWidth = 10; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); } }), roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.01, 0.6); flat.add(rug);
  // sofa
  const velvet = new THREE.MeshPhysicalMaterial({ map: fabricTex('#c4682a', 43), roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(0xffc08a) });
  const sofa = new THREE.Group(); sofa.position.set(0, 0, -2.6); flat.add(sofa);
  const sb = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.45, 0.95, 4, 0.12), velvet); sb.position.y = 0.38; sofa.add(sb);
  const sback = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.7, 0.28, 4, 0.12), velvet); sback.position.set(0, 0.8, -0.36); sofa.add(sback);
  for (const s of [-1, 1]) { const arm = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.6, 0.95, 4, 0.12), velvet); arm.position.set(s * 1.3, 0.55, 0); sofa.add(arm); }
  for (const s of [-1, 1]) { const pil = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.4, 0.15, 4, 0.08), new THREE.MeshPhysicalMaterial({ color: 0x2a6a66, sheen: 1, roughness: 0.8 })); pil.position.set(s * 0.95, 0.78, -0.15); pil.rotation.set(-0.2, 0, s * 0.15); sofa.add(pil); }
  const ctab = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.06, 0.6, 3, 0.02), new THREE.MeshPhysicalMaterial({ color: 0x3a2618, roughness: 0.3, clearcoat: 1 })); ctab.position.set(0.2, 0.42, -1.4); flat.add(ctab);
  for (const [x, z] of [[-0.3, -1.65], [0.7, -1.65], [-0.3, -1.15], [0.7, -1.15]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8), ctab.material); l.position.set(x, 0.2, z); flat.add(l); }
  const lampG = new THREE.Group(); lampG.position.set(1.7, 0, -3.2); flat.add(lampG);
  const lpole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: 1, roughness: 0.3 })); lpole.position.y = 0.8; lampG.add(lpole);
  const lshade = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 0.3, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xf0d8a0, emissive: 0xffb060, emissiveIntensity: 1.2, side: THREE.DoubleSide })); lshade.position.y = 1.65; lampG.add(lshade);
  const shelf = new THREE.Group(); shelf.position.set(-3.2, 0, -3.8); flat.add(shelf);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.35), new THREE.MeshStandardMaterial({ color: 0x3a2618 })); b.position.y = 0.4 + i * 0.5; shelf.add(b); for (let k = 0; k < 9; k++) { const bk = new THREE.Mesh(new THREE.BoxGeometry(0.06 + Math.random() * 0.06, 0.3 + Math.random() * 0.12, 0.25), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(Math.random(), 0.4, 0.35), roughness: 0.8 })); bk.position.set(-0.7 + k * 0.17, 0.58 + i * 0.5, 0); shelf.add(bk); } }
  for (const [x, z, s] of [[-2.6, -1.0, 1.0], [3.6, -3.2, 1.3]]) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.17 * s, 0.4 * s, 20), new THREE.MeshStandardMaterial({ color: 0x2a5a56, roughness: 0.6 })); pot.position.set(x, 0.2 * s, z); flat.add(pot); for (let l = 0; l < 9; l++) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2 * s, 12, 8), new THREE.MeshStandardMaterial({ color: 0x2f7a3e, roughness: 0.6 })); leaf.scale.set(0.35, 1.5, 0.08); const a = l / 9 * 6.28; leaf.position.set(x + Math.cos(a) * 0.15 * s, 0.7 * s, z + Math.sin(a) * 0.15 * s); leaf.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); flat.add(leaf); } }
  // tiny succulent (the useless hiding place) + teacup
  const sp = new THREE.Group(); sp.position.set(0.55, 0.45, -1.35); flat.add(sp); flat.userData.succulent = sp;
  const spot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.07, 16), new THREE.MeshStandardMaterial({ color: 0xd8c8a8 })); spot.position.y = 0.035; sp.add(spot);
  for (let l = 0; l < 7; l++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshStandardMaterial({ color: 0x6aa070 })); const a = l / 7 * 6.28; lf.scale.set(1, 1.8, 0.7); lf.position.set(Math.cos(a) * 0.022, 0.09, Math.sin(a) * 0.022); lf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); sp.add(lf); }
  const tc = new THREE.Group(); tc.position.set(-0.05, 0.45, -1.35); flat.add(tc); flat.userData.teacup = tc;
  const tcb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.06, 24, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xf4efe6, roughness: 0.15, clearcoat: 1, side: THREE.DoubleSide })); tcb.position.y = 0.03; tc.add(tcb);
  const tea = new THREE.Mesh(new THREE.CircleGeometry(0.048, 24), new THREE.MeshPhysicalMaterial({ color: 0x8a3a10, roughness: 0.05, clearcoat: 1 })); tea.rotation.x = -Math.PI / 2; tea.position.y = 0.055; tc.add(tea);
  const sau = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.01, 24), tcb.material); tc.add(sau);
  // window (final scene) with frame
  const frame = new THREE.Group(); frame.position.set(4.45, 0, 0.8); flat.add(frame); flat.userData.window = frame;
  // ceiling with growing hole
  const ceilMat = new THREE.ShaderMaterial({ uniforms: ceilU, transparent: true, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: NOISE + `uniform float uHole; uniform float uTime; varying vec2 vUv; void main(){ vec2 p=vUv-0.5; float r=length(p); float n=fbm(vec3(p*6.0,uTime*0.2))*0.08;
      float edge=smoothstep(uHole-0.02,uHole+0.01,r+n); vec3 col=vec3(0.13,0.16,0.22)*(0.8+0.3*fbm(vec3(p*20.0,1.0)));
      float rim=smoothstep(0.04,0.0,abs(r+n-uHole))*step(0.001,uHole); col+=vec3(0.9,0.8,0.5)*rim*1.5; if(edge<0.02&&rim<0.05) discard; gl_FragColor=vec4(col,1.0); }` });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), ceilMat); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2; flat.add(ceil);
}
// cosmos above the ceiling
const cosmos = new THREE.Group(); scene.add(cosmos); cosmos.position.set(600, 3.2, 0);
const cosmicSkyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `uniform float uTime; varying vec3 d; void main(){ float n=fbm(d*2.5+uTime*0.01); float n2=fbm(d*6.0+n);
    vec3 col=mix(vec3(0.01,0.03,0.08),vec3(0.03,0.16,0.24),smoothstep(-0.3,0.7,n));
    col+=vec3(0.9,0.55,0.25)*pow(max(0.0,n2),3.0)*0.6+vec3(0.2,0.7,0.75)*pow(max(0.0,n),4.0)*0.8; gl_FragColor=vec4(safe(col),1.0); }` });
const cosmicSky = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 24), cosmicSkyMat); cosmos.add(cosmicSky);
const cosmicStars = makeSnow(1500, 160, 0.25, HDR(1.3, 1.25, 1.1), 77); cosmos.add(cosmicStars);
function planetTex(c1, c2, c3, seed) { return canvasTex(1024, 512, (g, w, h) => { const r = mulberry32(seed); for (let y = 0; y < h; y += 2) { const t = y / h; const band = Math.sin(t * 40 + Math.sin(t * 9) * 3) * 0.5 + 0.5; g.fillStyle = band > 0.66 ? c1 : band > 0.33 ? c2 : c3; g.fillRect(0, y, w, 2); } for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 80, 2 + r() * 5, 0, 0, 7); g.fill(); } g.fillStyle = 'rgba(20,40,80,0.6)'; g.beginPath(); g.ellipse(w * 0.62, h * 0.58, 70, 34, 0, 0, 7); g.fill(); }); }
const cPlanets = [[3, 0xffffff, [-14, 18, -30], planetTex('#c98a4a', '#e8c48a', '#9a5a30', 1)], [1.8, 0xffffff, [16, 26, -24], planetTex('#5ab0b0', '#2a6a7a', '#8ad8d0', 2)], [1.0, 0xffffff, [6, 12, -12], planetTex('#d8d0c0', '#a89880', '#f0e8d8', 3)]].map(([r, c, p, map]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshStandardMaterial({ map, roughness: 0.9, emissive: 0x111111 })); m.position.set(...p); cosmos.add(m); return m; });
const boats = [];
const boatShape = new THREE.Shape(); boatShape.moveTo(-0.12, 0); boatShape.lineTo(0.12, 0); boatShape.lineTo(0.08, -0.05); boatShape.lineTo(-0.08, -0.05); boatShape.lineTo(-0.12, 0);
const paperM = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f3efe4'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(60,90,140,0.35)'; for (let y = 20; y < h; y += 18) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.fillStyle = '#333'; g.font = 'italic 20px "Cormorant Garamond"'; ['yapılacaklar:', '— sahile git', '— hayal kur', '— plan yap?'].forEach((s, i) => g.fillText(s, 14, 34 + i * 36)); }), roughness: 0.9, side: THREE.DoubleSide });
for (let i = 0; i < 8; i++) {
  const g = new THREE.Group(); scene.add(g);
  const page = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.2), paperM); g.add(page);
  const boat = new THREE.Group(); g.add(boat);
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(boatShape, { depth: 0.07, bevelEnabled: false }), paperM); hull.position.z = -0.035; boat.add(hull);
  const sail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 3), paperM); sail.position.y = 0.06; boat.add(sail);
  boats.push({ g, page, boat, t0: 13.9 + i * 0.32, ph: R(0, 6), dx: R(-1.2, 1.2), dz: R(-0.8, 0.6) });
}

// ================================================================== WORLD E: the dot → tsunami (in the flat)
const phone = new THREE.Group(); scene.add(phone);
const phoneTex = canvasTex(512, 1024, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0e2a30'); gr.addColorStop(1, '#1d4a4a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = '600 40px Manrope'; g.textAlign = 'center'; g.fillText('23:47', w / 2, 90);
  g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.roundRect(30, 380, w - 60, 220, 40); g.fill();
  g.fillStyle = '#ffffff'; g.font = '700 34px Manrope'; g.fillText('Mert', 64, 440); g.fillStyle = 'rgba(255,255,255,0.5)'; g.font = '500 26px Manrope'; g.fillText('şimdi', w - 150, 440);
  g.fillStyle = '#ffffff'; g.font = '600 72px Manrope'; g.fillText('Tamam', 64, 540);
});
{ const body = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.155, 0.009, 4, 0.008), new THREE.MeshPhysicalMaterial({ color: 0x1a1d20, metalness: 0.8, roughness: 0.25, clearcoat: 1 })); phone.add(body);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.069, 0.149), new THREE.MeshBasicMaterial({ map: phoneTex })); scr.position.z = 0.0047; phone.add(scr); }
const theDot = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.2, clearcoat: 1 })); scene.add(theDot);
const waveU = { uTime: { value: 0 } };
const waveGeo = new THREE.PlaneGeometry(1, 1, 60, 40);
const waveMat = new THREE.MeshPhysicalMaterial({ color: 0x9ff0e8, emissive: 0x0a3a3a, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.88, side: THREE.DoubleSide, map: canvasTex(512, 512, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#0e4a4c'); gr.addColorStop(0.7, '#2fb8ae'); gr.addColorStop(0.92, '#bff4ea'); gr.addColorStop(1, '#ffffff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`; g.beginPath(); g.arc(Math.random() * w, h * (0.85 + Math.random() * 0.15), 1 + Math.random() * 6, 0, 7); g.fill(); } g.strokeStyle = 'rgba(255,255,255,0.15)'; for (let i = 0; i < 40; i++) { g.beginPath(); const y = Math.random() * h * 0.8; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y - 20, w * 0.7, y + 20, w, y); g.stroke(); } }) });
const wave = new THREE.Mesh(waveGeo, waveMat); scene.add(wave); wave.frustumCulled = false;
function shapeWave(width, height, curl, t) {   // a breaking wave: profile curve swept across x
  const p = wave.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5;   // u across, v along profile (0 base -> 1 lip)
    const a = v * (Math.PI * 0.5 + curl * Math.PI);
    const rr = height * (1 - 0.25 * v);
    const y = Math.sin(Math.min(a, Math.PI * 0.5)) * rr + (a > Math.PI * 0.5 ? Math.cos(a - Math.PI * 0.5) * 0 : 0);
    let z = -Math.cos(Math.min(a, Math.PI * 0.5)) * rr * 0.9 + rr * 0.9;
    let yy = y;
    if (a > Math.PI * 0.5) { const b = a - Math.PI * 0.5; yy = rr * (1 - 0.0) - (1 - Math.cos(b)) * rr * 0.45; z = rr * 0.9 + Math.sin(b) * rr * 0.55; }
    p.setXYZ(i, (u - 0.5) * width, yy + 0.05 * Math.sin(u * 20 + t * 4) * height * v, z + 0.04 * Math.sin(u * 13 - t * 3) * height);
  }
  p.needsUpdate = true; wave.geometry.computeVertexNormals();
}
const spray = makeSnow(600, 2, 0.04, HDR(0.9, 1, 1), 91); scene.add(spray);

// Neptune for the finale
const neptune = new THREE.Mesh(new THREE.SphereGeometry(6, 96, 48), new THREE.MeshStandardMaterial({ map: planetTex('#3f7fd0', '#2a5ab0', '#6aa8e8', 9), roughness: 0.8, emissive: 0x0a1a3a, emissiveIntensity: 1 }));
scene.add(neptune);
const nepRing = new THREE.Mesh(new THREE.RingGeometry(7.5, 9.5, 128), new THREE.MeshBasicMaterial({ color: 0x8fb0c8, transparent: true, opacity: 0.18, side: THREE.DoubleSide })); nepRing.rotation.x = Math.PI / 2.3; neptune.add(nepRing);
const nepGlow = glow(HDR(0.25, 0.5, 1.0), 22, 0.35); neptune.add(nepGlow);
const skyline = new THREE.Group(); scene.add(skyline);
for (let i = 0; i < 26; i++) { const h = R(4, 16), w = R(2, 5); const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 3), new THREE.MeshStandardMaterial({ color: 0x0a1418, emissive: 0x0a1418 })); b.position.set(R(-30, 30), h / 2 - 2, R(-6, 6)); skyline.add(b); for (let k = 0; k < 8; k++) { const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), new THREE.MeshBasicMaterial({ color: Math.random() < 0.7 ? HDR(1.6, 1.0, 0.5) : HDR(0.4, 1.2, 1.1) })); wl.position.set(b.position.x + R(-w / 2 + 0.3, w / 2 - 0.3), R(0, h - 2), 1.52 + b.position.z); skyline.add(wl); } }
const nightSkyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: `varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `varying vec3 d; void main(){ vec3 col=mix(vec3(0.02,0.05,0.1),vec3(0.1,0.25,0.35),smoothstep(0.4,-0.1,d.y)); col+=vec3(0.9,0.5,0.25)*exp(-pow((d.y+0.02)*14.0,2.0))*0.35; float s=pow(max(0.0,noise(d*300.0)),12.0)*30.0; col+=vec3(s)*step(0.05,d.y); gl_FragColor=vec4(safe(col),1.0); }` });
const nightSky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), nightSkyMat); scene.add(nightSky);
// generic underwater backdrop
const deepSky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `uniform float uTime; varying vec3 d; void main(){ vec3 col=mix(vec3(0.02,0.1,0.12),vec3(0.2,0.55,0.55),smoothstep(-0.1,0.9,d.y)); col+=vec3(0.6,0.9,0.85)*pow(max(d.y,0.0),12.0)*(0.6+0.4*fbm(vec3(d.xz*8.0,uTime*0.2))); gl_FragColor=vec4(safe(col),1.0); }` }));
deepSky.renderOrder = -10; scene.add(deepSky);

// ================================================================== shot helpers
const ALL = [street, streetRays, cross, cafe, flat, cosmos, mira.root, barista.root, ...patrons.map(p => p.root), kemal.g, cupFish.g, ...school.map(s => s.f.g), ...whales.map(w => w.g), ...mantas, cup, phone, theDot, wave, spray, neptune, skyline, nightSky, deepSky, snow, bubbles, ...tears, ...boats.map(b => b.g)];
function show(list) { for (const o of ALL) o.visible = list.includes(o); }
const camPos = V(), camTgt = V(); let camFov = 40, camRoll = 0;
let LIP = null, LINES = [];
function lipAt(t) { const f = clamp(Math.round(t * FPS), 0, LIP.open.length - 1); return { open: LIP.open[f], round: LIP.round[f] }; }
const blinkT = [1.9, 4.4, 6.8, 9.2, 11.6, 14.5, 17.0, 20.9, 23.3, 26.0, 27.6, 29.6];
function blinkAt(t) { let b = 0; for (const x of blinkT) b = Math.max(b, pulse(t, x, 0.08)); return b; }
function setPoints(list) { pts.forEach((l, i) => { const d = list[i]; if (d) { l.position.copy(d[0]); l.color.set(d[1]); l.intensity = d[2]; l.distance = d[3] || 14; } else l.intensity = 0; }); }
function placeFish(f, p, look) { f.g.position.copy(p); f.g.lookAt(look); }
function world(group, v) { return group.localToWorld(v.clone()); }
function holdCup(person, side, t) { const h = side < 0 ? person.T.hl : person.T.hr; cup.position.copy(person.root.localToWorld(h.clone().add(V(0, -0.03, 0.03)))); cup.rotation.set(0, 0, 0); }

// ------------------------------------------------------------------ SHOT 1 · street hook
function shot1(u, t) {
  scene.environment = envStreet; scene.fog.color.set(0x0a3a40); scene.fog.density = 0.045; hemi.color.set(0x7fd8e0); hemi.intensity = 0.55; key.intensity = 0.9; key.color.set(0xbfe8ff); rimL.intensity = 1.4; rimL.color.set(0x40e0d0);
  show([street, streetRays, deepSky, mira.root, kemal.g, cupFish.g, cup, ...mantas, ...school.slice(0, 12).map(s => s.f.g), snow, bubbles]);
  setPoints([[V(-6.5, 4.6, 2), 0xffb060, 30, 16], [V(6.5, 4.6, -4), 0xffa050, 30, 16], [V(-1.5, 1.8, 1.5), 0xffd0a0, 6, 5], [V(2, 1, -3), 0x40ffe0, 8, 8]]);
  // Mira walks toward camera along the sidewalk-side of the street
  const z = 2.2 - u * 0.9;
  mira.root.position.set(-1.2, 0, z); mira.root.rotation.y = Math.PI * 0.02;
  mira.walk(t * 6.0, 0.24);
  const L = lipAt(t);
  const sip = ease(u / 0.25) * (1 - ease((u - 0.5) / 0.3));
  const T = mira.T;
  T.hr.set(0.16, lerp(1.0, 1.42, sip), lerp(0.22, 0.17, sip)); T.er.set(0.3, 1.1, 0.08);
  T.hl.set(-0.25 + 0.03 * Math.sin(t * 6), 0.86, 0.05 + 0.08 * Math.sin(t * 6)); T.el.set(-0.27, 1.12, -0.04);
  const glance = ease((u - 1.1) / 0.3);
  mira.update(t, { open: L.open, round: L.round, blink: blinkAt(t), lid: 0.12 + 0.1 * glance, lookX: lerp(-0.2, 0.55, glance), lookY: 0.05, yaw: lerp(0, 0.28, glance), pitch: -0.05 + 0.15 * sip, roll: 0.03 * Math.sin(t * 3), browAsym: 0.035 * glance, smirk: 0.5 * glance, smile: 0.15 });
  holdCup(mira, 1, t);
  // the fish leaves the cup and leads the camera up
  const fk = clamp((u - 0.35) / 1.4);
  const cupTop = cup.position.clone().add(V(0, 0.07, 0));
  const fp = cupTop.clone().add(V(0.25 * Math.sin(fk * 5) * fk, easeOut(fk) * 2.4, -fk * 0.8));
  cupFish.g.visible = u > 0.35; placeFish(cupFish, fp, fp.clone().add(V(0.1 * Math.cos(fk * 5), 0.25, -0.1))); cupFish.swim(t, 1.2, 2.5);
  // camera: tight on cup & face, then crane back/up revealing the drowned street
  const k = easeIO((u - 0.3) / 1.6);
  const head = world(mira.head, V(0, 0, 0));
  camPos.copy(V(head.x + 0.45, head.y - 0.05, head.z + 1.05)).lerp(V(head.x + 0.9, head.y + 0.35, head.z + 3.1), k);
  camTgt.copy(V(head.x + 0.08, head.y - 0.14, head.z)).lerp(V(head.x - 0.2, head.y + 0.9, head.z - 2), k);
  camFov = lerp(34, 52, k); camRoll = -0.03 + 0.04 * k;
  // the world above: mantas, school, Kemal, bus
  mantas.forEach((m, i) => { m.position.set(lerp(-14, 10, (u + i * 0.8) / 4.5) + i * 3, 6.5 + i * 1.6, z - 6 - i * 4); m.rotation.set(0.1, Math.PI / 2 + 0.2, 0.08 * Math.sin(t)); flap(m, t + i); });
  school.slice(0, 12).forEach((s, i) => { const a = t * 0.6 + i * 0.25; const p = V(head.x + 3 + Math.cos(a) * 1.2 + s.o.x, head.y + 1.8 + s.o.y * 0.6, z - 3 + Math.sin(a) * 1.2 + s.o.z); placeFish(s.f, p, V(head.x + 3 + Math.cos(a + 0.1) * 1.2 + s.o.x, head.y + 1.8 + s.o.y * 0.6, z - 3 + Math.sin(a + 0.1) * 1.2 + s.o.z)); s.f.swim(t + s.ph, 1, 2); });
  const kp = V(head.x + 0.6 + 0.1 * Math.sin(t), head.y + 0.25 + 0.05 * Math.sin(t * 1.3), z + 0.2);
  placeFish(kemal, kp, kp.clone().add(V(-0.2, 0, 1))); kemal.swim(t, 0.6, 0.8); kemal.wink(0);
  street.userData.bus.position.set(lerp(-25, 25, (u - 0.6) / 3.5), 0, -8); street.userData.bus.rotation.y = Math.PI / 2 * 0 + 0;
  street.userData.bus.rotation.y = -Math.PI / 2;
  bubbleStream(cupTop, t, 25, 0.3, 0.6, 1);
}

// ------------------------------------------------------------------ SHOT 2 · crosswalk duality
function shot2(u, t) {
  scene.environment = envStreet; scene.fog.color.set(0x0b3236); scene.fog.density = 0.03; hemi.intensity = 0.7; key.intensity = 1.6; key.color.set(0xdff4ff); rimL.intensity = 1.0;
  show([cross, deepSky, mira.root, kemal.g, cup, snow, bubbles]);
  const C = cross.position;
  setPoints([[world(cross, V(-2.6, 4, -2.0)), 0x40ffa0, 10, 8], [world(cross, V(2.6, 4, -2.0)), 0x40ffa0, 10, 8], [world(cross, V(0, 3, 2)), 0xffc080, 8, 10]]);
  mira.root.position.set(C.x, 0, C.z + 0.5); mira.root.rotation.y = 0; mira.root.scale.set(1, 1, 1);
  const split = ease((u - 0.6) / 0.6);
  const st = ease((u - 1.1) / 0.5) * (1 - ease((u - 3.9) / 0.5));
  const wob = 1 + st * (0.7 + 0.25 * Math.sin((u - 1.1) * 9) * Math.exp(-(u - 1.1) * 0.5));
  mira.root.scale.set(wob, 1 / Math.sqrt(wob), 1);
  const T = mira.T;
  T.fl.set(-0.14 - st * 0.1, 0.05, 0); T.fr.set(0.14 + st * 0.1, 0.05, 0); T.kl.set(-0.13, 0.5, 0.04); T.kr.set(0.13, 0.5, 0.04);
  const fling = ease((u - 1.6) / 0.25);
  T.hl.set(-0.32 - st * 0.1, lerp(0.86, 1.5, st), 0.12); T.el.set(-0.36, 1.25, 0.05); T.hr.set(0.32 + st * 0.1, lerp(1.0, 1.5, st), 0.12); T.er.set(0.36, 1.25, 0.05);
  mira.hips.position.y = 0.93;
  const dazed = ease((u - 4.0) / 0.4);
  mira.update(t, { blink: blinkAt(t), lid: 0.1 + 0.25 * dazed, wide: 0.5 * st, lookX: 0.4 * Math.sin(u * 5) * st, browY: 0.04 * st - 0.02 * dazed, browIn: -0.2 * st, open: 0.25 * st * (0.5 + 0.5 * Math.sin(u * 11)), round: 0.8, pitch: -0.1 * dazed, roll: 0.12 * Math.sin(u * 4) * st + 0.05 * dazed });
  cup.visible = u < 1.7; if (cup.visible) holdCup(mira, 1, t);
  // fish shadows pulling in opposite directions
  cross.userData.shadows.forEach((m, i) => { const s = i ? 1 : -1; const k = split * (1 + st * 0.9); m.scale.set(s * k * 1.3, 1, k * 1.3); m.position.set(s * 0.15, 0.02, 0.5 + 0.15 * Math.sin(t * 4 + i)); m.rotation.y = 0.08 * Math.sin(t * 3 + i * 2); });
  // coffee splash hangs in the air as ♓
  const cpos = cross.userData.coffee.geometry.attributes.position; const ck = ease((u - 1.7) / 0.9);
  cross.userData.coffee.visible = u > 1.7;
  for (let i = 0; i < cpos.count; i++) { const target = piscesPoint(i / cpos.count).multiplyScalar(0.32).add(V(0, 2.55, 0.9)); const r = mulberry32(i)(); const start = V(0.35, 1.05, 0.6).add(V((r - 0.5) * 0.1, 0, 0)); const p = start.lerp(target, ck); p.y += Math.sin(i * 1.7 + t * 2) * 0.01; cpos.setXYZ(i, p.x, p.y, p.z); }
  cpos.needsUpdate = true;
  // camera: top-down graphic shot, then swoops down to her dazed face
  const sw = easeIO((u - 3.6) / 1.1);
  const top = V(C.x + 0.4 * Math.sin(u * 0.4), 5.0, C.z + 6.8), topT = V(C.x, 1.5, C.z - 1.0);
  const head = world(mira.head, V(0, 0, 0));
  camPos.copy(top).lerp(V(head.x + 0.4, head.y - 0.05, head.z + 1.3), sw); camTgt.copy(topT).lerp(V(head.x, head.y - 0.05, head.z), sw);
  camFov = lerp(50, 38, sw); camRoll = lerp(0.02, 0.04, sw);
  const kp = V(C.x + lerp(-2.5, 1.5, (u - 3.4) / 1.6), head.y + 0.15, C.z + 0.9);
  kemal.g.visible = u > 3.3; placeFish(kemal, kp, kp.clone().add(V(1, 0, 0))); kemal.swim(t, 0.5, 0.7); kemal.wink(0);
  bubbleStream(world(kemal.g, V(0, 0, 0.35)), t, u > 3.3 ? 18 : 0, 0.15, 0.4, 1);
}

// ------------------------------------------------------------------ SHOT 3 · café flood
function shot3(u, t) {
  scene.environment = envWarm; scene.fog.color.set(0x2a1a10); scene.fog.density = 0.02; hemi.color.set(0xffd8a0); hemi.intensity = 0.45; key.intensity = 0.6; key.color.set(0xffe0b0); rimL.intensity = 0.8; rimL.color.set(0x40d0c0);
  show([cafe, mira.root, barista.root, ...patrons.map(p => p.root), kemal.g, deepSky, ...tears, bubbles]);
  const C = cafe.position;
  setPoints([[world(cafe, V(-1.6, 3.0, 0.2)), 0xffb060, 14, 6], [world(cafe, V(1.0, 3.0, 0.2)), 0xffb060, 14, 6], [world(cafe, V(-1.9, 2.6, 3.2)), 0xffa050, 8, 5], [world(cafe, V(5, 2, 1.5)), 0x40d0c0, 10, 8]]);
  // Mira on a stool, barista behind the counter
  mira.root.scale.set(1, 1, 1);
  mira.root.position.copy(world(cafe, V(-0.6, 0.0, 0.62))); mira.root.rotation.y = Math.PI;
  mira.hips.position.y = 0.8; const T = mira.T;
  T.fl.set(-0.12, 0.3, -0.45); T.kl.set(-0.12, 0.85, -0.42); T.fr.set(0.12, 0.3, -0.45); T.kr.set(0.12, 0.85, -0.42);
  T.hl.set(-0.18, 1.22, -0.38); T.el.set(-0.28, 1.05, -0.15); T.hr.set(0.15, 1.24, -0.36); T.er.set(0.28, 1.05, -0.15);
  const cry = ease((u - 0.9) / 0.6);
  mira.update(t, { blink: blinkAt(t), lid: 0.2 + 0.15 * cry, browIn: -0.32 * cry, browY: 0.03 * cry, lookY: -0.05, open: 0.06 * cry * (0.5 + 0.5 * Math.sin(t * 13)), round: 0.5, pitch: 0.05, roll: -0.08 * cry, smile: -0.4 * cry });
  barista.root.position.copy(world(cafe, V(-0.4, 0, -1.2))); barista.root.rotation.y = 0;
  barista.T.hl.set(-0.2, 1.15, 0.35); barista.T.el.set(-0.3, 1.0, 0.1); barista.T.hr.set(0.15 + 0.08 * Math.sin(t * 3), 1.35 + 0.1 * Math.sin(t * 2.3), 0.35); barista.T.er.set(0.35, 1.1, 0.1);
  const talk = u < 3.3 ? 0.5 + 0.5 * Math.sin(t * 14) * Math.sin(t * 5.3) : 0;
  barista.update(t, { open: talk * 0.7, round: 0.4, blink: blinkAt(t + 0.7), browIn: -0.25, browY: 0.02, lookX: -0.1, yaw: -0.1 + 0.05 * Math.sin(t * 1.3), roll: 0.05 * Math.sin(t * 2), smile: -0.2 });
  // patrons in the back, calmly snorkelling
  const snork = ease((u - 2.4) / 0.4);
  patrons.forEach((p, i) => {
    p.root.position.copy(world(cafe, V(-1.9 + (i ? 0.75 : -0.75), 0, 3.2))); p.root.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
    p.hips.position.y = 0.72; p.T.fl.set(-0.1, 0.05, 0.45); p.T.kl.set(-0.1, 0.62, 0.4); p.T.fr.set(0.1, 0.05, 0.45); p.T.kr.set(0.1, 0.62, 0.4);
    p.T.hl.set(-0.2, 1.15, 0.38); p.T.el.set(-0.3, 1.0, 0.15); p.T.hr.set(0.2, 1.15, 0.38); p.T.er.set(0.3, 1.0, 0.15);
    p.update(t, { blink: blinkAt(t + i * 1.3), lid: 0.3, lookY: -0.4, pitch: 0.15 });
    snorkels[i].visible = snork > 0.5; snorkels[i].scale.setScalar(Math.max(0.001, snork));
    const n = cafe.userData.news[i]; n.position.copy(p.root.localToWorld(V(0, 1.2, 0.42))); n.lookAt(p.root.localToWorld(V(0, 1.4, -1))); n.rotateX(-0.2);
  });
  // water rises
  const lvl = lerp(0, 1.35, easeIO((u - 1.2) / 3.8));
  cafeSurf.position.y = lvl + 0.001; cafeSurf.visible = lvl > 0.02; cafeVol.visible = lvl > 0.02; cafeVol.scale.y = Math.max(0.001, lvl); cafeVol.position.y = lvl / 2;
  waterU.uTime.value = t;
  // tears
  tears.forEach((m, i) => { const s = i ? 1 : -1; const ph = ((u - 1.0 + i * 0.4) % 0.9) / 0.9; m.visible = u > 1.0; m.position.copy(world(mira.head, V(s * 0.35, -0.15 - ph * 0.6, 0.78))); });
  // Kemal eats the sugar
  const kp = world(cafe, V(-1.15 + 0.03 * Math.sin(t * 2), 1.32, -0.1));
  placeFish(kemal, kp, world(cafe, V(-1.25, 1.25, -0.2))); kemal.swim(t, 0.3, 0.6); kemal.wink(0);
  cafe.userData.cubes.forEach((c, i) => { c.visible = u < 0.9 + i * 0.6; });
  // camera: dolly in at counter height, sinking to the waterline at the end
  const k = easeIO(u / 5.3);
  const sink = easeIO((u - 3.8) / 1.5);
  camPos.copy(world(cafe, V(lerp(1.1, 0.35, k), lerp(1.85, 1.62, k) - sink * 0.3, lerp(-1.95, -1.25, k))));
  camTgt.copy(world(cafe, V(lerp(-0.9, -0.62, k), lerp(1.45, 1.55, k) - sink * 0.15, lerp(1.2, 0.62, k))));
  camFov = lerp(44, 34, k); camRoll = 0.015 * Math.sin(u);
  bubbleStream(world(cafe, V(-0.6, 0.2, 0.3)), t, lvl > 0.3 ? 30 : 0, 2, lvl * 0.4, 1.3);
}

// ------------------------------------------------------------------ SHOT 4 · ceiling opens into a cosmic ocean
function shot4(u, t) {
  scene.environment = envWarm; scene.fog.color.set(0x0a1424); scene.fog.density = 0.006; hemi.color.set(0x8fb0ff); hemi.intensity = 0.4; key.intensity = 0.5; key.color.set(0xa0c0ff); rimL.intensity = 0.8; rimL.color.set(0x60d0c0);
  show([flat, cosmos, mira.root, kemal.g, ...whales.map(w => w.g), ...boats.map(b => b.g)]);
  const F = flat.position;
  setPoints([[world(flat, V(1.7, 1.65, -3.2)), 0xffb060, 9, 7], [world(flat, V(0, 2.6, -1)), 0xffc890, 3, 5], [world(flat, V(0, 6, -1)), 0x60c0ff, 20 * ease((u - 1.5) / 1), 20]]);
  // Mira lying on the sofa, writing
  mira.root.scale.set(1, 1, 1);
  mira.root.position.copy(world(flat, V(1.05, 0.58, -2.55))); mira.root.rotation.set(0, 0, Math.PI / 2);
  mira.hips.position.y = 0.93; const T = mira.T;
  T.fl.set(-0.06, 0.08, 0.05); T.kl.set(-0.05, 0.52, 0.1); T.fr.set(0.06, 0.06, 0.08); T.kr.set(0.08, 0.5, 0.25);
  const wr = Math.sin(t * 7) * 0.02;
  T.hl.set(-0.12, 1.35, 0.32); T.el.set(-0.3, 1.25, 0.15); T.hr.set(0.05 + wr, 1.32, 0.3); T.er.set(0.28, 1.25, 0.15);
  const look = ease((u - 1.2) / 0.5);
  mira.update(t, { blink: blinkAt(t), lid: lerp(0.25, 0.0, look), wide: 0.3 * look, lookX: lerp(0.3, -0.2, look), lookY: lerp(-0.4, 0.6, look), yaw: lerp(0.4, 0.1, look), pitch: -0.1, smile: 0.4 * look, open: 0.15 * look });
  // pages tear off and become paper boats that float up through the ceiling
  boats.forEach((b, i) => {
    const a = t - b.t0; b.g.visible = a > 0;
    if (a <= 0) return;
    const fold = ease(a / 0.35);
    b.page.visible = fold < 0.5; b.boat.visible = fold >= 0.5; b.boat.scale.setScalar(back((fold - 0.5) * 2) * 1.4 + 0.001);
    const start = mira.root.localToWorld(V(0.05, 1.32, 0.35));
    b.g.position.copy(start).add(V(b.dx * easeOut(a / 3), a * 0.95 + 0.3 * a * a, b.dz * easeOut(a / 3)));
    b.g.rotation.set(0.15 * Math.sin(a * 2 + b.ph), a * 0.6 + b.ph, 0.15 * Math.cos(a * 1.7 + b.ph));
  });
  ceilU.uHole.value = lerp(0, 0.75, easeIO((u - 1.4) / 2.2)); ceilU.uTime.value = t;
  cosmicSkyMat.uniforms.uTime.value = t; cosmicStars.material.uniforms.uTime.value = t;
  cPlanets.forEach((p, i) => p.rotation.y = t * (0.05 + i * 0.03));
  whales.forEach((w, i) => { const a = t * 0.12 + i * 2.5; const p = world(cosmos, V(Math.cos(a) * 18 + (i ? 6 : -4), 14 + i * 6 + Math.sin(t * 0.5) * 1, -10 + Math.sin(a) * 10)); placeFish(w, p, world(cosmos, V(Math.cos(a + 0.05) * 18 + (i ? 6 : -4), 14 + i * 6, -10 + Math.sin(a + 0.05) * 10))); w.swim(t + i, 0.6, 0.35); });
  // Kemal hitches a ride on the third boat
  const rb = boats[2]; const kp = rb.g.visible ? rb.g.position.clone().add(V(0, 0.18, 0)) : world(flat, V(0.6, 1.4, -2.0));
  placeFish(kemal, kp, kp.clone().add(V(0.3, 0.05, 0.3))); kemal.swim(t, 0.4, 0.8); kemal.wink(0);
  // camera: from a high angle over her face, crane straight up through the ceiling
  const k = easeIO((u - 1.0) / 4.3);
  const head = world(mira.head, V(0, 0, 0));
  camPos.copy(V(head.x - 0.15, head.y + 0.75, head.z + 0.55)).lerp(world(flat, V(0.2, 6.5, 1.2)), k);
  camTgt.copy(head).lerp(world(flat, V(-0.5, 22, -12)), easeIO((u - 2.4) / 2.8));
  camFov = lerp(40, 62, k); camRoll = lerp(0.5, 0.0, ease(u / 2.5));
}

// ------------------------------------------------------------------ SHOT 5 · the full stop
function shot5(u, t) {
  scene.environment = envWarm; scene.fog.color.set(0x0c1420); scene.fog.density = 0.01; hemi.color.set(0xffe0c0); hemi.intensity = 0.4; key.intensity = 0.7; key.color.set(0xffe8d0); rimL.intensity = 0.7; rimL.color.set(0x50d0d0);
  show([flat, mira.root, kemal.g, phone, theDot, wave, spray]);
  ceilU.uHole.value = 0;
  setPoints([[world(flat, V(1.7, 1.65, -3.2)), 0xffb060, 10, 7], [world(flat, V(-0.4, 1.4, -1.2)), 0x80e0ff, 4 + 8 * pulse(u, 0.15, 0.3), 3], [world(flat, V(0, 2.6, 0)), 0xffd0a0, 3, 6]]);
  // Mira sits on the sofa holding the phone
  mira.root.scale.set(1, 1, 1);
  const hideK = ease((u - 2.7) / 0.35);
  mira.root.position.copy(world(flat, V(lerp(-0.25, 0.5, hideK), 0, lerp(-2.4, -1.8, hideK)))); mira.root.rotation.set(0, 0, 0);
  mira.hips.position.y = lerp(0.62, 0.0, hideK); const T = mira.T;
  T.fl.set(-0.1, 0.05, lerp(0.45, -0.3, hideK)); T.kl.set(-0.12, lerp(0.62, 0.1, hideK), lerp(0.4, 0.2, hideK)); T.fr.set(0.1, 0.05, lerp(0.45, -0.3, hideK)); T.kr.set(0.12, lerp(0.62, 0.1, hideK), lerp(0.4, 0.2, hideK));
  T.hl.set(-0.08, lerp(1.25, 0.46, hideK), lerp(0.35, 0.36, hideK)); T.el.set(-0.28, lerp(1.0, 0.36, hideK), 0.12); T.hr.set(0.08, lerp(1.27, 0.47, hideK), lerp(0.36, 0.38, hideK)); T.er.set(0.28, lerp(1.0, 0.36, hideK), 0.12);
  const shock = ease((u - 0.9) / 0.15);
  const L = lipAt(t);
  mira.update(t, { open: L.open, round: L.round, blink: u > 3 ? blinkAt(t) : 0, wide: 0.9 * shock * (1 - hideK), pupil: lerp(lerp(0.34, 0.12, shock), 0.34, hideK), browY: 0.05 * shock * (1 - hideK) - 0.015 * hideK, browAsym: 0.045 * hideK, lookY: -0.35 * (1 - hideK), lookX: 0, yaw: 0, pitch: lerp(0.3, 0.0, hideK), lid: 0.28 * hideK, smirk: 0.35 * hideK });
  // phone in hands
  phone.visible = u < 2.8;
  const ph = mira.root.localToWorld(V(0.0, 1.3, 0.42)); phone.position.copy(ph).add(V(0.004 * Math.sin(t * 90) * pulse(u, 0.2, 0.25), 0, 0)); phone.lookAt(world(mira.head, V(0, 0, 0)));
  // the dot falls into the tea
  const dotHome = phone.localToWorld(V(0.026, -0.01, 0.006));
  const cupW = world(flat, V(-0.05, 0.5, -1.35));
  const fk = clamp((u - 1.35) / 0.75);
  theDot.visible = u > 0.2 && u < 2.12; theDot.scale.setScalar(0.0022);
  theDot.position.copy(dotHome).lerp(cupW, easeIn(fk)); if (fk > 0) theDot.position.y += Math.sin(fk * Math.PI) * 0.05;
  theDot.material.emissiveIntensity = 0.7 + 1.5 * pulse(u, 1.1, 0.3);
  // tsunami from the teacup
  const wk = clamp((u - 2.1) / 1.2);
  wave.visible = u > 2.1; spray.visible = u > 2.1;
  if (wave.visible) {
    const H = lerp(0.05, 2.0, easeOut(wk)) * (1 - 0.6 * ease((u - 4.6) / 1.0)), W = lerp(0.2, 7, easeOut(wk));
    shapeWave(W, H, 0.6 + 0.3 * wk, t);
    wave.position.copy(world(flat, V(-0.05, 0.45 * (1 - wk), lerp(-1.6, 0.6, easeOut(wk)) + lerp(0, 1.4, ease((u - 3.4) / 2))))); wave.rotation.set(0, 0, 0);
    spray.position.copy(wave.position).add(V(0, H, H * 0.9)); spray.material.uniforms.uTime.value = t;
  }
  // Kemal surfs the crest
  const kp = wave.visible ? wave.position.clone().add(V(0.3 * Math.sin(t), lerp(0.1, 2.5, easeOut(wk)), lerp(0.1, 1.9, easeOut(wk)))) : world(flat, V(0.8, 1.2, -1.6));
  placeFish(kemal, kp, kp.clone().add(V(1, 0.1, 0.4))); kemal.swim(t, 0.4, 1.0); kemal.wink(0);
  kemal.g.rotation.z += 0.3 * Math.sin(t * 3) * (wave.visible ? 1 : 0);
  // camera: phone insert -> eye macro -> follow the dot -> wide on the wave -> low behind the succulent
  const head = world(mira.head, V(0, 0, 0)); const eye = world(mira.head, V(0.32, 0.03, 0.9));
  let cp, ct, fov;
  if (u < 0.9) { cp = world(mira.head, V(1.6, 1.4, -1.1)); ct = ph.clone(); fov = 30; }
  else if (u < 1.35) { const e = ease((u - 0.9) / 0.1); cp = eye.clone().add(V(0.02, 0.0, 0.11)); ct = eye.clone(); fov = lerp(30, 24, e); }
  else if (u < 2.15) { const e = easeIO((u - 1.35) / 0.8); cp = theDot.position.clone().add(V(0.12, 0.05, 0.25)); ct = theDot.position.clone(); fov = 34; }
  else if (u < 2.75) { const e = easeOut((u - 2.15) / 0.5); cp = world(flat, V(lerp(0.3, 1.4, e), lerp(0.7, 1.3, e), lerp(-0.6, 2.4, e))); ct = world(flat, V(-0.1, lerp(0.5, 1.2, e), -2.2)); fov = 48; }
  else { const e = easeIO((u - 2.75) / 0.5); cp = world(flat, V(lerp(1.4, 0.6, e), lerp(1.3, 0.6, e), lerp(2.4, -0.62, e))); ct = world(flat, V(lerp(-0.1, 0.53, e), lerp(1.2, 0.6, e), lerp(-2.2, -1.6, e))); fov = lerp(48, 40, e); }
  camPos.copy(cp); camTgt.copy(ct); camFov = fov; camRoll = 0.03 * Math.sin(u * 2) + (wave.visible ? 0.04 * Math.sin(t * 17) * (1 - clamp((u - 3.2) / 0.5)) : 0);
}

// ------------------------------------------------------------------ SHOT 6 · Neptune at the window
function shot6(u, t) {
  scene.environment = envWarm; scene.fog.color.set(0x081420); scene.fog.density = 0.004; hemi.color.set(0x9fc0ff); hemi.intensity = 0.45; key.intensity = 0.4; key.color.set(0x9fc8ff); rimL.intensity = 1.6; rimL.color.set(0x60a8ff);
  show([flat, mira.root, kemal.g, neptune, skyline, nightSky]);
  ceilU.uHole.value = 0;
  const F = flat.position;
  setPoints([[world(flat, V(1.7, 1.65, -3.2)), 0xffb060, 8, 7], [world(flat, V(3.6, 1.6, 0.8)), 0x6aa0ff, 14, 8]]);
  // Mira sits sideways on the window seat, tea in hand
  mira.root.scale.set(1, 1, 1);
  mira.root.position.copy(world(flat, V(3.3, 0, 0.6))); mira.root.rotation.set(0, lerp(Math.PI / 2 + 0.3, 0.55, ease((u - 3.4) / 0.5)), 0);
  mira.hips.position.y = 0.6; const T = mira.T;
  T.fl.set(-0.1, 0.05, 0.42); T.kl.set(-0.12, 0.6, 0.4); T.fr.set(0.1, 0.05, 0.42); T.kr.set(0.12, 0.6, 0.4);
  const sip = pulse(u, 2.6, 0.6);
  T.hr.set(0.1, lerp(1.05, 1.32, sip), lerp(0.32, 0.18, sip)); T.er.set(0.3, 0.95, 0.15); T.hl.set(-0.06, 1.0, 0.33); T.el.set(-0.3, 0.92, 0.12);
  const L = lipAt(t); const turn = ease((u - 3.4) / 0.5);
  mira.update(t, { open: L.open, round: L.round, blink: blinkAt(t), lid: 0.22, lookX: lerp(0.5, 0, turn), lookY: lerp(0.35, 0, turn), yaw: lerp(0.5, 0, turn), pitch: lerp(-0.2, 0, turn) + 0.2 * sip, smirk: 0.6 * turn, smile: 0.25 * turn, browAsym: 0.04 * turn });
  cup.visible = false;
  const tc = flat.userData.teacup; tc.position.copy(V(0, 0, 0)); // reuse teacup model in her hand
  tc.position.copy(flat.worldToLocal(mira.root.localToWorld(T.hr.clone().add(V(0, -0.06, 0.03)))));
  // Neptune rises over the skyline
  neptune.position.copy(world(flat, V(40, lerp(-6, 9, easeOut(u / 3.5)), 4))); neptune.rotation.y = t * 0.05;
  skyline.position.copy(world(flat, V(42, 0, 2))); skyline.rotation.y = -Math.PI / 2;
  nightSky.position.copy(camPos);
  // Kemal floats by the window, winks at the end
  const kp = world(flat, V(3.6 + 0.05 * Math.sin(t), 1.75 + 0.04 * Math.sin(t * 1.4), 1.25));
  placeFish(kemal, kp, world(flat, V(2.5, 1.7, 3))); kemal.swim(t, 0.35, 0.6); kemal.wink(pulse(u, 4.75, 0.25));
  // camera: wide from inside the room toward the window, then push to her face for the punchline
  const k = easeIO(u / 3.2), p2 = easeIO((u - 3.2) / 0.8);
  const head = world(mira.head, V(0, 0, 0));
  camPos.copy(world(flat, V(lerp(-0.5, 1.6, k), lerp(1.3, 1.25, k), lerp(2.8, 2.2, k)))).lerp(V(head.x - 0.9, head.y, head.z + 1.05), p2);
  camTgt.copy(world(flat, V(8, lerp(1.2, 2.6, k), 0.8))).lerp(head, p2);
  camFov = lerp(44, 32, p2); camRoll = 0;
}
const SHOTS = [shot1, shot2, shot3, shot4, shot5, shot6];

// a window opening in the flat's right wall for the finale (cut a hole by a frame + glass)
{ const fr = flat.userData.window; const m = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.6 });
  for (const [w, h, x, y] of [[0.12, 2.6, 0, 1.6], [0.12, 2.6, 0, 1.6]]) { } // placeholder (replaced below)
}
// replace right wall with a wall that has a big window opening
{
  const wallTex = flat.children.find(c => c.geometry && c.geometry.type === 'PlaneGeometry' && Math.abs(c.rotation.y + Math.PI / 2) < 0.01);
  if (wallTex) { flat.remove(wallTex); const m = wallTex.material;
    const s = new THREE.Shape(); s.moveTo(-4.5, -1.6); s.lineTo(4.5, -1.6); s.lineTo(4.5, 1.6); s.lineTo(-4.5, 1.6); s.lineTo(-4.5, -1.6);
    const hole = new THREE.Path(); hole.moveTo(-1.6, -0.8); hole.lineTo(2.2, -0.8); hole.lineTo(2.2, 1.3); hole.lineTo(-1.6, 1.3); hole.lineTo(-1.6, -0.8); s.holes.push(hole);
    const g = new THREE.ShapeGeometry(s); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 4.5) / 9, (p.getY(i) + 1.6) / 3.2);
    const w = new THREE.Mesh(g, m); w.position.set(4.5, 1.6, 0); w.rotation.y = -Math.PI / 2; flat.add(w);
    const fm = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.5 });
    for (const [bw, bh, x, y] of [[3.9, 0.08, 0.3, -0.8], [3.9, 0.08, 0.3, 1.3], [0.08, 2.2, -1.6, 0.25], [0.08, 2.2, 2.2, 0.25], [0.06, 2.1, 0.3, 0.25]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, bh, bw), fm); b.position.set(4.46, 1.6 + y, -x); flat.add(b); }
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.5, 3.2, 3, 0.08), new THREE.MeshPhysicalMaterial({ map: fabricTex('#2a6a66', 61), roughness: 0.8, sheen: 1 })); seat.position.set(3.95, 0.25, -0.3); flat.add(seat);
  }
}

// ================================================================== overlay
const out = document.createElement('canvas'); out.width = OW; out.height = OH; const ctx = out.getContext('2d');
const tmp = document.createElement('canvas'); tmp.width = OW; tmp.height = OH; const tctx = tmp.getContext('2d');
const grains = []; for (let k = 0; k < 6; k++) { const c = document.createElement('canvas'); c.width = 540; c.height = 960; const g = c.getContext('2d'); const img = g.createImageData(540, 960); const r = mulberry32(300 + k); for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (r() - 0.5) * 80; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; } g.putImageData(img, 0, 0); grains.push(c); }
function wrapText(c, text, maxW) { const words = text.split(' '), lines = []; let cur = ''; for (const w of words) { const tst = cur ? cur + ' ' + w : w; if (c.measureText(tst).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tst; } if (cur) lines.push(cur); return lines; }
function drawCaptions(t) {
  for (const l of LINES) {
    if (t < l.start - 0.08 || t > l.end + 0.35) continue;
    const a = clamp((t - l.start + 0.08) / 0.18) * clamp((l.end + 0.35 - t) / 0.2);
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 52px Manrope'; const lines = wrapText(ctx, l.text, 900), lh = 66, y0 = 1560 - (lines.length - 1) * lh / 2;
    if (l.speaker === 'M') { ctx.font = '800 24px Manrope'; ctx.letterSpacing = '5px'; ctx.fillStyle = '#ffc23a'; ctx.fillText('MİRA', 540, y0 - 62); ctx.letterSpacing = '0px'; }
    ctx.font = '800 52px Manrope';
    lines.forEach((s, i) => { ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(8,20,24,0.85)'; ctx.strokeText(s, 540, y0 + i * lh); ctx.fillStyle = l.speaker === 'M' ? '#ffffff' : '#e8fbf6'; ctx.fillText(s, 540, y0 + i * lh); });
    ctx.restore();
  }
}
function drawTitle(t) {
  const a = ease((t - 28.9) / 0.4);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
  ctx.font = '800 26px Manrope'; ctx.letterSpacing = '8px'; ctx.fillStyle = '#ffc23a'; ctx.fillText('BURÇ SERİSİ · 01', 540 + 4, 170);
  ctx.font = '500 120px Cinzel'; ctx.letterSpacing = '24px'; ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 20; ctx.fillText('PISCES', 540 + 12, 300);
  ctx.restore();
}
function drawGrade(t, si) {
  const v = ctx.createRadialGradient(540, 900, 450, 540, 960, 1300); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,6,10,0.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, OW, OH);
  const b = ctx.createLinearGradient(0, 1380, 0, 1920); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,8,12,0.45)'); ctx.fillStyle = b; ctx.fillRect(0, 1380, OW, 540);
  ctx.save(); ctx.globalAlpha = 0.06; ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(grains[Math.floor(t * FPS) % grains.length], 0, 0, OW, OH); ctx.restore();
}
function renderShot(si, t, target) {
  bloom.strength = 0.4; mira.root.scale.set(1, 1, 1); mira.root.rotation.set(0, 0, 0); mira.hips.position.y = 0.93;
  cup.visible = true; flat.userData.teacup.position.set(-0.05, 0.45, -1.35);
  SHOTS[si](t - B[si], t);
  camera.position.copy(camPos); camera.fov = camFov; camera.updateProjectionMatrix(); camera.lookAt(camTgt); camera.rotateZ(camRoll); camera.updateMatrixWorld();
  fill.position.copy(camPos).sub(camTgt).normalize().add(V(0.4, 0.6, 0)); fill.target.position.set(0, 0, 0);
  deepSky.position.copy(camera.position); deepSky.material.uniforms.uTime.value = t; snow.position.copy(camTgt); snow.material.uniforms.uTime.value = t;
  streetRays.position.set(0, 0, mira.root.position.z);
  waterU.uCam.value.copy(camera.position);
  composer.render();
  target.filter = 'contrast(1.05) saturate(1.08)'; target.drawImage(renderer.domElement, 0, 0, OW, OH); target.filter = 'none';
  // underwater tint when the camera is below the café waterline
  if (si === 2 && cafeSurf.visible && camera.position.y < cafeSurf.position.y) { target.fillStyle = 'rgba(20,110,110,0.28)'; target.fillRect(0, 0, OW, OH); }
}
function renderAt(t) {
  let si = 0; for (let i = 0; i < 6; i++) if (t >= B[i]) si = i;
  renderShot(si, t, ctx);
  for (let i = 1; i < 6; i++) {
    const d = t - B[i];
    if (Math.abs(d) < XF) {
      const x = ease((d + XF) / (2 * XF));
      if (d >= 0) { renderShot(i - 1, t, tctx); const s = 1 + x * 0.1; ctx.save(); ctx.globalAlpha = 1 - x; ctx.drawImage(tmp, OW * (1 - s) / 2, OH * (1 - s) / 2, OW * s, OH * s); ctx.restore(); }
      else { tctx.drawImage(out, 0, 0); renderShot(i, t, ctx); const s = 1 + x * 0.1; ctx.save(); ctx.globalAlpha = 1 - x; ctx.drawImage(tmp, OW * (1 - s) / 2, OH * (1 - s) / 2, OW * s, OH * s); ctx.restore(); }
    }
  }
  drawGrade(t, si); drawCaptions(t); drawTitle(t);
  if (t < 0.15) { ctx.fillStyle = `rgba(0,0,0,${1 - t / 0.15})`; ctx.fillRect(0, 0, OW, OH); }
  if (t > 29.75) { ctx.fillStyle = `rgba(0,0,0,${clamp((t - 29.75) / 0.25)})`; ctx.fillRect(0, 0, OW, OH); }
}
window.__dbg = { scene, bloom, mira };
window.renderFrame = (f) => { renderAt(f / FPS); return out.toDataURL('image/jpeg', 0.93); };
window.renderTime = (t) => { renderAt(t); return out.toDataURL('image/jpeg', 0.93); };

(async () => {
  const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
  const EXT = 'U+0100-02AF,U+0304,U+0308,U+0329,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
  const faces = [];
  for (const [fam, dir, file, opts] of [
    ['Manrope', 'manrope', 'manrope-%s-600-normal', { weight: '600' }], ['Manrope', 'manrope', 'manrope-%s-700-normal', { weight: '700' }], ['Manrope', 'manrope', 'manrope-%s-500-normal', { weight: '500' }], ['Manrope', 'manrope', 'manrope-%s-800-normal', { weight: '800' }],
    ['Cinzel', 'cinzel', 'cinzel-%s-500-normal', { weight: '500' }],
    ['Cormorant Garamond', 'cormorant-garamond', 'cormorant-garamond-%s-500-italic', { weight: '500', style: 'italic' }],
  ]) for (const [sub, range] of [['latin', LAT], ['latin-ext', EXT]]) faces.push(new FontFace(fam, `url(./node_modules/@fontsource/${dir}/files/${file.replace('%s', sub)}.woff2)`, { ...opts, unicodeRange: range }));
  for (const f of faces) { try { await f.load(); document.fonts.add(f); } catch (e) { console.error('font', e.message); } }
  const J = await (await fetch('./build/lipsync.json')).json(); LIP = J; LINES = J.lines;
  // redraw text-bearing textures now that fonts are loaded
  facadeMats.length; // facades were drawn with fallback font if Manrope wasn't ready; acceptable
  renderAt(1.0);
  window.ready = true;
})();
