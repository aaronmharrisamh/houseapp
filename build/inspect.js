import { makeWalker, walkHouse } from '../layout/routes.js';

// Filter locally so the caller only needs the relevant shapes and finishes.
export function lookup(catalog,query) {
  if (query===undefined) return catalog;
  if (typeof query!=='string' || !query.trim()) throw Error('Give a model name, category or keyword.');
  const q=query.toLowerCase().trim();
  const {library,items,finishes}=catalog;
  const exact=[...Object.keys(items),...Object.keys(library),...finishes].some(id=>id.toLowerCase()===q);
  const match=([id,item])=>exact ? id.toLowerCase()===q :
    [id,item.name,item.group,item.category,item.kind,item.description,...(item.styles??[])].join(' ').toLowerCase().includes(q);
  const filter=source=>Object.fromEntries(Object.entries(source).filter(match));
  const result={items:filter(items),library:filter(library),finishes:finishes.filter(id=>match([id,{}]))};
  return {matches:Object.keys(result.items).length+Object.keys(result.library).length+result.finishes.length,...result};
}

export function brief({ok,errors,warnings,defaults,evidence}) {
  return {ok,counts:{errors:errors.length,warnings:warnings.length,defaults:defaults.length,evidence:evidence.length},
    errors:errors.slice(0,8),warnings:warnings.slice(0,8)};
}

// Inspect the package that the user will drop. No modifications to tours or settings.
export function inspectHouse(data,clean=false){
  const {format,schemaVersion,id,name,revision,model,groups,assets,views}=data;
  const walk=walkHouse(data);
  const walker=makeWalker(data,true);
  const stops=data.tour.map(({title,at})=>({title,clear:walker.free(...at)}));
  const embedded={assets:Object.keys(assets).length,views:views.length};
  const ok=walk.ok && stops.every(s=>s.clear) && (!clean || (!embedded.assets && !embedded.views));
  return {ok,format,schemaVersion,id,name,revision,embedded,levels:model.levels.map(l=>l.id),
    groups:groups.length,parts:groups.reduce((sum,g)=>sum+g.parts.length,0),stops,walk};
}
