// Directions in the world around the player. yaw: degrees clockwise from straight ahead. pitch: degrees up. Vectors are [right, ahead, up].
const R = Math.PI / 180;
export const dirOf = (yaw, pitch) => [Math.sin(yaw * R) * Math.cos(pitch * R), Math.cos(yaw * R) * Math.cos(pitch * R), Math.sin(pitch * R)];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / R;   // degrees between two directions
export const yawOf = v => Math.atan2(v[0], v[1]) / R;
export const pitchOf = v => Math.asin(Math.min(1, Math.max(-1, v[2]))) / R;
export const turn = (v, yaw) => { const c = Math.cos(yaw * R), s = Math.sin(yaw * R); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };   // so that `yaw` becomes straight ahead

// What the screen faces, from the phone's motion sensor (alpha, beta, gamma) and how the screen is rotated. Looks out of the back of the phone.
export function fromSensor(alpha, beta, gamma, screenAngle = 0) {
  const [ca, sa, cb, sb, cg, sg] = [alpha, beta, gamma].flatMap(d => [Math.cos(d * R), Math.sin(d * R)]);
  const x = [ca * cg - sa * sb * sg, cg * sa + ca * sb * sg, -cb * sg], y = [-cb * sa, ca * cb, sb], z = [ca * sg + cg * sa * sb, sa * sg - ca * cg * sb, cb * cg];
  const c = Math.cos(screenAngle * R), s = Math.sin(screenAngle * R);
  return { right: x.map((n, i) => n * c - y[i] * s), up: x.map((n, i) => n * s + y[i] * c), ahead: z.map(n => -n) };
}
export function fromDrag(yaw, pitch) {
  const right = [Math.cos(yaw * R), -Math.sin(yaw * R), 0], a = dirOf(yaw, pitch);
  return { right, ahead: a, up: [right[1] * a[2] - right[2] * a[1], right[2] * a[0] - right[0] * a[2], right[0] * a[1] - right[1] * a[0]] };
}
