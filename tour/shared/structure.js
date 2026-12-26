// Glass with thin bars.
export function glassGrid(kit, M, x, z, cols, rows, bar = M.trim) {
  kit.box(M.glass, x, [-0.01, 0.01], z);
  for (let i = 1; i < cols; i++) { const c = x[0] + (x[1] - x[0]) * i / cols; kit.box(bar, [c - 0.03, c + 0.03], [-0.03, 0.03], z); }
  for (let i = 1; i < rows; i++) { const c = z[0] + (z[1] - z[0]) * i / rows; kit.box(bar, x, [-0.028, 0.028], [c - 0.03, c + 0.03]); }
}

export { flightHeight, flightLength } from '../../v001/structure.js';
