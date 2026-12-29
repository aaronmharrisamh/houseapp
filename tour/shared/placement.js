// Mount and category are independent. A desk lamp and a floor lamp share
// a search term, but only the desk lamp can stand on another piece.
export const filters = ['All', 'Furniture', 'Objects', 'Chairs', 'Cabinets', 'Beds',
  'Tables', 'Toilets', 'Lamps', 'Sofas', 'Plants', 'Decor'];

// Stock designs and F001 both specify the mounting surface. A name like
// "lamp" does not tell us whether the piece can stand on a counter.
export const isObject = kind => kind?.on === 'table';
export const canSupport = kind => !!kind && !kind.free && !isObject(kind) &&
  kind.on !== 'ceiling' && (kind.on !== 'wall' || /shelf|ledge|cabinet/i.test(kind.id+' '+kind.name));

export function tags(kind) {
  const text = [kind.id, kind.name, kind.group].join(' ').toLowerCase();
  const tags = ['All', isObject(kind) ? 'Objects' : 'Furniture', kind.group];
  for (const [tag, match] of [
    ['Chairs', /chair|rocker/], ['Cabinets', /cabinet|storage|sideboard|nightstand|dresser|chest|hutch/],
    ['Beds', /\bbed\b|crib/], ['Tables', /\btable\b|desk\b(?![ -]chair)/],
    ['Toilets', /toilet/], ['Lamps', /lamp|chandelier/], ['Sofas', /sofa|settee|couch/]
  ]) if (match.test(text) && (tag!=='Tables' || !isObject(kind))) tags.push(tag);
  return tags;
}

export function matches(kind, category, query) {
  const words = tags(kind);
  if (!words.includes(category)) return false;
  const text = [kind.name, kind.id, ...words].join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}

export function supports(base, object) {
  if (!canSupport(base) || !isObject(object)) return false;
  const accepts = base.accepts ?? ['Objects'];
  return accepts.some(tag => tags(object).includes(tag));
}
