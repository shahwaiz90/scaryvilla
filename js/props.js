// Furniture and hidden horrors from Sketchfab (all CC Attribution, credited in the README and on the start screen).
// Models live in assets/models/ (textures shrunk to 1024px WebP, meshes meshopt-compressed).
//
// box: the size [width, height, depth] in metres the model is scaled to fit (its front faces +z after `yaw`)
// collide: blocks the player (registers a footprint in its cell)
export const PROP_MODELS = {
  couch:      { box: [2.0, 1.1, 0.9],  collide: true },
  chair:      { box: [0.55, 1.1, 0.55] },
  armchair:   { box: [0.9, 1.15, 0.9], collide: true },
  candelabra: { box: [0.4, 0.55, 0.4] },
  clock:      { box: [0.62, 2.25, 0.5] },
  doll:       { box: [0.5, 0.6, 0.5] },
  rocker:     { box: [0.7, 1.15, 1.05], collide: true, rocks: true },
  chandelier: { box: [1.7, 1.7, 1.7] },
  fireplace:  { box: [1.8, 1.5, 0.6],  collide: true },
  bed:        { box: [1.3, 1.2, 2.2],  collide: true },
  skeleton:   { box: [0.8, 1.3, 1.0] },
  body:       { box: [1.0, 0.45, 2.0], collide: true, yaw: Math.PI / 2 },
  corpse:     { box: [1.0, 0.45, 1.9], collide: true },
  coffin:     { box: [2.0, 0.7, 2.2],  collide: true, yaw: Math.PI / 2 },   // a pair of open coffins
  mirror:     { box: [1.0, 1.4, 0.12] },
  horse:      { box: [0.45, 0.95, 1.0], collide: true, rocks: true, yaw: Math.PI / 2 },
  deer:       { box: [1.0, 1.0, 0.7] },
  bust:       { box: [0.4, 0.7, 0.4],  pedestal: 1.0, collide: true },
  dressform:  { box: [0.45, 1.65, 0.45], collide: true, creeps: true },
  wheelchair: { box: [0.75, 1.0, 1.0], collide: true },
  globe:      { box: [0.6, 1.1, 0.6],  collide: true },
  bathtub:    { box: [1.8, 0.75, 0.95], collide: true },
};

export const PROP_CREDITS = [
  ['Victorian Couch', 'kbangart'], ['Baroque Chair', 'tiiatuulia'], ['Vintage Wooden Armchair', 'RenendStudio'],
  ['Candelabra', 'bitgem'], ['Grandfather Clock', 'Wevensson'], ['CREEPY DOLL', 'rukh3d'], ['Rocking Chair', 'Lightningx'],
  ['Chandelier lowpoly', 'Vyacheslav_SD'], ['Fireplace Low-poly', 'MaX3Dd'], ['Old Bed', 'asin10009'],
  ['Sitting Skeleton Anim', 'aamoreland87'], ['Low Poly Dead Body Covered', '.arthur'], ['Corpse', 'tamaldequezo'],
  ['Coffin', 'bloodtea'], ['Fancy Mirror', 'smaugthedeceiver'], ['Rocking Horse', 'mervemacit'],
  ['Laughing Deer Trophy', 'zekaarts'], ['Lady Bust - Benlliure', 'mookan'], ['Vintage Dress Form', 'RenendStudio'],
  ['Vintage Wheelchair', 'IZaRTaX'], ['Globe', 'padmadev20051'], ['Bloody Bathtub - Game Ready', 'AllanJayBranscombe'],
];

// [model, floor, row, col, options]
//   wall: true      hang on the wall it backs onto, `y` = height of the bottom edge
//   table: true     stand on the table in this cell
//   side: 'n'|'e'|'w'|'s'  a chair at that side of the table in this cell, facing it
//   front: metres   push out from the wall (e.g. to sit in front of a couch)
//   inside: { model, box, yaw, y }   another model placed inside this one (a body in the bath)
export const PROPS = [
  // ---------------- ground floor
  ['couch', 0, 1, 22], ['skeleton', 0, 1, 22, { front: 0.32, scare: true }],    // the library: someone never got up
  ['fireplace', 0, 1, 25], ['deer', 0, 1, 25, { wall: true, y: 1.75 }],
  ['globe', 0, 1, 17], ['armchair', 0, 5, 18],                                   // study
  ['armchair', 0, 1, 11],                                                        // music room
  ['bed', 0, 1, 2],                                                              // west bedroom
  ['mirror', 0, 7, 12, { wall: true, y: 0.8 }],                                  // main hall
  ['chair', 0, 13, 9, { side: 'n' }], ['chair', 0, 13, 9, { side: 'e' }], ['chair', 0, 13, 9, { side: 'w' }],
  ['chair', 0, 13, 15, { side: 'n' }], ['chair', 0, 13, 15, { side: 'e' }], ['chair', 0, 13, 15, { side: 'w' }],
  ['candelabra', 0, 13, 9, { table: true }], ['candelabra', 0, 13, 15, { table: true }],
  ['bathtub', 0, 13, 19, { inside: { model: 'corpse', box: [1.42, 0.36, 0.5], yaw: Math.PI / 2, y: 0.3 } }],   // someone is still in the bath
  ['bed', 0, 14, 25],                                                            // east bedroom
  ['corpse', 0, 21, 2],                                                          // pantry
  ['horse', 0, 20, 21], ['doll', 0, 21, 23], ['rocker', 0, 17, 25],             // nursery
  // ---------------- upper floor
  ['bed', 1, 1, 8], ['fireplace', 1, 5, 8], ['mirror', 1, 1, 3, { wall: true, y: 0.8 }],   // master bedroom
  ['body', 1, 4, 13],                                                            // master bathroom
  ['bed', 1, 1, 19], ['armchair', 1, 5, 20],                                     // guest room
  ['coffin', 1, 1, 26], ['corpse', 1, 5, 27],                                    // attic
  ['wheelchair', 1, 7, 14], ['mirror', 1, 9, 9, { wall: true, y: 0.8 }],         // corridor
  ['bust', 1, 11, 10], ['bust', 1, 11, 14],                                      // gallery
  ['dressform', 1, 11, 23],                                                      // sewing room
  ['horse', 1, 15, 2], ['doll', 1, 15, 4],                                       // upstairs nursery
  ['rocker', 1, 21, 1],                                                          // servants' quarters
  ['doll', 1, 21, 24], ['horse', 1, 20, 27],                                     // playroom
  ['couch', 1, 21, 12],                                                          // balcony over the stairs
];
