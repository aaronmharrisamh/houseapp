// The house data and the questions that the other parts ask about it. All sizes are in feet.

export function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

// Keep the source free of DOM nodes, scene references and cycles so it can be exported.
export function prepareHouse(data) {
  const house = structuredClone(data.model);
  house.title = data.name;
  house.views = data.views;
  house.tour = data.tour;
  house.photoURL = id => 'data:image/jpeg;base64,' + data.assets['photos/' + id + '.jpg'];
  const lowest = house.levels.reduce((a,b) => a.z < b.z ? a : b);
  house.rooms = house.levels.flatMap(level => level.rooms.map(room => Object.assign(room, { level })));
  house.room = id => house.rooms.find(room => room.id === id);
  house.roomAt = (level, x, y) => level.rooms.find(room => inside(room.poly, x, y));
  // The level of a person whose feet are at this height.
  house.levelAt = z => house.levels.reduce((best, level) => level.z <= z + 1.5 && level.z > best.z ? level : best, lowest);
  // The doors to places that the listing does not show.
  house.unknownDoors = house.levels.flatMap(level => level.walls.flatMap(wall => {
    const line = wallLine(wall);
    return line.openings.filter(o => o.note).map(o => { const [x, y] = line.at((o.from + o.to) / 2); return { x, y, z: level.z }; });
  }));
  return house;
}

// The position of a wall and its openings along its own line.
export function wallLine(wall) {
  const [ax, ay] = wall.a, dx = wall.b[0] - ax, dy = wall.b[1] - ay;
  const length = Math.hypot(dx, dy), straight = Math.abs(dx) < 1e-6 || Math.abs(dy) < 1e-6;
  const start = !straight ? 0 : Math.abs(dy) < 1e-6 ? ax : ay;
  const openings = (wall.open ?? []).map(o => ({ sill: 0, ...o, from: o.at[0] - start, to: o.at[1] - start }));
  // The left side of the wall, as you go from a to b.
  const normal = [-dy / length, dx / length];
  return { length, straight, angle: Math.atan2(dy, dx) * 180 / Math.PI, openings, normal, at: s => [ax + dx * s / length, ay + dy * s / length] };
}
