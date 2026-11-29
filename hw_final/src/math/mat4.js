export function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

const _mulTmp = new Float32Array(16);

export function multiplyInto(out, a, b) {
  const dst = (out === a || out === b) ? _mulTmp : out;
  for (let j = 0; j < 16; j += 4) {
    const b0 = b[j], b1 = b[j + 1], b2 = b[j + 2], b3 = b[j + 3];
    dst[j]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    dst[j + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    dst[j + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    dst[j + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  if (dst !== out) out.set(dst);
  return out;
}

export function multiply(...matrices) {
  const count = matrices.length;
  if (count === 0) return identity();
  if (count === 1) return new Float32Array(matrices[0]);
  const result = new Float32Array(16);
  multiplyInto(result, matrices[0], matrices[1]);
  for (let i = 2; i < count; i++) multiplyInto(result, result, matrices[i]);
  return result;
}

export function translate(x, y, z) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

export function scale(x, y, z) {
  return new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
}

export function rotateX(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}

export function rotateY(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}

export function rotateZ(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function rotateAxis([x, y, z], a) {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return new Float32Array([
    t * x * x + c,     t * x * y + s * z, t * x * z - s * y, 0,
    t * x * y - s * z, t * y * y + c,     t * y * z + s * x, 0,
    t * x * z + s * y, t * y * z - s * x, t * z * z + c,     0,
    0,                 0,                 0,                 1
  ]);
}

export function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}

export function frustum(l, r, b, t, near, far) {
  return new Float32Array([2 * near / (r - l), 0, 0, 0, 0, 2 * near / (t - b), 0, 0,
    (r + l) / (r - l), (t + b) / (t - b), -(far + near) / (far - near), -1,
    0, 0, -2 * far * near / (far - near), 0]);
}

export function ortho(l, r, b, t, near, far) {
  return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (far - near), 0,
    -(r + l) / (r - l), -(t + b) / (t - b), -(far + near) / (far - near), 1]);
}

export function lookAt(eye, target, up) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = normalize(target.map((v, i) => v - eye[i]));
  const s = normalize(cross(f, up));
  const u = cross(s, f);
  return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0,
    -dot(s, eye), -dot(u, eye), dot(f, eye), 1]);
}

export function transformPoint(m, [x, y, z]) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14]
  ];
}

export function transformDirection(m, [x, y, z]) {
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z
  ];
}

export function normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 0 ? v.map(x => x / len) : [0, 0, 0];
}

export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function orthonormalize(m) {
  const x = normalize([m[0], m[1], m[2]]);
  const z = normalize(cross(x, [m[4], m[5], m[6]]));
  const y = cross(z, x);
  return new Float32Array([...x, 0, ...y, 0, ...z, 0, 0, 0, 0, 1]);
}
