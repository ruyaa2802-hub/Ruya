// Pisces — 30 s vertical 3D short (adult / cinematic style).
// Deterministic: window.renderFrame(frame) renders one frame and returns a JPEG data URL.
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
const back = x => { x = clamp(x); const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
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
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x05061a, 0.02);
const camera = new THREE.PerspectiveCamera(42, RW / RH, 0.05, 700);
const rt = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.42, 0.45, 0.95);
composer.addPass(bloom);
composer.addPass(new OutputPass());

scene.add(new THREE.HemisphereLight(0x6fd8ff, 0x2a0a4a, 0.6));
const fill = new THREE.DirectionalLight(0xffeef6, 0.9); scene.add(fill);
const key = new THREE.DirectionalLight(0xfff2e8, 1.7); key.position.set(4, 5, 6); scene.add(key);
const rimL = new THREE.DirectionalLight(0x22e6ff, 2.2); rimL.position.set(-6, 3, -6); scene.add(rimL);
const rimR = new THREE.DirectionalLight(0xff2fb4, 1.9); rimR.position.set(6, 1, -5); scene.add(rimR);

// ------------------------------------------------------------------ textures
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const glowTex = canvasTex(256, 256, (g) => {
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
});
const mistTex = canvasTex(512, 512, (g) => {
  const r = mulberry32(77);
  for (let i = 0; i < 70; i++) {
    const x = 256 + (r() - 0.5) * 300, y = 256 + (r() - 0.5) * 300, rad = 40 + r() * 120;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(255,255,255,${0.05 + r() * 0.08})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  }
  const m = g.createRadialGradient(256, 256, 120, 256, 256, 256); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = m; g.fillRect(0, 0, 512, 512);
});
function glowSprite(color, scale, opacity = 1, tex = glowTex) {
  const m = new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const s = new THREE.Sprite(m); s.scale.setScalar(scale); return s;
}
function glyphTex(ch, color = '#ffffff', glow = '#7ff') {
  return canvasTex(256, 256, (g) => {
    g.font = '150px "DejaVu Sans"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = glow; g.shadowBlur = 24; g.fillStyle = color;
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
float fbm(vec3 p){float s=0.0,a=0.5;for(int i=0;i<5;i++){s+=a*noise(p);p*=2.03;a*=0.5;}return s;}
vec3 safe(vec3 c){ if(!(c.r>=0.0&&c.g>=0.0&&c.b>=0.0&&c.r<20.0&&c.g<20.0&&c.b<20.0)) return vec3(0.0); return c; }`;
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
   vec3 col=mix(cBot,cMid,smoothstep(-0.7,0.1,h)); col=mix(col,cTop,smoothstep(0.1,0.9,h));
   float n1=fbm(d*2.0+vec3(0.0,uTime*0.035,uTime*0.025)); float n2=fbm(d*4.6-vec3(uTime*0.03,0.0,0.0)+5.0);
   float n3=fbm(d*9.0+n1*2.0);
   col+=cA*pow(clamp(n1+0.4,0.0,1.0),3.2)*0.95*(0.7+0.6*n3); col+=cB*pow(clamp(n2+0.36,0.0,1.0),3.4)*0.85;
   col+=vec3(0.05,0.55,0.8)*exp(-pow((h+0.05)*5.0,2.0))*0.18;
   gl_FragColor=vec4(safe(col),1.0); }`
}));
sky.renderOrder = -10; scene.add(sky);
const PAL = {
  hook: ['#1a0b3d', '#0a3d6b', '#02010a', '#00d9ff', '#d62fb8'],
  myth: ['#140a36', '#07506a', '#010208', '#e8a838', '#00c8e0'],
  dream: ['#2b0f55', '#0e5a7a', '#05021a', '#ff4fb8', '#7a5cff'],
  comedy: ['#1c0a3a', '#0b4a66', '#02030c', '#ff3f8a', '#00e0c0'],
  ending: ['#2a0c4a', '#311a7a', '#04021a', '#00f0ff', '#ffb040'],
  final: ['#0d0620', '#081e3a', '#010006', '#c02fa0', '#00c0d8'],
};
function setSky(p) { const k = ['cTop', 'cMid', 'cBot', 'cA', 'cB']; k.forEach((n, i) => skyU[n].value.set(p[i])); scene.fog.color.set(p[2]).lerp(new THREE.Color(p[1]), 0.3); }

// ------------------------------------------------------------------ star points
function makeStars(n, rMin, rMax, sizeMin, sizeMax, palette) {
  const pos = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n), col = new Float32Array(n * 3);
  const cols = palette || [HDR(1, 1, 1), HDR(1, 0.8, 0.45), HDR(0.45, 1, 1), HDR(0.9, 0.55, 1)];
  for (let i = 0; i < n; i++) {
    const v = V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(R(rMin, rMax));
    pos.set([v.x, v.y, v.z], i * 3); size[i] = R(sizeMin, sizeMax) * (rand() < 0.06 ? 2.2 : 1); ph[i] = rand();
    const c = cols[Math.floor(rand() * cols.length)]; col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  g.setAttribute('phase', new THREE.BufferAttribute(ph, 1)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute float size; attribute float phase; attribute vec3 aColor; uniform float uTime; varying vec3 vC; varying float vA;
    void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); float tw=0.55+0.45*sin(uTime*(1.5+phase*4.0)+phase*30.0);
     vA=tw; vC=aColor; gl_PointSize=clamp(size*tw*(${RH * 0.5}.0/ max(-mv.z,0.5)), 0.0, 40.0); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 c=gl_PointCoord-0.5; float d=clamp(1.0-length(c)*2.0,0.0,1.0);
     float core=d*d*d; float cx=clamp(1.0-abs(c.x)*18.0,0.0,1.0)*clamp(1.0-abs(c.y)*2.0,0.0,1.0); float cy=clamp(1.0-abs(c.y)*18.0,0.0,1.0)*clamp(1.0-abs(c.x)*2.0,0.0,1.0);
     float a=clamp((core+max(cx,cy)*0.6)*vA,0.0,1.0); if(a<0.004) discard; gl_FragColor=vec4(vC*1.5, a); }`
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}
const farStars = makeStars(3200, 120, 320, 1.0, 2.6); scene.add(farStars);
const plankton = makeStars(700, 2, 22, 0.03, 0.08, [HDR(0.5, 1, 1), HDR(1, 0.85, 0.6), HDR(0.8, 0.6, 1)]); scene.add(plankton);

// ------------------------------------------------------------------ fine bubbles (instanced)
const bubbleMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uGain: { value: 1 } },
  vertexShader: FRESNEL_VS,
  fragmentShader: NOISE + `uniform float uTime; uniform float uGain; varying vec3 vN; varying vec3 vV;
  void main(){ float f=clamp(1.0-abs(dot(vN,vV)),0.0,1.0); vec3 irid=0.5+0.5*cos(6.2831*(f*1.3+vN.y*0.4+uTime*0.1+vec3(0.0,0.33,0.67)));
   vec3 col=mix(vec3(0.3,0.9,1.0),irid,0.4)*pow(f,2.4)*1.2;
   float sp=pow(max(dot(vN,normalize(vec3(-0.4,0.6,0.7))),0.0),40.0)*1.8;
   gl_FragColor=vec4(safe((col+sp)*uGain),1.0); }`
});
const BN = 70;
const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), bubbleMat, BN);
bubbles.frustumCulled = false; scene.add(bubbles);
const bubbleData = [];
for (let i = 0; i < BN; i++) bubbleData.push({ x: R(-9, 9), y: R(0, 22), z: R(-14, 4), s: R(0.02, 0.11), sp: R(0.5, 1.8), ph: R(0, 6.28) });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _p = V();
function updateBubbles(t, anchor) {
  for (let i = 0; i < BN; i++) {
    const b = bubbleData[i];
    const y = ((b.y + t * b.sp) % 22) - 11;
    _p.set(anchor.x + b.x + Math.sin(t * 1.3 + b.ph) * 0.3, anchor.y + y, anchor.z + b.z);
    _s.setScalar(b.s); _m.compose(_p, _q, _s); bubbles.setMatrixAt(i, _m);
  }
  bubbles.instanceMatrix.needsUpdate = true;
}

// ------------------------------------------------------------------ volumetric light shafts
const rayMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uCol: { value: HDR(0.3, 0.85, 1.0) }, uA: { value: 0.07 } },
  vertexShader: FRESNEL_VS,
  fragmentShader: `uniform vec3 uCol; uniform float uA; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
  void main(){ float e=pow(abs(dot(vN,vV)),2.0); float f=pow(vUv.y,1.4); gl_FragColor=vec4(uCol, clamp(e*f*uA,0.0,1.0)); }`
});
const rays = new THREE.Group(); scene.add(rays);
for (let i = 0; i < 8; i++) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(R(0.6, 1.8), 44, 32, 1, true), rayMat);
  m.position.set(R(-12, 12), 9, R(-18, -3)); m.rotation.z = R(-0.3, 0.3) + 0.25; m.rotation.x = R(-0.15, 0.1); m.userData.ph = R(0, 6);
  rays.add(m);
}

// ------------------------------------------------------------------ seabed with caustics
const seabedU = { uTime: { value: 0 }, uFog: { value: new THREE.Color() }, uCam: { value: V() } };
const seabed = new THREE.Mesh(new THREE.PlaneGeometry(260, 260, 1, 1), new THREE.ShaderMaterial({
  uniforms: seabedU, fog: false,
  vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: NOISE + `uniform float uTime; uniform vec3 uFog; uniform vec3 uCam; varying vec3 vW;
  float caustic(vec2 uv,float t){ vec2 p=mod(uv*6.2831,6.2831)-250.0; vec2 i=p; float c=1.0; float inten=0.005;
   for(int n=0;n<4;n++){ float tt=t*(1.0-(3.5/float(n+1))); i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x));
    c+=1.0/length(vec2(p.x/(sin(i.x+tt)/inten),p.y/(cos(i.y+tt)/inten))); }
   c/=4.0; c=1.17-pow(c,1.4); return pow(abs(c),8.0); }
  void main(){ vec2 uv=vW.xz*0.06; float c=clamp(caustic(uv,uTime*0.5),0.0,1.0);
   vec3 base=mix(vec3(0.05,0.02,0.12),vec3(0.01,0.08,0.14),0.5+0.5*sin(vW.x*0.08+vW.z*0.05));
   vec3 col=base+vec3(0.1,0.75,0.9)*c*0.5;
   float d=length(vW.xz-uCam.xz); col=mix(col,uFog,1.0-exp(-d*0.045));
   gl_FragColor=vec4(safe(col),1.0); }`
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
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), seg, r, 10, false), mat);
}

// ------------------------------------------------------------------ fins / sheer fabric
function makeFinTex(c0, c1, c2) {
  return canvasTex(256, 256, (g) => {
    const gr = g.createLinearGradient(0, 256, 0, 0);
    gr.addColorStop(0, c0); gr.addColorStop(0.55, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5;
    for (let i = 1; i < 20; i++) { const x = i / 20 * 256; g.beginPath(); g.moveTo(x, 256); g.lineTo(x + Math.sin(i) * 6, 6); g.stroke(); }
    const e = g.createLinearGradient(0, 22, 0, 0); e.addColorStop(0, 'rgba(255,255,255,0)'); e.addColorStop(1, 'rgba(220,255,255,0.7)');
    g.fillStyle = e; g.fillRect(0, 0, 256, 22);
  });
}
const finTex = makeFinTex('rgba(40,220,255,0.35)', 'rgba(110,80,255,0.38)', 'rgba(255,60,190,0.6)');
const finTexGold = makeFinTex('rgba(255,200,90,0.3)', 'rgba(255,120,80,0.35)', 'rgba(255,60,170,0.55)');
function finGeometry(len, spread, scallops = 6) {
  const shape = new THREE.Shape(); const N = 64;
  shape.moveTo(0, 0);
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = lerp(-spread, spread, u);
    const r = len * (0.86 + 0.14 * Math.abs(Math.sin(u * Math.PI * scallops)));
    shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(shape, 1);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); uv.setXY(i, clamp((Math.atan2(y, x) / spread + 1) / 2), clamp(Math.hypot(x, y) / len)); }
  return g;
}
function finMaterial(tex = finTex, emissive = 0x6a1fff) {
  return new THREE.MeshPhysicalMaterial({ map: tex, emissive, emissiveIntensity: 0.25, transparent: true, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1, iridescence: 0.8 });
}

// ------------------------------------------------------------------ Pisces symbol
function makePisces(color, glowColor, radius = 0.12) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, fog: false });
  const gmat = new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) { const a = lerp(-0.95, 0.95, i / 24); pts.push(V(s * (-2.55 + 1.6 * Math.cos(a)), 1.6 * Math.sin(a) * 1.15, 0)); }
    g.add(staticTube(pts, radius, mat, 60)); g.add(staticTube(pts, radius * 3, gmat, 60));
  }
  const bar = [V(-1.15, 0, 0), V(0, 0, 0), V(1.15, 0, 0)];
  g.add(staticTube(bar, radius, mat, 10)); g.add(staticTube(bar, radius * 3, gmat, 10));
  return g;
}

// ------------------------------------------------------------------ the Pisces spirit (adult proportions)
const SKIN = new THREE.MeshPhysicalMaterial({ color: 0xf7dcd4, roughness: 0.45, sheen: 0.8, sheenColor: new THREE.Color(0xffb8d8), sheenRoughness: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.35, iridescence: 0.2, iridescenceIOR: 1.5, emissive: 0x2a1418 });
const HAIR = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, sheen: 1, sheenColor: new THREE.Color(0x60f0ff), clearcoat: 0.8, emissive: 0x0a0630, emissiveIntensity: 1.0 });
const HAIRCAP = new THREE.MeshPhysicalMaterial({ color: 0x0c2f6e, roughness: 0.3, sheen: 1, sheenColor: new THREE.Color(0x40e0ff), clearcoat: 0.8, emissive: 0x020818 });
const GOLD = new THREE.MeshPhysicalMaterial({ color: 0xe8b85a, metalness: 1, roughness: 0.18, emissive: 0x6a3a08, emissiveIntensity: 0.6 });
const LIPMAT = new THREE.MeshPhysicalMaterial({ color: 0xb4566e, roughness: 0.25, clearcoat: 1, sheen: 0.6, sheenColor: new THREE.Color(0xff7ac0), emissive: 0x1e0410 });
const hairColor = (u) => {
  const a = new THREE.Color(0x06143a), b = new THREE.Color(0x0b4fa8), c = new THREE.Color(0x10c8e6), d = new THREE.Color(0x7a3cff);
  if (u < 0.3) return a.lerp(b, u / 0.3); if (u < 0.75) return b.lerp(c, (u - 0.3) / 0.45); return c.lerp(d, (u - 0.75) / 0.25);
};
const gownTex = canvasTex(1024, 1024, (g, w, h) => {
  const gr = g.createLinearGradient(0, h, 0, 0); // canvas bottom = hem (v=0)
  gr.addColorStop(0, '#0a7fa0'); gr.addColorStop(0.15, '#1b1f6e'); gr.addColorStop(0.55, '#0e0a3a'); gr.addColorStop(0.9, '#120a40'); gr.addColorStop(1, '#2a1260');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const r = mulberry32(5);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${180 + r() * 75},${220 + r() * 35},255,${0.2 + r() * 0.5})`; const x = r() * w, y = r() * h, s = r() * 1.8 + 0.4; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(240,195,100,0.95)'; g.lineWidth = 3;
  for (let k = 0; k < 5; k++) { g.beginPath(); for (let x = 0; x <= w; x += 4) { const y = h - 40 - k * 26 + Math.sin(x / 40 + k) * 10 + Math.sin(x / 13) * 3; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 0; x <= w; x += 4) { const y = 60 + k * 30 + Math.sin(x / 32 + k * 2) * 8; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  g.lineWidth = 2; g.strokeStyle = 'rgba(240,195,100,0.6)';
  for (let i = 0; i < 16; i++) { const x = i * 64 + 32; g.beginPath(); g.moveTo(x, 150); for (let y = 150; y < 600; y += 6) g.lineTo(x + Math.sin(y / 30 + i) * 14, y); g.stroke(); }
});
gownTex.wrapS = THREE.RepeatWrapping;
const GOWN = new THREE.MeshPhysicalMaterial({ map: gownTex, emissiveMap: gownTex, emissive: 0xffffff, emissiveIntensity: 0.28, roughness: 0.38, sheen: 1, sheenColor: new THREE.Color(0x3fd8ff), sheenRoughness: 0.3, side: THREE.DoubleSide });

