export const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
/** progress 0..1 of a step that starts at s and lasts d seconds */
export const prog = (t, s, d) => clamp((t - s) / d);
export const outCubic = p => 1 - (1 - p) ** 3;
export const outExpo = p => (p >= 1 ? 1 : 1 - 2 ** (-10 * p));
export const outBack = (p, s = 1.7) => { p -= 1; return 1 + (s + 1) * p ** 3 + s * p ** 2; };
export const inOutSine = p => -(Math.cos(Math.PI * p) - 1) / 2;
