export const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
/** progress 0..1 of a step that starts at s and lasts d seconds */
export const prog = (t, s, d) => clamp((t - s) / d);
export const outCubic = p => 1 - (1 - p) ** 3;
export const outExpo = p => (p >= 1 ? 1 : 1 - 2 ** (-10 * p));
export const outBack = (p, s = 1.7) => { p -= 1; return 1 + (s + 1) * p ** 3 + s * p ** 2; };
export const inOutSine = p => -(Math.cos(Math.PI * p) - 1) / 2;
export const outBounce = p => {
  const n = 7.5625, d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + .75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + .9375;
  return n * (p -= 2.625 / d) * p + .984375;
};