const irisMat = new THREE.ShaderMaterial({
  uniforms: { uPupil: { value: 0.33 }, uGlow: { value: 1.0 } },
  vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform float uPupil; uniform float uGlow; varying vec3 vP;
  void main(){ float a=acos(clamp(vP.y/1.012,-1.0,1.0)); float r=a/0.86; float ang=atan(vP.z,vP.x);
   vec3 c1=vec3(0.1,1.0,0.9), c2=vec3(0.0,0.55,0.75), c3=vec3(0.02,0.12,0.3);
   vec3 col=mix(c1,c2,smoothstep(0.3,0.8,r)); col=mix(col,c3,smoothstep(0.75,1.0,r));
   col*=0.75+0.35*sin(ang*31.0+r*9.0+sin(ang*7.0)*2.0);
   col+=vec3(0.9,0.75,0.3)*(1.0-smoothstep(uPupil,uPupil+0.14,r))*0.35;
   col=mix(col,vec3(0.0,0.02,0.05),smoothstep(0.88,1.0,r));
   col=mix(col,vec3(0.0,0.0,0.02),1.0-smoothstep(uPupil-0.03,uPupil+0.03,r));
   gl_FragColor=vec4(col*0.85*uGlow,1.0); }`
});

// head shape: oval with a tapered jaw
function headGeometry(scale = 1) {
  const g = new THREE.SphereGeometry(scale, 72, 56);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / scale, y = p.getY(i) / scale, z = p.getZ(i) / scale;
    let X = x * 0.86, Y = y * 1.0, Z = z * 0.92;
    if (y < 0) { const k = -y; X *= 1 - 0.24 * k * k; Z *= 1 - 0.08 * k * k; Y *= 1 + 0.04 * k; }
    p.setXYZ(i, X * scale, Y * scale, Z * scale);
  }
  g.computeVertexNormals(); return g;
}

class Spirit {
  constructor() {
    this.root = new THREE.Group(); this.torso = new THREE.Group(); this.head = new THREE.Group();
    this.root.add(this.torso); this.torso.add(this.head); this.head.position.y = -0.3;
    const H = this.head;
    this.aura = glowSprite(HDR(0.15, 0.6, 0.9), 9, 0.1); this.aura.position.set(0, -1.6, -2); this.torso.add(this.aura);
    H.add(new THREE.Mesh(headGeometry(1), SKIN));
    const bridge = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), SKIN); bridge.scale.set(0.045, 0.17, 0.05); bridge.position.set(0, -0.08, 0.86); H.add(bridge);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), SKIN); tip.scale.set(0.065, 0.055, 0.06); tip.position.set(0, -0.24, 0.9); H.add(tip);
    // bioluminescent scales on the cheekbones / temples
    this.freckles = new THREE.Group(); H.add(this.freckles);
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const u = i / 8, x = s * lerp(0.36, 0.72, u), y = lerp(-0.2, 0.18, u * u) + R(-0.03, 0.03);
      const zz = 0.9 * Math.sqrt(Math.max(0.02, 1 - Math.pow(x / 0.84, 2) - Math.pow(y / 1.08, 2))) + 0.02;
      const sp = glowSprite(HDR(0.3, 1.4, 1.6), R(0.035, 0.06), 0.9); sp.position.set(x, y, zz); this.freckles.add(sp);
    }
    this.eyes = [-1, 1].map(s => this.makeEye(s));
    this.brows = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 0.33, 0.27, 0.83); g.rotation.y = s * 0.32;
      const pts = [V(-s * 0.15, -0.03, 0), V(s * 0.02, 0.03, 0.01), V(s * 0.17, 0.0, -0.03), V(s * 0.24, -0.06, -0.07)];
      g.add(staticTube(pts, 0.016, new THREE.MeshStandardMaterial({ color: 0x0a1a3a, emissive: 0x041030 }), 20)); H.add(g); return g;
    });
    this.mouth = new THREE.Group(); this.mouth.position.set(0, -0.5, 0.76); this.mouth.rotation.x = 0.3; H.add(this.mouth);
    this.upLip = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), LIPMAT);
    this.loLip = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), LIPMAT);
    this.mInner = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshStandardMaterial({ color: 0x2a0418, roughness: 0.9 }));
    this.teeth = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), new THREE.MeshStandardMaterial({ color: 0xf4f0f0, roughness: 0.4 }));
    this.mouth.add(this.mInner, this.teeth, this.upLip, this.loLip);
    this.ears = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 0.8, -0.02, -0.1);
      const f = new THREE.Mesh(finGeometry(0.9, 0.42, 3), finMaterial()); f.rotation.set(0, s > 0 ? -0.6 : Math.PI + 0.6, s * 0.55);
      g.add(f); H.add(g); return g;
    });
    const capS = [0.86 * 1.05, 1.0 * 1.05, 0.92 * 1.05];
    const cap1 = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, 0.9), HAIRCAP); cap1.scale.set(...capS); H.add(cap1);
    const cap2 = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, Math.PI, Math.PI, 0, 2.2), HAIRCAP); cap2.scale.set(...capS); H.add(cap2);
    this.strands = [];
    const NS = 90;
    for (let k = 0; k < NS; k++) {
      const al = lerp(-1.75, 1.75, k / (NS - 1)) + R(-0.05, 0.05), th = R(0.25, 1.4);
      const dir = V(Math.sin(al) * Math.sin(th) * 0.86, Math.cos(th) * 1.0, -Math.cos(al) * Math.sin(th) * 0.92);
      const front = Math.abs(al) > 1.35 && rand() < 0.55;
      const tube = new Tube(40, 6, HAIR, hairColor); H.add(tube.mesh);
      this.strands.push({ tube, dir, L: R(4.2, 6.2), fl: R(-0.1, 0.5), ph: R(0, 6.28) * 0.35 + Math.floor(k / 6) * 0.9, r0: R(0.026, 0.045), front, side: Math.sign(al) || 1 });
    }
    for (let k = 0; k < 10; k++) {
      const s = k < 5 ? -1 : 1, al = Math.PI - s * (0.52 + (k % 5) * 0.07), th = 0.52 + (k % 5) * 0.05;
      const dir = V(Math.sin(al) * Math.sin(th) * 0.86, Math.cos(th) * 1.0, -Math.cos(al) * Math.sin(th) * 0.92);
      const tube = new Tube(40, 7, HAIR, hairColor); H.add(tube.mesh);
      this.strands.push({ tube, dir, L: R(3.6, 4.4), fl: 0, ph: R(0, 0.6), r0: 0.032, bang: true, side: s });
    }
    const circ = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 8, 96), GOLD); circ.scale.set(0.9, 1, 0.96); circ.rotation.x = Math.PI / 2 - 0.42; circ.position.set(0, 0.5, -0.12);
    const emb = makePisces(HDR(2.2, 1.6, 0.6), HDR(1, 0.7, 0.2), 0.1); emb.scale.setScalar(0.07); emb.position.set(0, 0.7, 0.78); emb.rotation.x = -0.4; H.add(emb);
    const tear = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: HDR(0.3, 1.8, 2.0) })); tear.scale.y = 1.8; tear.position.set(0, 0.6, 0.86); H.add(tear);
    this.tiaraGlow = glowSprite(HDR(0.3, 1.0, 1.2), 0.5, 0.6); this.tiaraGlow.position.set(0, 0.62, 0.88); H.add(this.tiaraGlow);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.9, 28), SKIN); neck.position.y = -1.4; this.torso.add(neck);
    const prof = [[2.4, -9.6], [2.05, -8.6], [1.62, -7.3], [1.25, -6.0], [0.98, -4.85], [0.86, -4.25], [0.6, -3.55], [0.7, -3.05], [0.84, -2.55], [0.98, -2.12], [0.86, -1.9], [0.45, -1.78], [0.25, -1.72]].map(([r, y]) => new THREE.Vector2(r, y));
    const lg = new THREE.LatheGeometry(prof, 80);
    { const p = lg.attributes.position; for (let i = 0; i < p.count; i++) { if (p.getY(i) > -5) p.setZ(i, p.getZ(i) * 0.72); } lg.computeVertexNormals(); }
    this.gownBase = lg.attributes.position.array.slice();
    this.gown = new THREE.Mesh(lg, GOWN); this.torso.add(this.gown);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 8, 64), GOLD); collar.position.y = -1.78; collar.rotation.x = Math.PI / 2 + 0.25; collar.scale.y = 0.75; this.torso.add(collar);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 8, 64), GOLD); belt.position.y = -3.55; belt.rotation.x = Math.PI / 2; belt.scale.y = 0.72; this.torso.add(belt);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: HDR(0.25, 1.6, 1.8) })); gem.position.set(0, -2.05, 0.66); gem.scale.y = 1.6; this.torso.add(gem);
    const gemGlow = glowSprite(HDR(0.2, 0.9, 1), 0.6, 0.7); gemGlow.position.copy(gem.position); this.torso.add(gemGlow);
    this.cape = [-1, 1].map(s => {
      const f = new THREE.Mesh(finGeometry(5.5, 0.22, 4), finMaterial(finTex, 0x2a0a8a)); f.position.set(s * 0.85, -1.95, -0.35);
      this.torso.add(f); return f;
    });
    this.tail = new THREE.Group(); this.tail.position.y = -9.4; this.torso.add(this.tail);
    for (const s of [-1, 1]) { const f = new THREE.Mesh(finGeometry(3.2, 0.5, 5), finMaterial()); f.rotation.z = -Math.PI / 2 + s * 0.5; this.tail.add(f); }
    this.arms = [-1, 1].map(s => {
      const tube = new Tube(24, 12, SKIN); this.torso.add(tube.mesh);
      const sleeve = new Tube(16, 12, finMaterial(finTex, 0x2a0a8a)); this.torso.add(sleeve.mesh);
      const hand = new THREE.Group(); this.torso.add(hand);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), SKIN); palm.scale.set(0.1, 0.15, 0.055); palm.position.y = -0.1; hand.add(palm);
      for (let f = 0; f < 4; f++) {
        const fg = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.16, 4, 8), SKIN);
        fg.position.set(lerp(-0.06, 0.06, f / 3), -0.32 + Math.abs(f - 1.5) * 0.02, 0); fg.rotation.z = lerp(0.12, -0.12, f / 3); hand.add(fg);
      }
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.1, 4, 8), SKIN); th.position.set(-s * 0.09, -0.15, 0.03); th.rotation.z = s * 0.6; hand.add(th);
      const bracelet = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 32), GOLD); bracelet.rotation.x = Math.PI / 2; bracelet.position.y = 0.06; hand.add(bracelet);
      return { s, tube, sleeve, hand, sh: V(s * 0.95, -2.02, -0.05) };
    });
    this.handTargets = { l: V(), le: V(), r: V(), re: V() };
    this.handTwist = { l: 0, r: 0 };
  }
  makeEye(s) {
    const g = new THREE.Group(); g.position.set(s * 0.32, 0.02, 0.76); g.rotation.y = s * 0.3; this.head.add(g);
    const sc = new THREE.Group(); sc.scale.set(0.235, 0.235, 0.14); g.add(sc);
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xeef2f8, roughness: 0.25, clearcoat: 1, emissive: 0x0a0c14 })));
    const ip = new THREE.Group(); sc.add(ip);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(1.012, 48, 24, 0, Math.PI * 2, 0, 0.86), irisMat); iris.rotation.x = Math.PI / 2; ip.add(iris);
    const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshBasicMaterial({ color: HDR(1.1, 1.1, 1.1) })); h1.position.set(-0.28, 0.3, 0.96); sc.add(h1);
    const lid = new THREE.Group(); sc.add(lid);
    lid.add(new THREE.Mesh(new THREE.SphereGeometry(1.08, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), SKIN));
    const linerM = new THREE.MeshStandardMaterial({ color: 0x07040f, emissive: 0x020106 });
    const liner = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.1, 8, 64), linerM); liner.rotation.x = Math.PI / 2; lid.add(liner);
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.75, 8), linerM);
    wing.position.set(s * 1.25, 0.12, 0.25); wing.rotation.z = -s * 1.15; lid.add(wing);
    for (let k = 0; k < 5; k++) {
      const a = s > 0 ? lerp(0.15, 1.1, k / 4) : Math.PI - lerp(0.15, 1.1, k / 4);
      const l = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.42, 6), linerM);
      l.position.set(Math.cos(a) * 1.1, 0.06, Math.sin(a) * 1.1); l.rotation.z = -s * (0.8 + k * 0.12); l.rotation.x = 0.55; lid.add(l);
    }
    const lower = new THREE.Group(); sc.add(lower);
    lower.add(new THREE.Mesh(new THREE.SphereGeometry(1.06, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), SKIN));
    const ll = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.025, 6, 64), new THREE.MeshStandardMaterial({ color: 0xc89aa0 })); ll.rotation.x = Math.PI / 2; lower.add(ll);
    lower.rotation.x = 0.72;
    return { g, sc, ip, lid, lower };
  }
  update(t, P) {
    const H = this.head;
    H.rotation.set(P.pitch || 0, P.yaw || 0, P.roll || 0);
    this.torso.rotation.z = P.lean || 0; this.torso.rotation.x = P.leanX || 0; this.torso.rotation.y = P.turn || 0;
    const closure = Math.max(P.blink || 0, 0.27 + (P.lid || 0) * 0.7 - (P.eyeOpen || 0) * 0.3);
    for (const e of this.eyes) {
      e.lid.rotation.x = lerp(-1.3, 1.3, closure);
      e.lower.rotation.x = 0.72 + 0.12 * (P.smile || 0) - 0.15 * (P.eyeOpen || 0);
      e.ip.rotation.set(-(P.lookY || 0) * 0.4, (P.lookX || 0) * 0.5, 0);
    }
    irisMat.uniforms.uPupil.value = P.pupil ?? 0.33; irisMat.uniforms.uGlow.value = P.irisGlow ?? 1.0;
    this.brows.forEach((b, i) => { const s = i ? 1 : -1; b.position.y = 0.27 + (P.browY || 0) + (P.browAsym || 0) * s; b.rotation.z = s * (P.browTilt || 0); });
    const o = clamp(P.open || 0), rd = clamp(P.round || 0), w = (1 - 0.3 * rd) * (1 + 0.1 * (P.smile || 0));
    const gap = o * 0.1;
    this.upLip.scale.set(0.13 * w, 0.024, 0.045); this.upLip.position.set(0, 0.022 + gap * 0.25, 0.02);
    this.loLip.scale.set(0.115 * w, 0.032, 0.05); this.loLip.position.set(0, -0.035 - gap * 0.75, 0.02);
    this.mInner.visible = this.teeth.visible = o > 0.06;
    this.mInner.scale.set(0.12 * w, 0.008 + gap * 0.5, 0.04); this.mInner.position.set(0, -gap * 0.25, 0.0);
    this.teeth.scale.set(0.085 * w, 0.014, 0.03); this.teeth.position.set(0, 0.01 + gap * 0.15, 0.015);
    this.mouth.position.y = -0.5 + (P.smile || 0) * 0.01;
    this.ears.forEach((e, i) => { const s = i ? 1 : -1; e.rotation.set(0.1 * Math.sin(t * 2.3 + i), s * (0.12 * Math.sin(t * 3.1 + i)), 0); });
    const wind = P.wind || 0;
    this.cape.forEach((f, i) => { const s = i ? 1 : -1; f.rotation.set(0.35 + 0.1 * Math.sin(t * 1.7 + i) + wind * 0.3, s * 0.35, -Math.PI / 2 - s * (0.18 + 0.05 * Math.sin(t * 1.3 + i))); });
    this.tail.children.forEach((f, i) => { const s = i ? 1 : -1; f.rotation.z = -Math.PI / 2 + s * (0.5 + 0.12 * Math.sin(t * 2.2)); f.rotation.x = 0.3 * Math.sin(t * 1.8 + i); });
    const tmp = V();
    for (const st of this.strands) {
      const pts = st.tube.pts, n = pts.length - 1;
      for (let i = 0; i <= n; i++) {
        const s = i / n, L = st.L, ph = st.ph;
        const wv = Math.sin(t * 1.6 - s * 4.2 + ph) * s * 0.45 + wind * s * s * 0.5 * Math.sin(t * 7 + ph);
        const wv2 = Math.cos(t * 1.3 - s * 3.5 + ph * 1.3) * s * 0.35;
        tmp.copy(st.dir).multiplyScalar(1.03);
        if (st.bang) {
          tmp.x += st.side * (0.12 * s + 0.35 * s * s) + wv2 * 0.25;
          tmp.y += -L * s + wv * 0.12;
          tmp.z += -0.25 * s * s + wv * 0.1;
        } else if (st.front) {
          tmp.x += st.side * (0.25 * s + 0.2 * s * s) + wv2 * 0.3;
          tmp.y += -L * s * 0.95 + wv * 0.15;
          tmp.z += 0.2 * s + wv * 0.15;
        } else {
          tmp.x += st.dir.x * L * s * 0.3 + wv2;
          tmp.y += L * s * (-0.8 + st.fl * 0.45) + wv * 0.4;
          tmp.z += -L * s * 0.4 + wv * 0.5 - wind * s;
        }
        const q = Math.hypot(tmp.x / 0.86, tmp.y / 1.0, tmp.z / 0.92), lim = 1.04 + 0.06 * Math.min(1, s * 5);
        if (q < lim && tmp.y > -1.2) tmp.multiplyScalar(lim / q);
        if (tmp.y < -1.0) {
          const rr = tmp.y > -1.9 ? 0.35 : 1.06, h = Math.hypot(tmp.x, tmp.z / 0.72);
          if (h < rr) { const k = rr / Math.max(h, 1e-3); tmp.x *= k; tmp.z *= k; }
        }
        pts[i].copy(tmp);
      }
      st.tube.update(u => st.r0 * Math.pow(1 - u, 0.8) + 0.012);
    }
    const pos = this.gown.geometry.attributes.position, base = this.gownBase;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
      if (y < -4.3) {
        const k = (-4.3 - y) / 5.3, a = Math.atan2(z, x);
        const rr = 1 + 0.06 * k * Math.sin(a * 5 + t * 2.4) + 0.04 * k * Math.sin(a * 3 - t * 1.6);
        pos.setXYZ(i, x * rr + k * k * 0.35 * Math.sin(t * 1.2), y + k * 0.08 * Math.sin(a * 4 + t * 2.2), z * rr - k * k * (0.45 + wind * 0.5));
      }
    }
    pos.needsUpdate = true; this.gown.geometry.computeVertexNormals();
    this.tail.position.set(0.35 * Math.sin(t * 1.2), -9.4, -0.6);
    const HT = this.handTargets;
    for (const a of this.arms) {
      const hand = a.s < 0 ? HT.l : HT.r, el = a.s < 0 ? HT.le : HT.re;
      const c = new THREE.QuadraticBezierCurve3(a.sh, el, hand);
      for (let i = 0; i <= 24; i++) c.getPoint(i / 24, a.tube.pts[i]);
      a.tube.update(u => lerp(0.15, 0.075, u));
      for (let i = 0; i <= 16; i++) c.getPoint(i / 16 * 0.75, a.sleeve.pts[i]);
      a.sleeve.update(u => 0.19 + 0.2 * u * u);
      const dir = V().subVectors(hand, c.getPoint(0.85)).normalize();
      a.hand.position.copy(hand); a.hand.quaternion.setFromUnitVectors(V(0, -1, 0), dir);
      a.hand.rotateY((a.s < 0 ? this.handTwist.l : this.handTwist.r));
    }
    this.aura.material.opacity = 0.08 + 0.03 * Math.sin(t * 2);
    this.freckles.children.forEach((f, i) => { f.material.opacity = clamp(0.55 + 0.35 * Math.sin(t * 2.5 + i * 1.7) * (P.glowFreckles ?? 1)); });
    this.tiaraGlow.material.opacity = P.tiara ?? 0.5;
  }
}
const spirit = new Spirit(); scene.add(spirit.root);

// ------------------------------------------------------------------ veil-tail fish
function makeFish(cA, cB, s = 1, ft = finTex) {
  const g = new THREE.Group(); const inner = new THREE.Group(); inner.scale.setScalar(s); g.add(inner);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshPhysicalMaterial({ color: cA, emissive: cA, emissiveIntensity: 0.22, roughness: 0.2, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8, sheen: 1, sheenColor: new THREE.Color(cB) }));
  body.scale.set(0.3, 0.4, 1.0); inner.add(body);
  const tg = finGeometry(2.0, 0.6, 3); tg.rotateY(Math.PI / 2);
  const tail = new THREE.Mesh(tg, finMaterial(ft, cB)); tail.position.z = -0.85; inner.add(tail);
  const dg = finGeometry(1.0, 0.45, 3); dg.rotateZ(Math.PI / 2); dg.rotateY(Math.PI / 2);
  const dorsal = new THREE.Mesh(dg, finMaterial(ft, cB)); dorsal.position.set(0, 0.3, -0.05); dorsal.rotation.x = -0.9; inner.add(dorsal);
  const pg = finGeometry(0.7, 0.35, 2);
  for (const sd of [-1, 1]) {
    const pf = new THREE.Mesh(pg, finMaterial(ft, cB)); pf.position.set(sd * 0.25, -0.15, 0.25); pf.rotation.set(0.6, sd > 0 ? -2.2 : -0.9, -0.6); inner.add(pf);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), new THREE.MeshPhysicalMaterial({ color: 0x05030a, clearcoat: 1, roughness: 0.05 })); e.position.set(sd * 0.22, 0.1, 0.62); inner.add(e);
  }
  for (let i = 0; i < 4; i++) { const sp = glowSprite(new THREE.Color(cA).multiplyScalar(1.4), 0.18, 0.9); sp.position.set(0, 0.05, 0.5 - i * 0.3); inner.add(sp); }
  inner.add(glowSprite(new THREE.Color(cA), 2.4 * s, 0.18));
  g.userData = { tail, dorsal, inner };
  const n = 50, tp = new Float32Array(n * 3), ts = new Float32Array(n), tph = new Float32Array(n), tc = new Float32Array(n * 3);
  const cc = new THREE.Color(cA);
  for (let i = 0; i < n; i++) { ts[i] = 0.18 * s * (1 - i / n) + 0.02; tph[i] = i / n; tc.set([cc.r, cc.g, cc.b], i * 3); }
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
  f.userData.tail.rotation.y = Math.sin(t * 7) * 0.45; f.userData.dorsal.rotation.z = Math.sin(t * 5) * 0.1;
  const tr = f.userData.trail, a = tr.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) { const pp = pathFn(t - i * 0.02); a.setXYZ(i, pp.x, pp.y, pp.z); }
  a.needsUpdate = true; tr.material.uniforms.uTime.value = t; tr.visible = f.visible && scale > 0.05;
}
const fishA = makeFish(0x14e0ff, 0x6a4dff, 1, finTex); scene.add(fishA);
const fishB = makeFish(0xff2f9a, 0xffb040, 1, finTexGold); scene.add(fishB);

// ------------------------------------------------------------------ giant symbol (hook / final)
const bigSymbol = new THREE.Group(); scene.add(bigSymbol);
bigSymbol.add(makePisces(HDR(2.0, 1.5, 0.6), HDR(1.0, 0.6, 0.15), 0.09));
const symHalo = glowSprite(HDR(0.2, 0.5, 0.9), 13, 0.18); bigSymbol.add(symHalo);
const runeRing = new THREE.Group(); bigSymbol.add(runeRing);
const ZOD = '♈♉♊♋♌♍♎♏♐♑♒♓';
for (let i = 0; i < 12; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTex(ZOD[i], '#f8e6b8', '#c08020'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: HDR(1.1, 0.95, 0.7), fog: false }));
  const a = i / 12 * Math.PI * 2; sp.position.set(Math.cos(a) * 4.1, Math.sin(a) * 4.1, 0); sp.scale.setScalar(0.62); runeRing.add(sp);
}
const ring1 = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.018, 8, 160), new THREE.MeshBasicMaterial({ color: HDR(1.6, 1.15, 0.45), fog: false })); bigSymbol.add(ring1);
const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.75, 0.014, 8, 160), new THREE.MeshBasicMaterial({ color: HDR(0.4, 1.4, 1.7), fog: false })); bigSymbol.add(ring2);
const ring3 = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.01, 8, 160), new THREE.MeshBasicMaterial({ color: HDR(1.2, 0.5, 1.4), fog: false })); bigSymbol.add(ring3);
for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, l = i % 6 ? 0.12 : 0.3; const tk = new THREE.Mesh(new THREE.BoxGeometry(0.02, l, 0.02), ring1.material); tk.position.set(Math.cos(a) * (3.45 + l / 2 + 0.05), Math.sin(a) * (3.45 + l / 2 + 0.05), 0); tk.rotation.z = a - Math.PI / 2; ring1.add(tk); }

const swirlMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uA: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `uniform float uTime; uniform float uA; varying vec2 vUv;
  void main(){ vec2 p=vUv*2.0-1.0; float r=length(p); float a=atan(p.y,p.x);
   float sw=a+r*3.5-uTime*0.6; float side=sin(sw);
   float n=fbm(vec3(p*2.5,uTime*0.15));
   vec3 c1=vec3(0.0,0.7,0.9), c2=vec3(0.85,0.1,0.55);
   vec3 col=mix(c1,c2,smoothstep(-0.3,0.3,side+n*0.7));
   float ring=(1.0-smoothstep(0.5,1.0,r))*smoothstep(0.05,0.4,r);
   col*=(0.2+0.6*pow(abs(sin(sw*3.0+n*3.0)),8.0)+0.3*n)*ring;
   gl_FragColor=vec4(safe(col*0.9), clamp(ring*uA,0.0,1.0)); }`
});
const swirl = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), swirlMat); scene.add(swirl);

// ------------------------------------------------------------------ portal (myth)
const portal = new THREE.Group(); scene.add(portal);
portal.add(new THREE.Mesh(new THREE.TorusGeometry(4, 0.22, 24, 160), GOLD));
const portalRing2 = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.04, 8, 160), new THREE.MeshBasicMaterial({ color: HDR(1.8, 1.25, 0.45) })); portal.add(portalRing2);
const portalRunes = new THREE.Group(); portal.add(portalRunes);
for (let i = 0; i < 12; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTex(ZOD[i], '#ffe2a0', '#ff9a20'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: HDR(1.2, 1.0, 0.7) }));
  const a = i / 12 * Math.PI * 2; sp.position.set(Math.cos(a) * 4.9, Math.sin(a) * 4.9, 0.1); sp.scale.setScalar(0.5); portalRunes.add(sp);
}
const vortexMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uFlare: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `uniform float uTime; uniform float uFlare; varying vec2 vUv;
  void main(){ vec2 p=vUv*2.0-1.0; float r=length(p); float a=atan(p.y,p.x);
   float n=fbm(vec3(cos(a)*1.5+r*3.0-uTime*0.6, sin(a)*1.5, r*2.0+uTime*0.25));
   float sw=sin(a*4.0+r*12.0-uTime*3.0+n*5.0);
   vec3 col=mix(vec3(0.0,0.45,0.6),vec3(0.25,0.05,0.5),0.5+0.5*sw);
   col+=vec3(0.9,0.6,0.2)*pow(max(0.0,sw),8.0)*0.35;
   col*=0.55*(1.0-r*r)+0.12; col+=vec3(0.7,0.9,1.0)*pow(max(0.0,1.0-r),9.0)*(0.6+uFlare*4.0);
   gl_FragColor=vec4(safe(col*(1.0+uFlare)),1.0-smoothstep(0.9,1.0,r)); }`
});
portal.add(new THREE.Mesh(new THREE.CircleGeometry(3.85, 96), vortexMat));
const goldMotes = makeStars(300, 4.3, 7.5, 0.04, 0.1, [HDR(1.5, 1.1, 0.4), HDR(1.2, 0.9, 0.5)]); portal.add(goldMotes);
const columns = new THREE.Group(); scene.add(columns);
const stoneMat = new THREE.MeshPhysicalMaterial({ color: 0x2a3258, roughness: 0.85, emissive: 0x05040f, sheen: 1, sheenColor: new THREE.Color(0x30c0c0) });
for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
  const c = new THREE.Group();
  const h = R(8, 11), x = s * (6.0 + k * 3.2), z = -10 - k * 4;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, h, 20, 1), stoneMat); shaft.position.y = h / 2; c.add(shaft);
  for (let j = 0; j < 3; j++) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: HDR(0.2, 1.3, 1.5) })); band.rotation.x = Math.PI / 2; band.position.y = 1.5 + j * h / 3.5; c.add(band); }
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 1.7), stoneMat); cap.position.y = h; c.add(cap);
  c.position.set(x, -6, z); c.rotation.z = s * 0.04; columns.add(c);
}
const waves = [];
for (let i = 0; i < 3; i++) { const t = new Tube(70, 6, new THREE.MeshBasicMaterial({ color: i % 2 ? HDR(0.2, 1.1, 1.4) : HDR(1.4, 0.95, 0.35), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(t.mesh); waves.push({ t, ph: R(0, 6), y: R(-2, 6), z: R(-9, -4) }); }
function glowFigure(col) {
  const g = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 });
  g.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.3, 8, 16), m));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), m); head.position.y = 1.0; g.add(head);
  const veil = new THREE.Mesh(finGeometry(1.8, 0.3, 3), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); veil.rotation.z = -Math.PI * 0.85; veil.position.y = 0.8; g.add(veil);
  g.add(glowSprite(col, 2.6, 0.25)); return g;
}
const aphro = glowFigure(HDR(1.5, 0.45, 1.0)); scene.add(aphro);
const eros = glowFigure(HDR(1.5, 1.05, 0.35)); scene.add(eros);
const monster = new THREE.Group(); scene.add(monster);
const monsterBody = new Tube(70, 12, new THREE.MeshPhysicalMaterial({ color: 0x0a0414, roughness: 0.35, emissive: 0x0a0010, sheen: 1, sheenColor: new THREE.Color(0xff1050), clearcoat: 0.6 }));
monster.add(monsterBody.mesh);
const mEyes = [glowSprite(HDR(2.4, 0.15, 0.15), 0.9, 1), glowSprite(HDR(2.4, 0.15, 0.15), 0.9, 1)]; mEyes.forEach(e => monster.add(e));
const transformBurst = makeStars(200, 0.1, 2.5, 0.05, 0.14, [HDR(1.5, 1.1, 0.5), HDR(1.4, 0.5, 1.1), HDR(0.5, 1.3, 1.5)]); scene.add(transformBurst);

// ------------------------------------------------------------------ dream world
const dream = new THREE.Group(); scene.add(dream);
for (let i = 0; i < 10; i++) {
  const c = [HDR(0.5, 0.2, 0.9), HDR(0.1, 0.6, 0.8), HDR(0.8, 0.15, 0.55)][i % 3];
  const m = glowSprite(c, R(7, 14), 0.28, mistTex); m.position.set(R(-10, 10), R(-5, 7), R(-20, -8)); m.material.rotation = R(0, 6); dream.add(m);
}
const planetMat = (c1, c2) => new THREE.ShaderMaterial({
  uniforms: { c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } }, vertexShader: FRESNEL_VS,
  fragmentShader: NOISE + `uniform vec3 c1,c2; varying vec3 vN; varying vec3 vV; varying vec3 vP;
  void main(){ float b=sin(vP.y*9.0+fbm(vP*2.5)*5.0); vec3 col=mix(c1,c2,0.5+0.5*b);
   float l=0.12+0.9*max(dot(vN,normalize(vec3(0.6,0.5,0.6))),0.0); float f=pow(clamp(1.0-abs(dot(vN,vV)),0.0,1.0),3.0);
   gl_FragColor=vec4(safe(col*l+vec3(0.3,0.8,1.0)*f*0.9),1.0); }`
});
function makePlanet(r, c1, c2, ring) {
  const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), planetMat(c1, c2)));
  if (ring) { const rg = new THREE.Mesh(new THREE.RingGeometry(r * 1.4, r * 2.1, 96), new THREE.MeshBasicMaterial({ color: HDR(1.0, 0.85, 0.6), transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })); rg.rotation.x = Math.PI / 2.4; g.add(rg); }
  return g;
}
const bigPlanets = [makePlanet(2.4, 0x4a1a8a, 0xc03a90, true), makePlanet(1.3, 0x0a5a8a, 0x30d0e0, false), makePlanet(0.8, 0xb07a30, 0x5a2a18, true)];
bigPlanets[0].position.set(-6.5, 6, -18); bigPlanets[1].position.set(7, 3, -14); bigPlanets[2].position.set(4.5, -2.5, -10);
bigPlanets.forEach(p => dream.add(p));
const crystals = new THREE.Group(); scene.add(crystals);
const crysMats = [0x1fd8ff, 0x8a4dff, 0xff3fa8].map(c => new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.8, iridescence: 1 }));
for (let i = 0; i < 26; i++) {
  const g = new THREE.Group(); const r = R(0.25, 0.8), h = R(2, 9) * (i < 5 ? 1.6 : 1);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 6), crysMats[i % 3]); body.position.y = h / 2; g.add(body);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(r, r * 2.2, 6), crysMats[i % 3]); tip.position.y = h + r * 1.1; g.add(tip);
  const gl = glowSprite(crysMats[i % 3].color.clone().multiplyScalar(0.8), r * 6, 0.35); gl.position.y = h * 0.6; g.add(gl);
  g.position.set(R(-12, 12), 0, R(-6, 6)); g.rotation.set(R(-0.25, 0.25), R(0, 3), R(-0.25, 0.25)); crystals.add(g);
}
const waterSwirl = new Tube(110, 8, new THREE.MeshPhysicalMaterial({ color: 0x30e0ff, transparent: true, opacity: 0.35, roughness: 0.05, emissive: 0x0a5a8a, emissiveIntensity: 1.0, depthWrite: false, iridescence: 1 }));
scene.add(waterSwirl.mesh);
const swirlSparks = makeStars(160, 0.2, 0.4, 0.04, 0.08, [HDR(0.5, 1.4, 1.6)]); scene.add(swirlSparks);
const starShape4 = new THREE.Shape();
for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.22 : 1; i ? starShape4.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape4.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
const starGeo = new THREE.ExtrudeGeometry(starShape4, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }); starGeo.center();
const moonShape = new THREE.Shape(); moonShape.absarc(0, 0, 1, 0, Math.PI * 2, false);
const moonHole = new THREE.Path(); moonHole.absarc(0.45, 0.15, 0.85, 0, Math.PI * 2, true); moonShape.holes.push(moonHole);
const moonGeo = new THREE.ExtrudeGeometry(moonShape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }); moonGeo.center();
const starGold = new THREE.MeshBasicMaterial({ color: HDR(1.7, 1.25, 0.5) });
const moonSilver = new THREE.MeshPhysicalMaterial({ color: 0xdfe8ff, metalness: 0.9, roughness: 0.2, emissive: 0x405070, emissiveIntensity: 0.8 });
const popItems = [];
const popCols = [[0x4a1a8a, 0xff4fb0], [0x0a5a8a, 0x40e0f0], [0x6a3010, 0xffc060], [0x1a0a5a, 0x8a6aff]];
for (let i = 0; i < 18; i++) {
  let m; const kind = i % 3;
  if (kind === 0) m = makePlanet(0.3, ...popCols[i % 4], i % 2 === 0);
  else if (kind === 1) m = new THREE.Mesh(starGeo, starGold);
  else m = new THREE.Mesh(moonGeo, moonSilver);
  scene.add(m);
  popItems.push({ m, t0: 2.25 + i * 0.12 + R(0, 0.05), ang: R(-1.4, 1.4), sp: R(1.8, 3.2), spin: R(-2, 2), kind, base: kind === 0 ? 1 : 0.28 });
}
const jellyMat = (c) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(c) } },
  vertexShader: FRESNEL_VS,
  fragmentShader: `uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying vec3 vP;
  void main(){ float f=clamp(1.0-abs(dot(vN,vV)),0.0,1.0); float st=0.5+0.5*sin(atan(vP.z,vP.x)*10.0);
   vec3 col=uC*(0.12+1.2*pow(f,2.2))+uC*st*0.2*(1.0-vP.y)+vec3(0.8)*pow(f,7.0);
   gl_FragColor=vec4(col, clamp(0.3+0.6*f,0.0,1.0)); }`
});
class Jelly {
  constructor(c, s) {
    this.g = new THREE.Group(); this.ph = R(0, 6);
    this.bell = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.5), jellyMat(c)); this.g.add(this.bell);
    this.g.add(glowSprite(new THREE.Color(c), 2.6, 0.3));
    this.tent = [];
    for (let i = 0; i < 9; i++) { const t = new Tube(30, 5, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.2), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); this.g.add(t.mesh); this.tent.push({ t, a: i / 9 * Math.PI * 2, L: R(2.0, 3.6) }); }
    this.g.scale.setScalar(s);
  }
  update(t) {
    const p = 1 + 0.1 * Math.sin(t * 3 + this.ph);
    this.bell.scale.set(p, 0.9 / p, p);
    for (const tt of this.tent) {
      const pts = tt.t.pts, n = pts.length - 1;
      for (let i = 0; i <= n; i++) { const s = i / n; pts[i].set(Math.cos(tt.a) * 0.75 * p * (1 - s * 0.5) + 0.2 * Math.sin(t * 2.4 + s * 6 + tt.a) * s, -0.05 - tt.L * s, Math.sin(tt.a) * 0.75 * p * (1 - s * 0.5) + 0.2 * Math.cos(t * 2 + s * 5 + tt.a) * s); }
      tt.t.update(u => 0.03 * (1 - u) + 0.006);
    }
  }
}
const jellies = [new Jelly(0xc040ff, 1.0), new Jelly(0x20d8ff, 0.8), new Jelly(0xff3fa0, 1.2), new Jelly(0x40ffd0, 0.7)];
jellies.forEach(j => scene.add(j.g));
const tinyJelly = new Jelly(0x60f0ff, 0.38); scene.add(tinyJelly.g);

// ------------------------------------------------------------------ comedy: message notification + meteor
const MSG = { dotX: 0.6, dotY: 0.7 };
const msgTex = canvasTex(1024, 360, () => {});
function drawMessage() {
  const g = msgTex.image.getContext('2d'), w = 1024, h = 360;
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(16,18,34,0.88)'; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 64); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 3; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 64); g.stroke();
  const av = g.createLinearGradient(60, 60, 170, 170); av.addColorStop(0, '#2fd8ff'); av.addColorStop(1, '#8a4dff');
  g.fillStyle = av; g.beginPath(); g.arc(115, 115, 55, 0, 7); g.fill();
  g.fillStyle = '#ffffff'; g.font = '700 54px Manrope'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('M', 115, 117); g.textAlign = 'left';
  g.font = '700 46px Manrope'; g.fillText('Mert', 200, 92);
  g.font = '500 36px Manrope'; g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillText('şimdi', w - 160, 92);
  g.font = '600 96px Manrope'; g.fillStyle = '#ffffff'; g.fillText('Tamam', 200, 222);
  const tw = g.measureText('Tamam').width;
  MSG.dotX = (200 + tw + 20) / w; MSG.dotY = (222 + 30) / h;
  msgTex.needsUpdate = true;
}
const chat = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4 * 360 / 1024), new THREE.MeshBasicMaterial({ map: msgTex, transparent: true, depthWrite: false, fog: false }));
scene.add(chat);
const dot = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.2, clearcoat: 1, emissive: 0xffffff, emissiveIntensity: 0.9 }));
scene.add(dot);
const meteorMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } }, vertexShader: FRESNEL_VS,
  fragmentShader: NOISE + `uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
  void main(){ float n=fbm(vP*2.5+vec3(0.0,uTime*1.5,0.0)); float f=pow(clamp(1.0-abs(dot(vN,vV)),0.0,1.0),2.0);
   vec3 col=mix(vec3(0.15,0.02,0.05),vec3(2.4,0.7,0.2),smoothstep(-0.15,0.45,n)); col+=vec3(2.2,0.6,1.2)*f;
   gl_FragColor=vec4(safe(col),1.0); }`
});
const meteor = new THREE.Group(); scene.add(meteor);
const meteorCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), meteorMat); meteor.add(meteorCore);
meteor.add(glowSprite(HDR(1.8, 0.5, 0.35), 6, 0.6));
const trailMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: NOISE + `uniform float uTime; varying vec2 vUv; void main(){ float n=fbm(vec3(vUv.x*6.0,vUv.y*3.0-uTime*4.0,0.0));
   float a=clamp(pow(vUv.y,1.5)*(0.5+0.6*n),0.0,1.0); vec3 col=mix(vec3(0.9,0.1,0.5),vec3(2.2,1.1,0.3),vUv.y); gl_FragColor=vec4(safe(col*a*1.3),a); }`
});
const meteorTrail = new THREE.Mesh(new THREE.ConeGeometry(1.0, 10, 32, 1, true), trailMat); meteorTrail.position.y = 4.9; meteor.add(meteorTrail);
const shock = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 128), new THREE.MeshBasicMaterial({ color: HDR(1.8, 1.0, 1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
shock.rotation.x = Math.PI / 2; scene.add(shock);
const debris = makeStars(260, 0.2, 1.0, 0.06, 0.16, [HDR(1.6, 0.8, 0.3), HDR(1.4, 0.4, 0.8), HDR(0.5, 1.2, 1.4)]); scene.add(debris);

// ------------------------------------------------------------------ ending: ghost fish in a dream bubble + aurora burst
const odd = new THREE.Group(); scene.add(odd);
const oddBody = new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.42, roughness: 0.05, clearcoat: 1, iridescence: 1, emissive: 0x0a4a6a, emissiveIntensity: 0.6, depthWrite: false }));
oddBody.scale.set(0.9, 0.8, 1.15); odd.add(oddBody);
for (let i = 0; i < 9; i++) { const sp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: HDR(0.6, 1.6, 1.8) })); sp.position.set(0, 0.05 + 0.04 * Math.sin(i), lerp(0.5, -0.55, i / 8)); odd.add(sp); }
for (let i = 0; i < 6; i++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(0.28 - Math.abs(i - 2.5) * 0.03, 0.008, 6, 32, Math.PI), new THREE.MeshBasicMaterial({ color: HDR(0.5, 1.2, 1.4), transparent: true, opacity: 0.6 })); rib.position.set(0, 0.05, lerp(0.35, -0.4, i / 5)); rib.rotation.set(0, Math.PI / 2, Math.PI / 2); odd.add(rib); }
const oddEyes = [];
[[-0.24, 0.16, 0.085], [0.25, 0.2, 0.06]].forEach(([x, y, r]) => {
  const e = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0x05030a, clearcoat: 1, roughness: 0.05 })); e.position.set(x, y, 0.55); odd.add(e); oddEyes.push(e);
});
const oddTailG = finGeometry(0.9, 0.6, 3); oddTailG.rotateY(Math.PI / 2);
const oddTail = new THREE.Mesh(oddTailG, finMaterial()); oddTail.position.set(0, 0, -0.65); odd.add(oddTail);
odd.add(staticTube([V(0, 0.45, 0.25), V(0.05, 0.95, 0.4), V(0.2, 1.15, 0.7), V(0.3, 1.0, 0.95)], 0.012, new THREE.MeshStandardMaterial({ color: 0x9ad8ff, emissive: 0x1a4a6a }), 20));
const lure = glowSprite(HDR(1.2, 1.0, 0.4), 0.5, 0.6); lure.position.set(0.3, 0.98, 0.97); odd.add(lure);
const lureBall = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: HDR(2.2, 1.9, 0.7) })); lureBall.position.copy(lure.position); odd.add(lureBall);
const dreamBubbleMat = bubbleMat.clone(); dreamBubbleMat.uniforms.uGain.value = 0.6;
const dreamBubble = new THREE.Mesh(new THREE.SphereGeometry(1.45, 48, 32), dreamBubbleMat); odd.add(dreamBubble);
const rainbow = new THREE.Group(); scene.add(rainbow);
const RB = [[1.8, 0.3, 0.4], [1.8, 0.8, 0.25], [1.7, 1.5, 0.3], [0.35, 1.7, 0.5], [0.2, 1.1, 1.9], [0.45, 0.3, 1.9], [1.2, 0.3, 1.7]];
const rbRings = RB.map(c => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 160), new THREE.MeshBasicMaterial({ color: HDR(...c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); rainbow.add(m); return m; });
const rbArcs = RB.map((c, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(7.6 - i * 0.3, 0.12, 10, 160, Math.PI), new THREE.MeshBasicMaterial({ color: HDR(c[0] * 0.55, c[1] * 0.55, c[2] * 0.55), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); rainbow.add(m); return m; });
const confetti = makeStars(450, 0.1, 1.0, 0.05, 0.14); scene.add(confetti);
const confettiDirs = []; { const a = confetti.geometry.attributes.position; for (let i = 0; i < a.count; i++) confettiDirs.push(V(a.getX(i), a.getY(i), a.getZ(i)).normalize().multiplyScalar(R(4, 13))); }
const debrisDirs = []; { const a = debris.geometry.attributes.position; for (let i = 0; i < a.count; i++) debrisDirs.push(V(a.getX(i), Math.abs(a.getY(i)) + 0.3, a.getZ(i)).normalize().multiplyScalar(R(3, 11))); }
const burstDirs = []; { const a = transformBurst.geometry.attributes.position; for (let i = 0; i < a.count; i++) burstDirs.push(V(a.getX(i), a.getY(i), a.getZ(i)).normalize().multiplyScalar(R(1.5, 5))); }
function explode(points, dirs, center, t, grav = 0) {
  const a = points.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) { const d = dirs[i]; const k = easeOut(t / 1.4) * 1.4; a.setXYZ(i, center.x + d.x * k, center.y + d.y * k - grav * t * t, center.z + d.z * k); }
  a.needsUpdate = true;
}

// ------------------------------------------------------------------ data
let LIP = null;
const blinkTimes = [1.9, 3.9, 6.2, 8.6, 10.4, 12.3, 14.2, 17.1, 20.9, 24.0, 26.5];
function blinkAt(t) { let b = 0; for (const bt of blinkTimes) b = Math.max(b, pulse(t, bt, 0.09)); return b; }
function lip(t) { const f = clamp(Math.round(t * FPS), 0, LIP.open.length - 1); return { open: LIP.open[f], round: LIP.round[f] }; }
function speaking(t) { let s = 0; for (const l of LIP.lines) s = Math.max(s, clamp((t - l.start + 0.1) / 0.2) * clamp((l.end + 0.15 - t) / 0.2)); return s; }

const ALL = [bigSymbol, swirl, portal, columns, aphro, eros, monster, transformBurst, dream, crystals, waterSwirl.mesh, swirlSparks, chat, dot, meteor, shock, debris, odd, rainbow, confetti, tinyJelly.g, ...jellies.map(j => j.g), ...popItems.map(p => p.m), ...waves.map(w => w.t.mesh), fishA, fishB, seabed, spirit.root];
function show(list) { for (const o of ALL) o.visible = list.includes(o); }

const camPos = V(), camTgt = V();
function defaultExpr(t) {
  const L = lip(t), sp = speaking(t);
  return { open: L.open, round: L.round, smile: 0.2, blink: blinkAt(t), lid: 0, eyeOpen: 0, pupil: 0.33, lookX: 0, lookY: 0, browY: 0, browTilt: 0, browAsym: 0, yaw: 0, pitch: 0, roll: 0, lean: 0, wind: 0, sp, irisGlow: 1, tiara: 0.5 };
}
function idleArms(t, sp) {
  const HT = spirit.handTargets, g = sp * 0.5;
  HT.l.set(-1.05 + 0.04 * Math.sin(t * 1.1), -4.55 + 0.06 * Math.sin(t * 1.4), 0.45);
  HT.le.set(-1.35, -3.2, -0.15);
  HT.r.set(1.05 + 0.1 * g * Math.sin(t * 2.2), -4.55 + g * (1.4 + 0.18 * Math.sin(t * 2.9)), 0.45 + g * 0.9);
  HT.re.set(1.4, -3.2 + g * 0.2, -0.1 + g * 0.3);
  spirit.handTwist.l = 0; spirit.handTwist.r = g * 0.8;
}

// ------------------------------------------------------------------ SCENES
function scene1(u, t) {   // HOOK 0–4.6
  setSky(PAL.hook);
  show([bigSymbol, fishA, fishB, spirit.root, ...jellies.slice(0, 2).map(j => j.g)]);
  const k = back(u / 0.5);
  bigSymbol.position.set(0, 2.4, -16); bigSymbol.scale.setScalar(Math.max(0.001, k * 1.4));
  bigSymbol.rotation.set(0.08 * Math.sin(u * 0.8), 0.2 * Math.sin(u * 0.6), 0);
  runeRing.rotation.z = u * 0.25; ring1.rotation.z = -u * 0.15; ring3.rotation.z = u * 0.1; symHalo.material.opacity = 0.16 + 0.06 * Math.sin(u * 3);
  const push = easeOut(u / 1.6);
  camPos.set(0.5 * Math.sin(u * 0.45), lerp(0.4, -0.5, push), lerp(16, 8.4, push));
  camTgt.set(0, lerp(1.0, -1.15, push), 0);
  const fpath = (ph) => (tt) => {
    const s = clamp(tt / 2.6);
    const a = tt * 2.6 + ph, R1 = lerp(1.6, 6.2, ease(s));
    return V(Math.cos(a) * R1, 1.0 + Math.sin(a) * R1 * 0.7 + lerp(-1, 1.6, s), lerp(10, -14, ease(s)));
  };
  placeFish(fishA, fpath(0), u, 1.0); placeFish(fishB, fpath(Math.PI), u, 1.0);
  const e = easeOut((u - 0.1) / 1.0);
  spirit.root.position.set(lerp(2.0, 0, e) + 0.06 * Math.sin(u * 1.1), lerp(-11, -0.2, e) + 0.08 * Math.sin(u * 1.7), lerp(-1, 0, e));
  spirit.root.rotation.set(0, lerp(-0.6, 0, e) + 0.05 * Math.sin(u * 0.8), lerp(-0.15, 0, e));
  const P = defaultExpr(t);
  P.lid = 0.15; P.smile = 0.25; P.roll = 0.06 * Math.sin(u * 0.9) + (u > 3.3 ? 0.1 : 0); P.yaw = 0.06 * Math.sin(u * 0.7);
  P.browAsym = u > 3.3 ? 0.03 : 0; P.browY = u > 3.3 ? 0.02 : 0; P.wind = (1 - e) * 1.5;
  P.pitch = lerp(0.3, 0, e) - 0.04;
  spirit.update(t, P);
  idleArms(t, P.sp);
  const HT = spirit.handTargets;
  if (u < 1.2) { HT.l.set(-1.5, -3.6, -1.0); HT.r.set(1.5, -3.6, -1.0); }
  jellies[0].g.position.set(-4.2, 2.6 + 0.3 * Math.sin(u), -6); jellies[1].g.position.set(4.4, -2.2 + 0.3 * Math.sin(u + 1), -5);
  jellies[0].update(t); jellies[1].update(t);
}

function scene2(u, t) {   // MYTH 4.6–11.0
  setSky(PAL.myth);
  show([portal, columns, spirit.root, aphro, eros, monster, transformBurst, fishA, fishB, seabed, ...waves.map(w => w.t.mesh)]);
  seabed.position.y = -6;
  portal.position.set(0, 3.6, -12); portal.rotation.set(0, 0, u * 0.04);
  vortexMat.uniforms.uTime.value = t; vortexMat.uniforms.uFlare.value = pulse(u, 6.1, 0.4) * 1.2 + 0.25 * pulse(u, 5.1, 0.3);
  portalRunes.rotation.z = -u * 0.15; portalRing2.rotation.z = -u * 0.5; goldMotes.rotation.z = u * 0.2; goldMotes.material.uniforms.uTime.value = t;
  waves.forEach((w) => { const pts = w.t.pts; for (let j = 0; j < pts.length; j++) { const s = j / (pts.length - 1); pts[j].set(lerp(-14, 14, s), w.y + 0.7 * Math.sin(s * 9 + u * 2.0 + w.ph), w.z + 0.6 * Math.cos(s * 6 + u * 1.5)); } w.t.update(uu => 0.035 * Math.sin(uu * Math.PI) + 0.005); });
  const d = ease(u / 6.4);
  camPos.set(lerp(1.4, 0.6, d) + 0.15 * Math.sin(u * 0.7), lerp(-0.7, 0.4, d), lerp(10.5, 8.8, d) - easeIn((u - 5.6) / 0.8) * 7);
  camTgt.set(lerp(-0.2, 0.1, d), lerp(-0.9, 0.9, d), -4);
  spirit.root.position.set(-1.35 + 0.08 * Math.sin(u * 1.2), -0.35 + 0.1 * Math.sin(u * 1.6), 1.2);
  spirit.root.rotation.set(0, 0.35 + 0.04 * Math.sin(u), 0);
  const P = defaultExpr(t);
  const lookBack = ease((u - 1.6) / 0.45) * (1 - ease((u - 3.1) / 0.4)) + ease((u - 4.9) / 0.3) * (1 - ease((u - 5.9) / 0.3));
  P.lookX = 0.55 * lookBack; P.lookY = 0.45 * lookBack; P.pitch = -0.12 * lookBack;
  P.yaw = lerp(-0.28, 0.25, lookBack); P.roll = 0.04 * Math.sin(u * 1.3);
  P.browAsym = u > 3.6 && u < 5 ? 0.03 : 0; P.lid = 0.1; P.smile = 0.15;
  spirit.update(t, P);
  idleArms(t, P.sp);
  const HT = spirit.handTargets;
  if (u < 1.7) { const g = ease(u / 0.4) * (1 - ease((u - 1.4) / 0.3)); HT.r.lerp(V(0.2, -2.5, 0.9), g); HT.re.lerp(V(1.2, -3.3, 0.5), g); spirit.handTwist.r = 0.4 * g; }
  if (u > 1.7 && u < 5) { const g = ease((u - 1.7) / 0.4) * (1 - ease((u - 4.6) / 0.4)); HT.r.lerp(V(2.0, -2.1, 0.4), g); HT.re.lerp(V(1.7, -2.9, -0.2), g); }
  const vis = clamp((u - 1.7) / 0.3);
  const fx = lerp(3.4, -2.4, ease((u - 1.7) / 3.4));
  const fig = (o, dy, ph) => { o.position.set(fx + dy * 0.3, 3.8 + dy + 0.25 * Math.sin(u * 3 + ph), -7.5); o.rotation.z = 0.7 + 0.1 * Math.sin(u * 4 + ph); o.scale.setScalar(Math.max(0.001, 1.2 * vis * (1 - ease((u - 5.0) / 0.2)))); };
  fig(aphro, 0.6, 0); fig(eros, -0.6, 1.5);
  aphro.visible = eros.visible = u > 1.6 && u < 5.25;
  monster.visible = u > 3.2 && u < 6.2;
  const mx = lerp(9, fx + 2.2, ease((u - 3.2) / 1.8)) + 8 * easeIn((u - 5.1) / 1.0);
  const mpts = monsterBody.pts;
  for (let i = 0; i < mpts.length; i++) { const s = i / (mpts.length - 1); mpts[i].set(mx + s * 10, 3.6 + 1.3 * Math.sin(s * 7 - u * 4) * (0.3 + s), -9.5 + 1.5 * Math.cos(s * 4 - u * 3)); }
  monsterBody.update(s => 0.8 * Math.pow(1 - s, 0.5) * (0.35 + 0.65 * Math.sin(Math.min(1, s * 6) * Math.PI / 2)) + 0.04);
  mEyes[0].position.set(mpts[1].x - 0.3, mpts[1].y + 0.3, mpts[1].z + 0.5); mEyes[1].position.set(mpts[1].x - 0.3, mpts[1].y + 0.3, mpts[1].z - 0.5);
  const tb = u - 5.05;
  transformBurst.visible = tb > 0 && tb < 1.2;
  if (transformBurst.visible) explode(transformBurst, burstDirs, V(fx, 3.8, -7.5), tb);
  transformBurst.material.uniforms.uTime.value = t;
  const fv = u > 5.05;
  fishA.visible = fishB.visible = fv;
  const fp = (ph) => (tt) => { const s = clamp((tt - 5.05) / 1.35); const a = tt * 5 + ph; const r = lerp(1.0, 0.3, s); return V(lerp(fx, 0, ease(s)) + Math.cos(a) * r, lerp(3.8, 3.6, s) + Math.sin(a) * r, lerp(-7.5, -13, easeIn(s))); };
  if (fv) { const sc = back((u - 5.05) / 0.35) * 0.75; placeFish(fishA, fp(0), u, sc); placeFish(fishB, fp(Math.PI), u, sc); }
  else { fishA.userData.trail.visible = fishB.userData.trail.visible = false; }
}

function scene3(u, t) {   // PERSONALITY 11.0–15.6
  setSky(PAL.dream);
  show([dream, crystals, spirit.root, waterSwirl.mesh, swirlSparks, seabed, ...jellies.map(j => j.g), ...popItems.map(p => p.m)]);
  seabed.position.y = -10; crystals.position.set(0, -10, -14);
  dream.rotation.y = u * 0.02;
  bigPlanets.forEach((p, i) => p.rotation.y = u * (0.2 + i * 0.1));
  const a = lerp(0.5, -0.4, ease(u / 4.6));
  const dist = 8.6;
  camPos.set(Math.sin(a) * dist, -0.6 + 0.25 * Math.sin(u * 0.8), Math.cos(a) * dist);
  camTgt.set(0, -1.35, 0);
  spirit.root.position.set(0, -0.2 + 0.25 * Math.sin(u * 1.2), 0);
  spirit.root.rotation.set(0.05 * Math.sin(u), a * 0.75 + 0.08 * Math.sin(u * 0.7), 0.1 * Math.sin(u * 0.9));
  const P = defaultExpr(t);
  P.smile = 0.35; P.lid = u < 1.2 ? 0.35 : 0.1; P.roll = 0.08 * Math.sin(u * 1.2);
  P.irisGlow = 1 + 0.8 * pulse(u, 1.9, 0.7); P.tiara = 0.5 + 1.2 * pulse(u, 1.9, 0.7); P.glowFreckles = 1 + 1.5 * pulse(u, 1.9, 0.7);
  if (u > 3.1) { P.eyeOpen = 0.5 * ease((u - 3.1) / 0.3); P.browY = 0.04 * ease((u - 3.1) / 0.3); P.browAsym = 0.025; P.lookY = 0.4; P.lookX = -0.3; }
  P.wind = 0.3;
  spirit.update(t, P);
  idleArms(t, P.sp);
  const HT = spirit.handTargets;
  if (u < 1.3) { const g = ease(u / 0.3) * (1 - ease((u - 1.1) / 0.3)); HT.l.lerp(V(-2.0, -3.2, 0.6), g); HT.r.lerp(V(2.0, -3.2, 0.6), g); }
  if (u > 1.3 && u < 2.6) { const g = ease((u - 1.3) / 0.3) * (1 - ease((u - 2.3) / 0.3)); HT.r.lerp(V(0.45, -0.6, 1.0), g); HT.re.lerp(V(1.5, -2.2, 0.8), g); }
  const ws = ease(u / 0.6) * (1 - ease((u - 2.6) / 0.6) * 0.6);
  const wp = waterSwirl.pts;
  for (let i = 0; i < wp.length; i++) { const s = i / (wp.length - 1); const ang = s * Math.PI * 7 + u * 2.4; const r = 2.0 + 0.25 * Math.sin(s * 9 + u * 3); wp[i].set(Math.cos(ang) * r, -6 + s * 7.5 + 0.2 * Math.sin(u * 2), Math.sin(ang) * r * 0.8); }
  waterSwirl.update(s => 0.07 * Math.sin(s * Math.PI) * ws + 0.002);
  waterSwirl.mesh.position.copy(spirit.root.position);
  { const a2 = swirlSparks.geometry.attributes.position; for (let i = 0; i < a2.count; i++) { const s = (i / a2.count + u * 0.12) % 1; const ang = s * Math.PI * 7 + u * 2.4; a2.setXYZ(i, Math.cos(ang) * 2.0 + spirit.root.position.x, -6 + s * 7.5 + spirit.root.position.y, Math.sin(ang) * 1.6); } a2.needsUpdate = true; swirlSparks.material.uniforms.uTime.value = t; swirlSparks.visible = ws > 0.05; }
  jellies.forEach((j, i) => { j.g.position.set([-5, 5.2, -7, 6][i], [2.5, -0.5, -2, 4.5][i] + 0.35 * Math.sin(u + i), [-4, -5, -11, -12][i]); j.update(t); });
  const head = V(0, 1.0, 0).applyMatrix4(spirit.root.matrixWorld);
  for (const p of popItems) {
    const a2 = u - p.t0;
    p.m.visible = a2 > 0;
    if (a2 <= 0) continue;
    const dir = V(Math.sin(p.ang), Math.cos(p.ang), 0.25 * Math.sin(p.ang * 3));
    p.m.position.copy(head).addScaledVector(dir, p.sp * a2).add(V(0, 0.4 * a2, 0));
    const sc = back(a2 / 0.45) * p.base * (1 + a2 * 0.3);
    p.m.scale.setScalar(Math.max(0.001, sc)); p.m.rotation.set(a2 * p.spin * 0.3, a2 * p.spin, a2 * p.spin * 0.4);
  }
}

function scene4(u, t) {   // COMEDY 15.6–21.6
  setSky(PAL.comedy);
  show([spirit.root, seabed, crystals, chat, dot, meteor, shock, debris, tinyJelly.g, ...jellies.slice(2, 4).map(j => j.g)]);
  seabed.position.y = -8.5; crystals.position.set(-2, -8.5, -20);
  const impact = 3.75;
  const read = ease((u - 0.9) / 0.5) * (1 - ease((u - 1.7) / 0.35));
  const up = ease((u - 1.75) / 0.4) * (1 - ease((u - 2.35) / 0.4));
  const cp = V(0.6, -0.5, 8.6), ct = V(0.4, -1.2, 0);
  cp.lerp(V(1.6, 0.6, 5.0), read); ct.lerp(V(1.8, 0.95, 0.9), read);
  cp.lerp(V(0.8, 0.0, 8.6), up); ct.lerp(V(1.6, 5.5, -2), up);
  const wide = ease((u - 2.3) / 0.5);
  cp.lerp(V(0.3, -0.6, 10.5), wide); ct.lerp(V(0.6, -0.8, -2), wide);
  const sh = Math.exp(-Math.max(0, u - impact) * 3) * (u > impact ? 0.35 : 0);
  cp.x += sh * Math.sin(u * 63); cp.y += sh * Math.cos(u * 51);
  camPos.copy(cp); camTgt.copy(ct);
  const cs = Math.max(0.001, easeOut(u / 0.35) * (1 - ease((u - 2.6) / 0.3)));
  chat.position.set(1.55 + (1 - easeOut(u / 0.35)) * 1.2, 1.15, 0.9); chat.scale.setScalar(cs);
  chat.visible = u < 2.95; chat.lookAt(camPos.x, chat.position.y, camPos.z);
  const W = 3.4, Hh = 3.4 * 360 / 1024;
  const dotHome = V((MSG.dotX - 0.5) * W * cs, (0.5 - MSG.dotY) * Hh * cs, 0.03).applyQuaternion(chat.quaternion).add(chat.position);
  const dpos = dotHome.clone(); let dsc = 0.045 * (1 + 0.35 * pulse(u, 1.3, 0.2) + 0.35 * pulse(u, 1.55, 0.15));
  const red = clamp((u - 1.1) / 0.3);
  dot.material.emissive.setRGB(1, lerp(1, 0.25, red), lerp(1, 0.3, red));
  dot.material.emissiveIntensity = 0.9 + 1.5 * (pulse(u, 1.3, 0.2) + pulse(u, 1.55, 0.15));
  if (u > 1.75) { const k = easeIn((u - 1.75) / 0.5); dpos.add(V(0.4 * k, 9 * k, -2 * k)); dsc *= 1 + k * 3; }
  dot.position.copy(dpos); dot.scale.setScalar(dsc); dot.visible = u < 2.3 && u > 0.2;
  meteor.visible = u > 2.15 && u < impact;
  const mk = clamp((u - 2.15) / (impact - 2.15));
  const mStart = V(-3.5, 11, -13), mEnd = V(2.2, -8.5, -11);
  meteor.position.lerpVectors(mStart, mEnd, easeIn(mk) * 0.85 + mk * 0.15);
  meteor.scale.setScalar(lerp(0.5, 2.4, mk));
  meteor.quaternion.setFromUnitVectors(V(0, -1, 0), V().subVectors(mEnd, mStart).normalize());
  meteorCore.rotation.set(u * 2, u * 3, 0); meteorMat.uniforms.uTime.value = t; trailMat.uniforms.uTime.value = t;
  const ia = u - impact;
  shock.visible = ia > 0 && ia < 1.5; debris.visible = ia > 0 && ia < 1.8;
  if (ia > 0) {
    shock.position.set(mEnd.x, mEnd.y + 0.2, mEnd.z); shock.scale.setScalar(1 + easeOut(ia / 1.3) * 18); shock.material.opacity = 1 - ia / 1.5;
    explode(debris, debrisDirs, mEnd, ia, 4); debris.material.uniforms.uTime.value = t;
  }
  const P = defaultExpr(t);
  const alarm = ease((u - 2.2) / 0.3);
  const hide = ease((u - 2.85) / 0.4);
  const tremble = (ia > 0 ? 0.05 * Math.exp(-ia * 2.5) : 0);
  spirit.root.position.set(lerp(-0.2, 0.35, hide) + tremble * Math.sin(u * 70), lerp(-0.2, -0.75, hide) + 0.06 * Math.sin(u * 1.4) + (ia > 0 ? 0.2 * Math.exp(-ia * 5) * Math.abs(Math.sin(ia * 18)) : 0), lerp(0, -0.6, hide));
  spirit.root.rotation.set(0, lerp(0.15, -0.1, hide), tremble * 0.4 * Math.sin(u * 53));
  P.lookX = lerp(u > 0.3 ? 0.65 : 0, 0, alarm); P.lookY = lerp(u > 0.3 ? 0.4 : 0, 0.9, up) * (1 - alarm) + alarm * 0.5 * (1 - hide);
  P.eyeOpen = 0.7 * alarm; P.pupil = lerp(0.33, 0.22, alarm); P.browY = 0.06 * alarm; P.browTilt = 0.12 * alarm;
  P.browAsym = (u > 0.9 && u < 2.0 ? 0.04 : 0);
  P.smile = lerp(0.1, -0.3, alarm); P.pitch = -0.1 * up; P.roll = 0.05 * Math.sin(u * 1.4) * (1 - alarm);
  if (u > 4.4) { P.lookX = 0.6; P.lookY = 0.05; P.eyeOpen = 0.2; P.lid = 0.15; P.browAsym = 0.04; P.smile = -0.1; }
  P.wind = alarm * 0.4;
  spirit.update(t, P);
  idleArms(t, P.sp);
  const HT = spirit.handTargets;
  if (alarm > 0) {
    HT.r.lerp(V(0.3, -2.45, 0.9), alarm * (1 - hide)); HT.re.lerp(V(1.3, -3.1, 0.6), alarm * (1 - hide));
    HT.l.lerp(V(-0.35, -3.05, 1.5), hide); HT.r.lerp(V(0.45, -3.05, 1.5), hide);
    HT.le.lerp(V(-1.3, -3.4, 0.6), hide); HT.re.lerp(V(1.3, -3.4, 0.6), hide);
  }
  tinyJelly.g.position.set(0.4 + 0.04 * Math.sin(u * 2), -2.75 + 0.08 * Math.sin(u * 3), 1.9);
  tinyJelly.g.scale.setScalar(0.38 * easeOut((u - 2.55) / 0.35) + 0.001);
  tinyJelly.g.visible = u > 2.5;
  tinyJelly.update(t);
  jellies[2].g.position.set(-5, 1.5 + 0.3 * Math.sin(u), -7); jellies[3].g.position.set(5, 3, -9); jellies[2].update(t); jellies[3].update(t);
  bloom.strength = 0.42 + 0.5 * pulse(u, impact + 0.05, 0.3);
}

function scene5(u, t) {   // ENDING 21.6–27.0
  setSky(PAL.ending);
  show([spirit.root, odd, rainbow, confetti, dream, ...jellies.slice(0, 2).map(j => j.g)]);
  dream.rotation.y = 1.2 + u * 0.03;
  const P = defaultExpr(t);
  const push = ease((u - 2.5) / 2.2);
  camPos.set(lerp(0.4, 0.05, push), lerp(-0.8, -0.05, push), lerp(9.2, 4.3, push));
  camTgt.set(lerp(0.3, 0, push), lerp(-1.4, -0.2, push), 0);
  spirit.root.position.set(0, -0.15 + 0.1 * Math.sin(u * 1.3), 0);
  spirit.root.rotation.set(0, 0.04 * Math.sin(u), 0);
  const inK = easeOut(u / 1.0);
  const hug = ease((u - 0.8) / 0.45);
  odd.position.set(lerp(-6, 0.95, inK) + 0.04 * Math.sin(u * 2), lerp(1.5, -2.85, inK) + 0.06 * Math.sin(u * 2.5), lerp(0, 1.5, inK));
  odd.rotation.set(0.08 * Math.sin(u * 1.7), lerp(0.8, -0.5, inK), 0.08 * Math.sin(u * 2.3));
  const squish = hug * (0.08 * Math.exp(-Math.max(0, u - 0.95) * 3) * Math.sin((u - 0.8) * 18) + 0.04);
  dreamBubble.scale.set(1 + squish, 1 - squish, 1 + squish * 0.5);
  dreamBubbleMat.uniforms.uTime.value = t;
  oddEyes[0].scale.y = 1 - pulse(u, 3.3, 0.08); oddEyes[1].scale.y = 1 - pulse(u, 4.6, 0.08);
  oddTail.rotation.y = 0.35 * Math.sin(u * 6);
  const serious = ease((u - 2.45) / 0.35);
  P.smile = lerp(0.6, 0.0, serious);
  P.blink = Math.max(P.blink, hug * (1 - serious) * (u > 1.0 ? 0.95 : 0));
  P.lid = 0.3 * serious; P.browY = -0.02 * serious; P.browTilt = -0.06 * serious;
  P.roll = lerp(0.2 * hug, 0, serious) + 0.02 * Math.sin(u); P.yaw = lerp(0.25 * hug, 0, serious); P.pitch = lerp(0.12 * hug, 0, serious);
  spirit.update(t, P);
  idleArms(t, P.sp * (1 - hug * 0.8));
  const HT = spirit.handTargets;
  HT.l.lerp(V(-0.25, -3.0, 2.0), hug); HT.r.lerp(V(1.95, -2.7, 1.7), hug);
  HT.le.lerp(V(-1.2, -3.3, 1.2), hug); HT.re.lerp(V(1.8, -3.4, 0.6), hug);
  const ra = u - 1.2;
  rainbow.position.set(0, 0.0, -7);
  rbRings.forEach((r, i) => { const k = clamp((ra - i * 0.05) / 1.8); r.visible = ra > 0 && k < 1; r.scale.setScalar(Math.max(0.001, easeOut(k) * 17)); r.material.opacity = 1 - k; });
  rbArcs.forEach((r, i) => { const k = ease((ra - 0.15 - i * 0.04) / 0.7); r.scale.setScalar(Math.max(0.001, easeOut(k))); r.visible = ra > 0; r.position.y = -3.5; r.material.opacity = 0.65; });
  confetti.visible = ra > 0 && ra < 3.5;
  if (confetti.visible) explode(confetti, confettiDirs, V(0, 0, -7), ra, 1.2);
  confetti.material.uniforms.uTime.value = t;
  bloom.strength = 0.42 + 0.35 * pulse(ra, 0.1, 0.4);
  jellies[0].g.position.set(-4.5, 3.0 + 0.3 * Math.sin(u), -6); jellies[1].g.position.set(4.8, -0.8, -7); jellies[0].update(t); jellies[1].update(t);
}

function scene6(u, t) {   // FINAL 27–30
  setSky(PAL.final);
  show([bigSymbol, swirl, fishA, fishB]);
  camPos.set(0, 0, lerp(13.5, 12.2, ease(u / 3))); camTgt.set(0, 0, 0);
  bigSymbol.position.set(0, 2.2, 0); bigSymbol.scale.setScalar(Math.max(0.001, easeOut(u / 0.7)) * 0.8); bigSymbol.rotation.set(0, 0.2 * Math.sin(u * 1.1), 0);
  runeRing.rotation.z = u * 0.2; ring1.rotation.z = -u * 0.3; ring3.rotation.z = u * 0.15;
  swirl.position.set(0, 2.2, -1.5); swirl.scale.setScalar(Math.max(0.001, easeOut(u / 1.0)) * 0.95); swirlMat.uniforms.uTime.value = t;
  const fp = (ph) => (tt) => { const a = tt * 1.9 + ph; return V(Math.cos(a) * 4.5, 2.2 + Math.sin(a) * 4.5, 0.6 * Math.sin(a * 2)); };
  placeFish(fishA, fp(0), u, 0.65); placeFish(fishB, fp(Math.PI), u, 0.65);
}

// ------------------------------------------------------------------ overlay (grade, grain, captions, transitions, title)
const out = document.createElement('canvas'); out.width = OW; out.height = OH;
const ctx = out.getContext('2d');
const grains = [];
for (let k = 0; k < 6; k++) {
  const c = document.createElement('canvas'); c.width = 540; c.height = 960; const g = c.getContext('2d'); const img = g.createImageData(540, 960); const r = mulberry32(100 + k);
  for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (r() - 0.5) * 90; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); grains.push(c);
}
function wrap(text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const test = cur ? cur + ' ' + w : w; if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test; }
  if (cur) lines.push(cur); return lines;
}
function drawCaption(t) {
  for (const l of LIP.lines) {
    if (t < l.start - 0.05 || t > l.end + 0.3) continue;
    const a = clamp((t - l.start + 0.05) / 0.2) * clamp((l.end + 0.3 - t) / 0.2);
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '600 46px Manrope'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lines = wrap(l.text, 860), lh = 60;
    const y0 = 1590 - (lines.length - 1) * lh / 2;
    lines.forEach((s, i) => {
      ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 2;
      ctx.fillStyle = '#ffffff'; ctx.fillText(s, 540, y0 + i * lh);
    });
    ctx.restore();
  }
}
function drawTitle(u) {
  const k = easeOut((u - 0.35) / 0.7), k2 = ease((u - 0.95) / 0.6);
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = k;
  ctx.font = '500 120px Cinzel'; ctx.letterSpacing = `${lerp(60, 26, k)}px`;
  const gr = ctx.createLinearGradient(200, 0, 880, 0); gr.addColorStop(0, '#c9973f'); gr.addColorStop(0.5, '#fff1c8'); gr.addColorStop(1, '#c9973f');
  ctx.shadowColor = 'rgba(255,190,90,0.55)'; ctx.shadowBlur = 40; ctx.fillStyle = gr;
  ctx.fillText('PISCES', 540 + 13, 1330);
  ctx.letterSpacing = '0px'; ctx.font = '80px "DejaVu Sans"'; ctx.shadowBlur = 25; ctx.fillText('♓', 540, 1450);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = k2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'italic 500 70px "Cormorant Garamond"'; ctx.shadowColor = 'rgba(0,200,255,0.5)'; ctx.shadowBlur = 24; ctx.fillStyle = '#f4ecff';
  ctx.fillText('“Bir bedende iki okyanus.”', 540, 1570 + (1 - k2) * 20);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = k * 0.7; ctx.strokeStyle = '#d9b06a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(540 - 200 * k, 1395); ctx.lineTo(540 - 70, 1395); ctx.moveTo(540 + 70, 1395); ctx.lineTo(540 + 200 * k, 1395); ctx.stroke(); ctx.restore();
}
function drawTransitions(t) {
  for (const b of [B[1], B[2], B[3], B[4], B[5]]) {
    const d = t - b;
    if (Math.abs(d) > 0.2) continue;
    const a = Math.pow(1 - Math.abs(d) / 0.2, 2.0);
    const g = ctx.createRadialGradient(540, 960, 0, 540, 960, 1200);
    g.addColorStop(0, `rgba(210,250,255,${a * 0.85})`); g.addColorStop(0.6, `rgba(60,180,220,${a * 0.6})`); g.addColorStop(1, `rgba(30,10,60,${a * 0.8})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, OW, OH);
  }
}
function drawVignette() {
  const g = ctx.createRadialGradient(540, 900, 420, 540, 960, 1250);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,8,0.62)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, OW, OH);
  const b = ctx.createLinearGradient(0, 1380, 0, 1920); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,10,0.55)');
  ctx.fillStyle = b; ctx.fillRect(0, 1380, OW, 540);
}

