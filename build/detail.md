# Place and finish the parts of a house

Use these examples in a short draft. Each item needs a unique `id` and a catalog `kind`. Use lowercase letters, digits and hyphens for IDs. Keep the same IDs when you edit a draft. Save the draft so you can change the component settings after you export the house.

## Place an item

Use feet for `size` in the order width, depth, height. The usual origin is the center of the footprint at floor height. The front faces `-y`. Positive `turn` angles go counterclockwise as seen from above. A turn of `90` faces `+x`. A turn of `-90` faces `-x`.

Choose one placement method per item. With `at`, use plan coordinates `[x,y,z]`. If you supply `room`, the builder adds the floor elevation to z. Without a room, z is absolute. The default z is zero. The room never changes x or y.

Use `room` alone for the center of the room's bounding rectangle. Add `side` to align the back of an item with a wall. Use `front` for minimum y, `back` for maximum y, `left` for minimum x and `right` for maximum x. The item faces into the room. Check the fit near openings. For angled walls and irregular rooms, use `at` and `turn`.

## Fit stairs and tall rooms

Use [the stacked example](./examples/stacked.json) for two flights. For one flight between rooms at z 0 and 10, try this entry in `stairs`.

```json
{
  "id":"rise","between":["hall","loft"],"at":[5,3],"dir":"+y","width":4,"risers":16,"tread":0.9,
  "void":[[3,2],[7,2],[7,16.5],[3,16.5]],
  "guards":{"left":{"kind":"wall","z":[9,12]},"right":{"kind":"rail"}}
}
```

The first riser is at y 3. The upper landing starts at y 16.5. Omit `void` for an automatic cut. To join adjoining holes, give one polygon in `void`. Remove the matching room holes. Include the full flight. End flush with the landing. Keep the polygon strictly inside both rooms.

Set guards on `front`, `right`, `back` or `left` in plan coordinates. Leave the landing side open. Use absolute heights `[bottom,top]` or `[bottom,topA,topB]` for a slope. A rail supplies a collision boundary. Model the visible railing separately. Check the vertical section and both walks.

For a two-story room, add `"doubleHeight":true,"ceilingHeight":18` to the room when the next floor is 10 feet higher. Declare the upper floor hole separately. Inspect the walls and ceiling from both levels.

## Fit openings

Use this counter opening in the level's `openings`. Omit `style`. The sill blocks walking. Give the rooms a separate route.

```json
{"id":"hatch","k":"opening","between":["kitchen","dining"],"wide":5,"sill":3.4,"head":6.6}
```

Use this garage face in `items`. The default `glazed` style has top windows.

```json
{"id":"overhead","kind":"garageDoor","style":"solid","at":[10,-0.5,0]}
```

## Attach one item to another

Put the parent first in `items`. An attached item inherits its parent's origin and turn. The builder applies `offset` along the parent's axes before it adds the child's turn. Include the support height in the offset. Change this offset if you change the parent's height.

```json
[
  {"id":"desk","kind":"table","at":[6,6],"turn":90,"size":[5,2,2.5]},
  {"id":"desk-light","kind":"lamp","attach":"desk","offset":[1.7,0,2.5],"size":[1,1,1.8]}
]
```

The lamp stands at `[6,7.7,2.5]` in this example. If you move the desk in the draft, the lamp moves with it.

## Fit a kitchen

Each unit width is in inches. This run uses 120 inches, or 10 feet. Put the units in order from left to right as you face the cabinets. Paste the item into `items` and use the ID of your kitchen room.

```json
{
  "id":"prep","kind":"kitchen","room":"kitchen","side":"back",
  "finish":"cabinet","counter":"granite","hardware":"brass","upper":true,
  "units":[
    {"kind":"drawers","width":18},
    {"kind":"sink","width":30},
    {"kind":"dishwasher","width":24},
    {"kind":"cabinet","width":18},
    {"kind":"range","width":30}
  ]
}
```

