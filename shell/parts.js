// Shared inspection hooks for tour diagnostics.
import * as assets from '../tour/shared/assets.js';
import * as budget from '../tour/metrics/budget.js';
import * as bvh from '../tour/lighting/bvh.js';
import * as catalogue from '../blueprint/catalogue.js';
import * as catalog from '../tour/shared/catalog.js';
import * as controls from '../tour/navigation/controls.js';
import * as files from '../tour/navigation/files.js';
import * as finishes from '../tour/lighting/finishes.js';
import * as framewindow from '../tour/metrics/frame-window.js';
import * as finishlist from '../tour/shared/finishlist.js';
import * as items from '../tour/navigation/items.js';
import * as kit from '../tour/shared/kit.js';
import * as move from '../tour/navigation/move.js';
import * as own from '../tour/navigation/own.js';
import * as rooms from '../tour/navigation/rooms.js';
import * as sound from '../tour/shared/sound.js';
import * as tracer from '../tour/lighting/tracer.js';

export const parts = { '/assets.js': assets, '/budget.js': budget, '/bvh.js': bvh, '/catalog.js': catalog, '/catalogue.js': catalogue, '/controls.js': controls, '/files.js': files, '/finishes.js': finishes, '/finishlist.js': finishlist, '/framewindow.js': framewindow, '/items.js': items, '/kit.js': kit, '/move.js': move, '/own.js': own, '/rooms.js': rooms, '/sound.js': sound, '/tracer.js': tracer };