// ------------------------------------------------------------------ frame
function renderAt(t) {
  bloom.strength = 0.42;
  for (const u of [skyU.uTime, farStars.material.uniforms.uTime, plankton.material.uniforms.uTime, bubbleMat.uniforms.uTime]) u.value = t;
  seabedU.uTime.value = t;
  let si = 0; for (let i = 0; i < 6; i++) if (t >= B[i]) si = i;
  const u = t - B[si];
  [scene1, scene2, scene3, scene4, scene5, scene6][si](u, t);
  camera.position.copy(camPos); camera.lookAt(camTgt); camera.updateMatrixWorld();
  fill.position.copy(camPos).sub(camTgt).normalize().add(V(0.3, 0.5, 0));
  spirit.root.updateMatrixWorld(true);
  sky.position.copy(camera.position); farStars.position.copy(camera.position);
  plankton.position.copy(camTgt); updateBubbles(t, camTgt);
  rays.position.copy(camTgt); rays.children.forEach((r) => { r.rotation.z = 0.25 + 0.15 * Math.sin(t * 0.3 + r.userData.ph); });
  rays.visible = si < 5;
  seabedU.uFog.value.copy(scene.fog.color); seabedU.uCam.value.copy(camera.position);
  composer.render();
  ctx.filter = 'contrast(1.08) saturate(1.12)';
  ctx.drawImage(renderer.domElement, 0, 0, OW, OH);
  ctx.filter = 'none';
  drawVignette();
  ctx.save(); ctx.globalAlpha = 0.07; ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(grains[Math.floor(t * FPS) % grains.length], 0, 0, OW, OH); ctx.restore();
  if (si < 5) drawCaption(t);
  if (si === 5) drawTitle(u);
  drawTransitions(t);
  if (t > 29.5) { ctx.fillStyle = `rgba(0,0,0,${clamp((t - 29.5) / 0.5)})`; ctx.fillRect(0, 0, OW, OH); }
}
window.__dbg = { rays, plankton, farStars, bubbles, sky, bloom, spirit, scene };
window.renderFrame = (f) => { renderAt(f / FPS); return out.toDataURL('image/jpeg', 0.93); };
window.renderTime = (t) => { renderAt(t); return out.toDataURL('image/jpeg', 0.93); };

(async () => {
  const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
  const EXT = 'U+0100-02AF,U+0304,U+0308,U+0329,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
  const faces = [];
  for (const [fam, dir, file, opts] of [
    ['Manrope', 'manrope', 'manrope-%s-600-normal', { weight: '600' }],
    ['Manrope', 'manrope', 'manrope-%s-700-normal', { weight: '700' }],
    ['Manrope', 'manrope', 'manrope-%s-500-normal', { weight: '500' }],
    ['Cinzel', 'cinzel', 'cinzel-%s-500-normal', { weight: '500' }],
    ['Cormorant Garamond', 'cormorant-garamond', 'cormorant-garamond-%s-500-italic', { weight: '500', style: 'italic' }],
  ]) for (const [sub, range] of [['latin', LAT], ['latin-ext', EXT]]) faces.push(new FontFace(fam, `url(./node_modules/@fontsource/${dir}/files/${file.replace('%s', sub)}.woff2)`, { ...opts, unicodeRange: range }));
  for (const f of faces) { await f.load(); document.fonts.add(f); }
  drawMessage();
  LIP = await (await fetch('./build/lipsync.json')).json();
  renderAt(0.5);
  window.ready = true;
})();