Use 1 to 64 units. Their total width overrides the first value in `size`. The default depth is 2 feet. The default counter height is 3 feet. Upper cabinets extend 4.25 feet above the counter. Split the run into separate items if a window interrupts the upper cabinets.

## Define a finish

Use a catalog finish or define a named surface at the top of the draft. Assign the new name to a supported field such as `finish`, `counter` or `wallMaterial`.

```json
{
  "surfaces":{
    "celadon":{"color":"#92a891","roughness":0.55,"metalness":0,"opacity":1}
  }
}
```

Use values from 0 to 1. Higher roughness softens reflections. Lower opacity increases transparency. All V001 viewers receive the RGB color. The builder and its portable viewer also use the three optional numeric settings. Keep scripts and shader source out of the file.

## Build a custom object

Each part gives an operation, a finish and its arguments in local coordinates. The builder applies the item's position and turn to the parts and the collision blocks. Each block gives increasing x, y and z ranges. Set `movable` to `true` to hide the object and disable its blocks when the viewer hides furniture.

```json
{
  "id":"pedestal","kind":"custom","at":[3,4],"movable":true,
  "parts":[
    ["box","walnut",[[-0.6,0.6],[-0.6,0.6],[0,0.2]]],
    ["post","brass",[0,0,[0.2,2.6],0.17]],
    ["box","marble",[[-0.7,0.7],[-0.7,0.7],[2.6,2.75]]]
  ],
  "blocks":[[[-0.6,0.6],[-0.6,0.6],[0,2.75]]]
}
```

A custom item's `size` can affect wall placement. Change the part coordinates to resize the geometry.

## Light a closed room

In a custom item, use `ball` or `box` with `bulb` or `panelLight`. A post can glow without lighting the room. Put this fixed light below a nine-foot ceiling. Check a Final picture with furniture off.

```json
{"id":"utility-light","kind":"custom","room":"utility","at":[5,4,8.9],"parts":[["box","panelLight",[[-1,1],[-0.5,0.5],[-0.05,0]]]]}
```

## Import a mesh

Use `node Builder.mjs glb model.glb walnut` to get a custom item. Give it a unique ID and a position.

Open a short draft and drop a local `.glb` file on the builder. Use a static GLB 2.0 scene with one embedded binary buffer, uncompressed triangles and no external resources, extensions, skins or animation. The limits are 16 MiB per file, 2 MiB of JSON, 512 nodes, 64 levels of nodes, 512 parts and 100,000 triangles.

The importer applies node transforms and converts meters to feet with z up. It places the model origin at the walker's feet. Move the new item to the intended location. Replace `walnut` in each mesh part with the desired finish. Source textures and materials do not transfer. Add blocks for solid obstacles. Check the view from two angles and run both walks before export. The importer rounds positions to 0.0001 ft and normals to three decimals. Simplify the model below 4,000 triangles before you import it. A denser mesh gives an STD-E13 warning.

## Place a library model

Use `H.catalog("leather-sofa")` or `node Builder.mjs catalog leather-sofa` for one entry. A keyword such as `sofa` can return additional matches.

Choose a model key from [the furniture library](./library.json) and copy a style name exactly. Omit `style` to use the first style. Each entry lists the mounting surface, measured local bounds in feet for its default style and obstacles. Use these dimensions to plan clearances. Library models have a fixed size.

```json
{"id":"settee","kind":"library","model":"leather-sofa","style":"Sage","room":"parlor","side":"left"}
```

For precise placement, use `at` for the model's own origin or `attach` to place it relative to an earlier item. With automatic room placement, ceiling lights hang from the ceiling. Wall models that extend below their origin default to five feet above the floor. Supply `offset` to set their floor-relative height. [The Linden Parlor](./examples/parlor.json) shows a lamp attached to a table, hanging lights, curtains and a pair of vanity mirrors.

The house file carries the model and style names plus simpler shapes that other V001 viewers can draw. Those viewers may show different upholstery, lighting or details.
