// A perspective drawing in feet. The two projecting wings face the visitor.
export function blueprint() {
  const cos = Math.cos(.62), sin = Math.sin(.62);
  function point(x, depth, z) {
    const scale = 23 / (1 + (depth * cos - x * sin) / 132);
    return [800 + (x * cos + depth * sin) * scale, 585 + (8 - z) * scale];
  }
  const path = points => 'M' + points.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L');
  const strokes = [[], [], [], []], faces = [];
  const line = (weight, ...points) => strokes[weight].push(path(points));
  const face = (opacity, ...points) => faces.push(`<path opacity="${opacity}" d="${path(points)}Z"/>`);
  const ground = -2.6;

  // Construction lines on the ground and extended ridge and corner axes.
  for (let d = -58; d <= -14; d += 4) line(0, point(-90, d, ground), point(82, d, ground));
  for (let x = -55; x < 58; x += 5) line(0, point(x, -60, ground), point(x, -13, ground));
  for (const [x, d] of [[-47,-2], [-36,-2], [-25,-2], [1,-2], [11.5,-2], [22,-2], [22,30]]) {
    const [u] = point(x, d, 0);
    line(0, [u, -20], [u, 975]);
  }
  function dimension(points, dx, dy) {
    const shifted = points.map(([x, y]) => [x + dx, y + dy]);
    line(1, shifted[0], shifted.at(-1));
    shifted.forEach(([x, y], i) => {
      line(0, points[i], [x + Math.sign(dx) * 16, y + Math.sign(dy) * 16]);
      line(2, [x - 4, y + 5], [x + 4, y - 5]);
    });
  }
  dimension([-47,-36,-25,-11,7,17,22].map(x => point(x, -13, ground)), 0, 47);
  dimension([ground,0,10.4,20.5,29.5].map(z => point(22, 30, z)), 31, 0);
  dimension([ground,0,10.4,20.5,31.5].map(z => point(-47, -2, z)), -25, 0);
  for (const height of [0, 10.4, 20.5, 31.5]) line(0, point(-60, -2, height), point(32, -2, height));

  // A wall can face the street or turn the corner. Both use the same joinery.
  const front = depth => (x, z) => point(x, depth, z);
  const side = x => (d, z) => point(x, d, z);
  function panel(p, a, b, bottom, top, weight, tint = 0) {
    const corners = [p(a, bottom), p(a, top), p(b, top), p(b, bottom)];
    if (tint) face(tint, ...corners);
    line(weight, ...corners, corners[0]);
  }
  function windowBay(p, a, b, z, panes, height = 7.4) {
    const top = z + height;
    panel(p, a - .23, b + .23, z - .18, top + .28, 2, .045);
    panel(p, a, b, z, top, 3);
    panel(p, a - .43, b + .43, z - .27, z, 2, .12);
    const pitch = (b - a) / panes;
    for (let i = 0; i < panes; i++) {
      const l = a + i * pitch + .1, r = l + pitch - .2;
      panel(p, l, r, z + .15, top - .15, 2);
      for (const y of [top - 1.82, top - 1.66]) line(2, p(l, y), p(r, y));
      line(1, p((l + r) / 2, top - 1.66), p((l + r) / 2, top));
      line(1, p(l + .3, top - 3.5), p(l + 1.25, top - 2.35));
      line(1, p(l + .3, top - 4), p(l + .86, top - 3.32));
    }
  }
  function wall(p, a, b, bays) {
    panel(p, a, b, ground, 20.5, 3);
    for (const z of [-.45, 0, 10.15, 10.55, 19.9]) line(2, p(a, z), p(b, z));
    for (const u of [a + .38, b - .38]) line(2, p(u, 0), p(u, 20.5));
    for (const floor of [0, 10.55]) {
      for (let z = floor + .62; z < floor + 9.8; z += .62) {
        let start = a + .38;
        for (const [l, r] of bays) {
          if (z > floor + 1 && z < floor + 8.95) {
            line(1, p(start, z), p(l - .24, z));
            start = r + .24;
          }
        }
        line(1, p(start, z), p(b - .38, z));
      }
      for (const [l, r, panes] of bays) windowBay(p, l, r, floor + 1.25, panes);
    }
  }
  wall(front(-2), -47, -25, [[-45,-37.6,2], [-34.4,-27,2]]);
  wall(front(-2), 1, 22, [[3.25,9.75,2], [13.25,19.75,2]]);
  wall(side(22), -2, 30, [[.4,8.8,3], [12.1,17.9,2], [20.8,27.9,2]]);
  wall(side(-25), -2, 4, [[-.7,2.7,1]]);
  const porch = front(4);
  panel(porch, -25, 1, -.5, 20.5, 2);
  for (const x of [-23,-15,-7]) windowBay(porch, x, x + 6, 11.8, 2);
  windowBay(porch, -17, -7, 0, 4, 9);

  // The connecting ridge sits behind the two front gables.
  const ridge = (x, z) => point(x, 13, z);
  const eave = (x, z) => point(x, 3, z);
  // End the visible ridge at the near roof edge, above the loft window.
  const bridge = [ridge(-36, 29.5), ridge(-3.55, 29.5), eave(-4.4, 20.5), eave(-25, 20.5)];
  face(.045, ...bridge);
  line(3, ...bridge, bridge[0]);
  for (let x = -24; x < -4.4; x += 1.8) line(1, ridge(x, 29.5), eave(x, 20.5));
  for (const dx of [-24, -23.5, -20.5, -20]) line(2, ridge(dx, 29.5), ridge(dx, 33));
  panel(ridge, -24.4, -19.6, 33, 33.45, 3, .09);
  for (let z = 30; z < 33; z += .6) line(1, ridge(-24, z), ridge(-20, z));

  function gable(a, b, peak, end) {
    const mid = (a + b) / 2, slope = (peak - 20.5) / (b - mid);
    const roof = x => peak - Math.abs(x - mid) * slope;
    const p = front(-2), lip = front(-2.85);
    const crest = lip(mid, peak + .95), left = lip(a - 1.05, roof(a - 1.05) + .95);
    const right = lip(b + 1.05, roof(b + 1.05) + .95);
    const back = front(end);
    const far = back(b + 1.05, roof(b + 1.05) + .95);
    const plane = [crest, back(mid, peak + .95), far, right];
    face(.075, ...plane);
    line(3, ...plane, crest);
    // Standing seams, a thin ridge cap, and a folded fascia below the roof edge.
    for (let d = -2.4; d < end; d += 1.65) {
      line(1, point(mid, d, peak + .95), point(b + 1.05, d, roof(b + 1.05) + .95));
    }
    for (const x of [mid + .32, b + .76]) line(2, lip(x, roof(x) + .95), back(x, roof(x) + .95));
    line(3, left, crest, right);
    for (const gap of [.26, .72]) {
      line(2, lip(a - 1.05, roof(a - 1.05) + .95 - gap), lip(mid, peak + .95 - gap),
        lip(b + 1.05, roof(b + 1.05) + .95 - gap), back(b + 1.05, roof(b + 1.05) + .95 - gap));
    }
    line(3, p(a, 20.5), p(mid, peak), p(b, 20.5));
    for (let x = a + .8; x < b; x += .8) {
      if (Math.abs(x - mid) > 3.6) line(1, p(x, 20.5), p(x, roof(x)));
    }
    // A glazed loft with a sloped head and four narrow lights.
    for (const inset of [0, .22]) {
      const l = mid - 3.6 + inset, r = mid + 3.6 - inset;
      const corners = [p(l, 21.5 + inset), p(l, roof(l) - 1.4 - inset), p(mid, peak - 1.4 - inset),
        p(r, roof(r) - 1.4 - inset), p(r, 21.5 + inset)];
      if (!inset) face(.09, ...corners);
      line(2, ...corners, corners[0]);
    }
    for (const x of [mid - 1.7, mid, mid + 1.7]) line(2, p(x, 21.7), p(x, roof(x) - 1.62));
    line(2, p(mid - 3.4, 23.5), p(mid + 3.4, 23.5));
  }
  gable(-47, -25, 31.5, 6);
  gable(1, 22, 29.5, 30.7);

  // Raised terrace, posts, and two flights of handrail framing broad stone steps.
  const deck = front(-8);
  panel(deck, -39, 19, ground, -.35, 2, .06);
  panel(side(19), -8, -2, ground, -.35, 2);
  for (const x of [-38, -27, -12, 8, 18]) {
    panel(deck, x - .35, x + .35, -.35, 9.8, 2, .09);
    panel(deck, x - .61, x + .61, -.35, 1.55, 3);
    panel(deck, x - .55, x + .55, 9.2, 9.75, 2);
  }
  panel(deck, -39, 19, 9.75, 10.25, 3, .1);
  panel(side(19), -8, -2, 9.75, 10.25, 2);
  for (let x = -39; x <= 19; x += 2) line(1, deck(x, 10.25), point(x, -2, 11.6));
  function railing(p, a, b) {
    for (const z of [.12, 2.65, 2.84]) line(2, p(a, z), p(b, z));
    for (let x = a + .5; x < b; x += .68) line(1, p(x, .12), p(x, 2.65));
    for (let x = a; x <= b; x += 5) panel(p, x - .12, x + .12, -.35, 2.84, 2);
  }
  railing(deck, -38, -12);
  railing(deck, 8, 18);
  railing(side(19), -8, -2);
  for (let i = 0; i < 5; i++) {
    const step = front(-9 - i), z = -.35 - i * .45;
    panel(step, -11, 7, z - .45, z, 2, .065);
    for (const x of [-11, 7]) line(2, step(x, z), point(x, -8 - i, z));
  }
  for (const x of [-11.75, 7.75]) {
    const p = side(x);
    for (const z of [2.5, 2.72]) line(2, p(-8, z), p(-13, z - 2.25));
    for (let i = 0; i <= 5; i++) line(2, p(-8 - i, -.35 - i * .45), p(-8 - i, 2.5 - i * .45));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" class="blueprint" width="100%" height="100%" viewBox="-75 -125 1750 1160" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
    <g fill="currentColor">${faces.join('')}</g>
    <g stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" fill="none">
      ${strokes.map((paths, i) => `<path stroke-width="${[1.2,1.6,2.1,3.4][i]}" opacity="${[.16,.36,.7,.96][i]}" d="${paths.join('')}"/>`).join('')}
    </g>
  </svg>`;
}
