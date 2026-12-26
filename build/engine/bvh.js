// A search tree (BVH) for rays. Each node has a box and either two children, or up to 4 triangles.
// A node is 8 numbers: low x y z, first, high x y z, count. count 0 means that the children are at first and first + 1.

// boxes has 6 numbers for each item: low x y z, high x y z. Returns the nodes and the new order of the items.
export function buildTree(boxes, leaf = 3) {
  const BINS = 12;
  const n = boxes.length / 6, order = new Uint32Array(n), nodes = new Float32Array(Math.max(1, n * 2) * 8), ints = new Uint32Array(nodes.buffer);
  const mid = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { order[i] = i; for (let k = 0; k < 3; k++) mid[i * 3 + k] = (boxes[i * 6 + k] + boxes[i * 6 + 3 + k]) / 2; }
  const box = new Float32Array(6), bins = new Float32Array(BINS * 7), right = new Float32Array(BINS), low = new Float32Array(3), high = new Float32Array(3);
  const clear = b => { b[0] = b[1] = b[2] = Infinity; b[3] = b[4] = b[5] = -Infinity; };
  const area = (b, o = 0) => { const x = b[o + 3] - b[o], y = b[o + 4] - b[o + 1], z = b[o + 5] - b[o + 2]; return x < 0 ? 0 : x * y + y * z + z * x; };
  let used = 1;
  // Match the maximum pending sibling count in the WGSL traversal stacks.
  const stack = [[0, 0, n, 0]], maxDepth = leaf === 1 ? 23 : 40;
  while (stack.length) {
    const [node, from, to, depth] = stack.pop(), count = to - from, o = node * 8;
    clear(box);
    low.fill(Infinity); high.fill(-Infinity);
    for (let i = from; i < to; i++) {
      const a = order[i] * 6, m = order[i] * 3;
      for (let k = 0; k < 3; k++) {
        if (boxes[a + k] < box[k]) box[k] = boxes[a + k];
        if (boxes[a + 3 + k] > box[3 + k]) box[3 + k] = boxes[a + 3 + k];
        if (mid[m + k] < low[k]) low[k] = mid[m + k];
        if (mid[m + k] > high[k]) high[k] = mid[m + k];
      }
    }
    for (let k = 0; k < 3; k++) { nodes[o + k] = box[k]; nodes[o + 4 + k] = box[3 + k]; }
    ints[o + 3] = from;
    ints[o + 7] = count;
    if (count <= leaf || depth >= maxDepth) continue;
    // The best place to divide: the smallest sum of area times number.
    let best = Infinity, axis = -1, cut = 0;
    for (let k = 0; k < 3; k++) {
      const size = high[k] - low[k];
      if (size < 1e-7) continue;
      for (let b = 0; b < BINS; b++) { const p = b * 7; bins[p] = bins[p + 1] = bins[p + 2] = Infinity; bins[p + 3] = bins[p + 4] = bins[p + 5] = -Infinity; bins[p + 6] = 0; }
      const scale = BINS / size;
      for (let i = from; i < to; i++) {
        const a = order[i] * 6, p = Math.min(BINS - 1, (mid[order[i] * 3 + k] - low[k]) * scale | 0) * 7;
        for (let j = 0; j < 3; j++) { if (boxes[a + j] < bins[p + j]) bins[p + j] = boxes[a + j]; if (boxes[a + 3 + j] > bins[p + 3 + j]) bins[p + 3 + j] = boxes[a + 3 + j]; }
        bins[p + 6]++;
      }
      clear(box);
      let c = 0;
      for (let b = BINS - 1; b > 0; b--) { const p = b * 7; for (let j = 0; j < 3; j++) { box[j] = Math.min(box[j], bins[p + j]); box[3 + j] = Math.max(box[3 + j], bins[p + 3 + j]); } c += bins[p + 6]; right[b] = area(box) * c; }
      clear(box);
      c = 0;
      for (let b = 0; b < BINS - 1; b++) { const p = b * 7; for (let j = 0; j < 3; j++) { box[j] = Math.min(box[j], bins[p + j]); box[3 + j] = Math.max(box[3 + j], bins[p + 3 + j]); } c += bins[p + 6]; const cost = area(box) * c + right[b + 1]; if (c && c < count && cost < best) { best = cost; axis = k; cut = b; } }
    }
    let middle;
    if (axis < 0) { if (count <= 8) continue; middle = from + (count >> 1); }        // all items are at one place
    else {
      const scale = BINS / (high[axis] - low[axis]);
      let i = from, j = to - 1;
      while (i <= j) {
        if (Math.min(BINS - 1, (mid[order[i] * 3 + axis] - low[axis]) * scale | 0) <= cut) i++;
        else { const t = order[i]; order[i] = order[j]; order[j--] = t; }
      }
      middle = i;
      if (middle === from || middle === to) middle = from + (count >> 1);
    }
    ints[o + 3] = used;
    ints[o + 7] = 0;
    stack.push([used, from, middle, depth + 1], [used + 1, middle, to, depth + 1]);
    used += 2;
  }
  return { nodes: nodes.slice(0, used * 8), order };
}

// The triangles of some meshes for the ray test. A triangle is 12 numbers: a point and two edges, and in the
// fourth places the number of its surface, the number of its light map place, and nothing.
// list has { position, count, surface(i), chart(i) } with positions in the space of the tree.
export function trianglesOf(list) {
  let n = 0;
  for (const part of list) n += part.position.length / 9;
  const boxes = new Float32Array(n * 6), raw = new Float32Array(n * 12), rawInts = new Uint32Array(raw.buffer);
  let t = 0;
  for (const { position: p, surface, charts } of list) for (let i = 0; i < p.length; i += 9, t++) {
    const o = t * 12;
    for (let k = 0; k < 3; k++) {
      const a = p[i + k], b = p[i + 3 + k], c = p[i + 6 + k];
      raw[o + k] = a; raw[o + 4 + k] = b - a; raw[o + 8 + k] = c - a;
      boxes[t * 6 + k] = Math.min(a, b, c); boxes[t * 6 + 3 + k] = Math.max(a, b, c);
    }
    rawInts[o + 3] = surface;
    rawInts[o + 7] = charts ? charts[i / 9] : 0xffffffff;
  }
  const { nodes, order } = buildTree(boxes), tris = new Float32Array(n * 12);
  for (let i = 0; i < n; i++) tris.set(raw.subarray(order[i] * 12, order[i] * 12 + 12), i * 12);
  return { nodes, tris, count: n };
}

// Makes many trees away from the page, so that the picture does not stop. The worker gets the text of the two functions.
export function treesInBackground(lists) {
  const text = `const ${buildTree.name} = ${buildTree};\nconst make = ${trianglesOf};\nonmessage = e => { const out = e.data.map(l => l && make(l)); postMessage(out, out.flatMap(t => (t ? [t.nodes.buffer, t.tris.buffer] : []))); };`;
  const address = URL.createObjectURL(new Blob([text], { type: 'text/javascript' })), worker = new Worker(address);
  return new Promise((done, fail) => {
    worker.onmessage = e => { done(e.data); worker.terminate(); URL.revokeObjectURL(address); };
    worker.onerror = e => { fail(new Error(`The trees were not made: ${e.message}`)); worker.terminate(); URL.revokeObjectURL(address); };
    worker.postMessage(lists, [...new Set(lists.flatMap(l => (l ?? []).flatMap(p => [p.position.buffer])))]);
  });
}
