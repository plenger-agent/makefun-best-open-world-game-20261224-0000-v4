// gl-renderer.js — a small hand-written WebGL renderer: one flat-shaded
// vertex-colour program with sun light and distance fog, a gradient sky
// program, 4x4 matrix helpers, and a geometry builder (boxes, cones,
// cylinders, prisms, octahedra) that every prop and actor is modelled from.
// No library, no textures: the low-poly look is geometry and light.

const VERT = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec4 aCol;
uniform mat4 uMvp; uniform vec3 uCam;
varying vec4 vCol; varying vec3 vNor; varying float vDist;
void main(){
  vec4 wp = vec4(aPos, 1.0);
  gl_Position = uMvp * wp;
  vCol = aCol; vNor = aNor; vDist = distance(aPos, uCam);
}`;

const FRAG = `
precision mediump float;
varying vec4 vCol; varying vec3 vNor; varying float vDist;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb;
uniform vec3 uFogCol; uniform vec2 uFog;
void main(){
  vec3 n = normalize(vNor);
  float dif = max(dot(n, uSunDir), 0.0);
  float wrap = max(dot(n, uSunDir) * 0.5 + 0.5, 0.0);
  vec3 lit = vCol.rgb * (uAmb + uSunCol * (dif * 0.85 + wrap * 0.25));
  float f = smoothstep(uFog.x, uFog.y, vDist);
  gl_FragColor = vec4(mix(lit, uFogCol, f), vCol.a);
}`;

const SKY_VERT = `
attribute vec2 aP; varying vec2 vP;
void main(){ vP = aP; gl_Position = vec4(aP, 0.999, 1.0); }`;

const SKY_FRAG = `
precision mediump float;
varying vec2 vP;
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunCol;
uniform vec3 uSunView; uniform float uNight; uniform float uAspect;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  float h = clamp(vP.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(h, 0.62));
  vec2 sp = vec2(uSunView.x * uAspect, uSunView.y);
  vec2 pp = vec2(vP.x * uAspect, vP.y);
  float d = distance(pp, sp);
  col += uSunCol * (smoothstep(0.16, 0.0, d) * 0.55 + smoothstep(0.045, 0.03, d) * 0.9);
  vec2 cell = floor(vec2(vP.x * uAspect, vP.y) * 90.0);
  float star = step(0.997, hash(cell)) * uNight * smoothstep(0.05, 0.5, vP.y);
  col += vec3(star) * (0.5 + 0.5 * hash(cell + 7.0));
  gl_FragColor = vec4(col, 1.0);
}`;

// ---- matrix helpers (column-major, like WebGL expects) ----
export const matIdentity = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
export function matMul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
export function matPerspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), d = 1 / (near - far);
  return [f / aspect,0,0,0, 0,f,0,0, 0,0,(far + near) * d,-1, 0,0,2 * far * near * d,0];
}
export function matLookAt(eye, center, up) {
  let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return [xx,yx,zx,0, xy,yy,zy,0, xz,yz,zz,0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1];
}
// Compose a model matrix: translate, yaw, pitch, roll, uniform-or-vec scale.
export function compose(x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
  const cy = Math.cos(yaw), syaw = Math.sin(yaw);
  const cx = Math.cos(pitch), sxr = Math.sin(pitch);
  const cz = Math.cos(roll), szr = Math.sin(roll);
  const ry = [cy,0,-syaw,0, 0,1,0,0, syaw,0,cy,0, 0,0,0,1];
  const rx = [1,0,0,0, 0,cx,sxr,0, 0,-sxr,cx,0, 0,0,0,1];
  const rz = [cz,szr,0,0, -szr,cz,0,0, 0,0,1,0, 0,0,0,1];
  const sc = [sx,0,0,0, 0,sy,0,0, 0,0,sz,0, 0,0,0,1];
  const tr = [1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1];
  return matMul(tr, matMul(ry, matMul(rx, matMul(rz, sc))));
}
export const applyMat = (m, x, y, z) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];

// ---- geometry builder: flat-shaded triangles, colour per face ----
export class Geo {
  constructor() { this.data = []; }
  get verts() { return this.data.length / 10; }
  tri(a, b, c, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) this.data.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2], col[3] ?? 1);
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // Axis-aligned box of size (sx,sy,sz) centred at origin, placed by matrix m.
  // Faces get a whisper of baked shading so forms read even in flat light.
  box(m, sx, sy, sz, col) {
    const x = sx / 2, y = sy / 2, z = sz / 2;
    const P = (px, py, pz) => applyMat(m, px, py, pz);
    const sh = (f) => [col[0] * f, col[1] * f, col[2] * f, col[3] ?? 1];
    this.quad(P(-x, y, -z), P(x, y, -z), P(x, y, z), P(-x, y, z), sh(1.06));       // top
    this.quad(P(-x, -y, z), P(x, -y, z), P(x, -y, -z), P(-x, -y, -z), sh(0.55));   // bottom
    this.quad(P(-x, -y, z), P(-x, y, z), P(x, y, z), P(x, -y, z), sh(0.94));        // south
    this.quad(P(x, -y, -z), P(x, y, -z), P(-x, y, -z), P(-x, -y, -z), sh(0.82));    // north
    this.quad(P(x, -y, z), P(x, y, z), P(x, y, -z), P(x, -y, -z), sh(0.88));        // east
    this.quad(P(-x, -y, -z), P(-x, y, -z), P(-x, y, z), P(-x, -y, z), sh(0.76));    // west
  }
  // Tapered cylinder / cone between y=0 (radius r0) and y=h (radius r1).
  cyl(m, r0, r1, h, seg, col, capTop = true) {
    const P = (px, py, pz) => applyMat(m, px, py, pz);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const f = 0.86 + 0.14 * Math.cos(a0 + 0.6);
      this.quad(P(c0 * r0, 0, s0 * r0), P(c0 * r1, h, s0 * r1), P(c1 * r1, h, s1 * r1), P(c1 * r0, 0, s1 * r0),
        [col[0] * f, col[1] * f, col[2] * f, col[3] ?? 1]);
      if (capTop && r1 > 0.01) this.tri(P(0, h, 0), P(c1 * r1, h, s1 * r1), P(c0 * r1, h, s0 * r1),
        [col[0] * 1.05, col[1] * 1.05, col[2] * 1.05, col[3] ?? 1]);
    }
  }
  cone(m, r, h, seg, col) { this.cyl(m, r, 0.001, h, seg, col, false); }
  // Roof prism: ridge along z, base sx wide, sy tall, sz deep, base at y=0.
  prism(m, sx, sy, sz, col) {
    const x = sx / 2, z = sz / 2, P = (px, py, pz) => applyMat(m, px, py, pz);
    const sh = (f) => [col[0] * f, col[1] * f, col[2] * f, col[3] ?? 1];
    this.quad(P(-x, 0, z), P(0, sy, z), P(0, sy, -z), P(-x, 0, -z), sh(0.9));
    this.quad(P(0, sy, z), P(x, 0, z), P(x, 0, -z), P(0, sy, -z), sh(1.0));
    this.tri(P(-x, 0, z), P(x, 0, z), P(0, sy, z), sh(0.8));
    this.tri(P(x, 0, -z), P(-x, 0, -z), P(0, sy, -z), sh(0.7));
  }
  // Octahedron (crystals, sun shards), radius r, stretched by matrix scale.
  octa(m, r, col) {
    const P = (px, py, pz) => applyMat(m, px, py, pz);
    const top = P(0, r, 0), bot = P(0, -r, 0);
    const ring = [P(r, 0, 0), P(0, 0, r), P(-r, 0, 0), P(0, 0, -r)];
    for (let i = 0; i < 4; i++) {
      const a = ring[i], b = ring[(i + 1) % 4];
      const f = 0.8 + i * 0.09;
      const c = [col[0] * f, col[1] * f, col[2] * f, col[3] ?? 1];
      this.tri(top, b, a, c);
      this.tri(bot, a, b, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, c[3]]);
    }
  }
  // Low-poly sphere, lat/long bands.
  sphere(m, r, col, seg = 9, bands = 6) {
    const P = (px, py, pz) => applyMat(m, px, py, pz);
    for (let j = 0; j < bands; j++) {
      const p0 = (j / bands) * Math.PI, p1 = ((j + 1) / bands) * Math.PI;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        const pt = (p, a) => P(Math.sin(p) * Math.cos(a) * r, Math.cos(p) * r, Math.sin(p) * Math.sin(a) * r);
        const f = 0.85 + 0.15 * Math.cos(a0 + 0.6);
        this.quad(pt(p0, a0), pt(p1, a0), pt(p1, a1), pt(p0, a1),
          [col[0] * f, col[1] * f, col[2] * f, col[3] ?? 1]);
      }
    }
  }
  // Flat disc facing up (route dots, telegraph rings, glow pools).
  disc(cx, cy, cz, r, col, seg = 14) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri([cx, cy, cz], [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r],
        [cx + Math.cos(a0) * r, cy, cz + Math.sin(a0) * r], col);
    }
  }
  ring(cx, cy, cz, r0, r1, col, seg = 28) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.quad([cx + Math.cos(a0) * r0, cy, cz + Math.sin(a0) * r0],
        [cx + Math.cos(a0) * r1, cy, cz + Math.sin(a0) * r1],
        [cx + Math.cos(a1) * r1, cy, cz + Math.sin(a1) * r1],
        [cx + Math.cos(a1) * r0, cy, cz + Math.sin(a1) * r0], col);
    }
  }
}

// Hex colour helper: C(0x3f9e4d) → [r,g,b,1]; C(0xffcc66, 0.5) translucent.
export const C = (hex, a = 1) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, a];
export const mixCol = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] ?? 1];

// ---- renderer ----
export function initRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = (v, f) => {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, v));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, f));
    gl.linkProgram(p);
    return p;
  };
  const prog = program(VERT, FRAG);
  const skyProg = program(SKY_VERT, SKY_FRAG);
  const uni = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
  const R = {
    gl, prog, skyProg,
    u: uni(prog, ['uMvp', 'uCam', 'uSunDir', 'uSunCol', 'uAmb', 'uFogCol', 'uFog']),
    skyU: uni(skyProg, ['uTop', 'uHorizon', 'uSunCol', 'uSunView', 'uNight', 'uAspect']),
    aPos: gl.getAttribLocation(prog, 'aPos'),
    aNor: gl.getAttribLocation(prog, 'aNor'),
    aCol: gl.getAttribLocation(prog, 'aCol'),
    skyBuf: gl.createBuffer(),
    dynBuf: gl.createBuffer(),
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, R.skyBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  return R;
}

function bindGeo(R, buffer, geo, usage) {
  const gl = R.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.data), usage);
  gl.enableVertexAttribArray(R.aPos);
  gl.enableVertexAttribArray(R.aNor);
  gl.enableVertexAttribArray(R.aCol);
  gl.vertexAttribPointer(R.aPos, 3, gl.FLOAT, false, 40, 0);
  gl.vertexAttribPointer(R.aNor, 3, gl.FLOAT, false, 40, 12);
  gl.vertexAttribPointer(R.aCol, 4, gl.FLOAT, false, 40, 24);
}

// Upload a static mesh once (terrain, props); returns a draw handle.
export function uploadStatic(R, geo) {
  const buffer = R.gl.createBuffer();
  bindGeo(R, buffer, geo, R.gl.STATIC_DRAW);
  return { buffer, count: geo.verts };
}

export function drawStatic(R, mesh) {
  const gl = R.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
  gl.enableVertexAttribArray(R.aPos);
  gl.enableVertexAttribArray(R.aNor);
  gl.enableVertexAttribArray(R.aCol);
  gl.vertexAttribPointer(R.aPos, 3, gl.FLOAT, false, 40, 0);
  gl.vertexAttribPointer(R.aNor, 3, gl.FLOAT, false, 40, 12);
  gl.vertexAttribPointer(R.aCol, 4, gl.FLOAT, false, 40, 24);
  gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
}

// Draw a per-frame geometry (actors, water, particles). Alpha geos blend
// and skip depth writes so beams and glows layer cleanly.
export function drawDynamic(R, geo, alpha = false) {
  if (!geo.verts) return;
  const gl = R.gl;
  if (alpha) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
  bindGeo(R, R.dynBuf, geo, gl.STREAM_DRAW);
  gl.drawArrays(gl.TRIANGLES, 0, geo.verts);
  if (alpha) { gl.disable(gl.BLEND); gl.depthMask(true); }
}

export function setSceneUniforms(R, mvp, cam, light) {
  const gl = R.gl;
  gl.useProgram(R.prog);
  gl.uniformMatrix4fv(R.u.uMvp, false, mvp);
  gl.uniform3fv(R.u.uCam, cam);
  gl.uniform3fv(R.u.uSunDir, light.sunDir);
  gl.uniform3fv(R.u.uSunCol, light.sunCol);
  gl.uniform3fv(R.u.uAmb, light.ambient);
  gl.uniform3fv(R.u.uFogCol, light.fogCol);
  gl.uniform2fv(R.u.uFog, light.fog);
}

// Full-screen gradient sky with sun disc, glow and night stars.
export function drawSky(R, light, sunView, aspect) {
  const gl = R.gl;
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(R.skyProg);
  gl.uniform3fv(R.skyU.uTop, light.skyTop);
  gl.uniform3fv(R.skyU.uHorizon, light.skyHorizon);
  gl.uniform3fv(R.skyU.uSunCol, light.sunGlow);
  gl.uniform2fv(R.skyU.uSunView, sunView);
  gl.uniform1f(R.skyU.uNight, light.night);
  gl.uniform1f(R.skyU.uAspect, aspect);
  gl.bindBuffer(gl.ARRAY_BUFFER, R.skyBuf);
  const loc = gl.getAttribLocation(R.skyProg, 'aP');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disableVertexAttribArray(loc);
  gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.DEPTH_BUFFER_BIT);
}
