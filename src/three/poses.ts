export type Pose = Record<string, [number, number, number]>;
// rotations are in model axes: x forward tilt, y twist, z sideways. L is the wearer's left (+x).
const legs = (k = .07): Pose => ({ 'upperleg01.L': [0, 0, -k], 'upperleg01.R': [0, 0, k], 'foot.L': [0, 0, k], 'foot.R': [0, 0, -k] });
const arms = (d = .42): Pose => ({ 'upperarm01.L': [.12, 0, -d], 'upperarm01.R': [.12, 0, d], 'clavicle.L': [0, 0, -.05], 'clavicle.R': [0, 0, .05], 'lowerarm01.L': [.12, -.1, 0], 'lowerarm01.R': [.12, .1, 0] });
export const POSES: Record<string, { name: string; pose: Pose }> = {
  stand: { name: '自然站', pose: { ...legs(), ...arms() } },
  model: { name: '模特站', pose: { ...arms(.44), root: [0, 0, .045], spine05: [0, 0, -.06], spine03: [0, 0, -.03], spine01: [0, .06, .03], 'upperleg01.L': [-.2, .16, -.03], 'lowerleg01.L': [.34, 0, 0], 'foot.L': [-.14, .12, -.02], 'upperleg01.R': [0, 0, -.0], 'foot.R': [0, -.1, -.05], head: [0, -.16, .04] } },
  hip: { name: '叉腰', pose: { ...legs(.02), ...arms(.4), 'upperarm01.L': [.35, .1, .12], 'lowerarm01.L': [.35, .25, -1.75], 'wrist.L': [.2, 0, .5], root: [0, 0, -.04], spine05: [0, 0, .06], 'upperleg01.L': [0, 0, .06], 'foot.L': [0, 0, -.02], head: [0, .14, -.03] } },
  walk: { name: '走步', pose: { 'upperleg01.L': [-.42, 0, -.09], 'lowerleg01.L': [.12, 0, 0], 'foot.L': [.12, 0, .08], 'upperleg01.R': [.26, 0, .09], 'lowerleg01.R': [.42, 0, 0], 'foot.R': [.1, 0, -.08], 'toe1-1.R': [-.4, 0, 0], ...arms(.44), 'upperarm01.L': [.42, 0, -.42], 'upperarm01.R': [-.28, 0, .42], spine03: [0, -.08, 0] } },
  cross: { name: '交叉腿', pose: { ...arms(.42), 'upperleg01.L': [-.16, .1, -.24], 'lowerleg01.L': [.12, 0, 0], 'foot.L': [.05, .1, .2], 'upperleg01.R': [.05, 0, .1], 'foot.R': [-.04, -.1, -.1], spine03: [0, 0, -.03], head: [.05, .15, .05] } },
  wave: { name: '打招呼', pose: { ...legs(.05), ...arms(.42), 'upperarm01.R': [0, .2, -.35], 'lowerarm01.R': [-.5, .3, -1.9], 'wrist.R': [0, 0, -.12], head: [0, -.1, -.08] } },
  open: { name: '展开', pose: { ...legs(0) } },
};
export function walkPose(t: number): Pose { const s = Math.sin(t), c = Math.cos(t), a = Math.max(0, -c), b = Math.max(0, c); return { root: [.02, s * .07, 0], spine03: [0, -s * .12, 0], 'upperleg01.L': [-s * .42, 0, -.08], 'upperleg01.R': [s * .42, 0, .08], 'lowerleg01.L': [.1 + b * .75, 0, 0], 'lowerleg01.R': [.1 + a * .75, 0, 0], 'foot.L': [s > 0 ? -.05 : .18, 0, .08], 'foot.R': [s < 0 ? -.05 : .18, 0, -.08], 'upperarm01.L': [.1 + s * .38, 0, -.42], 'upperarm01.R': [.1 - s * .38, 0, .42], 'lowerarm01.L': [-.15, -.1, 0], 'lowerarm01.R': [-.15, .1, 0] }; }
