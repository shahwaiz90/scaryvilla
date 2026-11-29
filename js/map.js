// The mansion, one floor per grid. One character = one cell (S metres square).
//
//  #  wall           .  floor          D  door (open / close)     E  front door (exit)
//  W  wardrobe       T  table          l  chandelier              K  possible key spot
//  P  player start   L  lady start
//  ^  stairs rising north (u south, { west, } east); a run of stair cells on the ground
//     floor must have 'o' (open stairwell) above it on the upper floor, a free cell below
//     its bottom step and a free landing beyond its top step upstairs.
//
// Things that make noise:
//  v  vase (smashes, very loud)            x  creaky floorboard
//  b  bottles (kicked unless you sneak)    g  broken glass (crunches)
//  p  piano (play it, or run into it)      c  grandfather clock (chimes now and then)
//  a  suit of armour (clangs if you brush past it)
//  h  wind chimes (duck under them: sneak) w  puddle (splashes)
//  q  squeaky toy                          j  telephone (rings! answer it fast)
//  r  gramophone  /  m  music box: play them to lure her away
export const S = 2.6;    // cell size (m)
export const H = 3.2;    // room height (m)
export const FH = 3.4;   // floor-to-floor height (m)

export const FLOORS = [
  {
    name: 'Ground floor',
    rows: [
      '###############################',
      '#K...#.......#.....#.........K#',
      '#.l..#..p....#..l..#....l.....#',
      '#..W.D...l...D..b..D..........#',
      '#....#...q.r.#..K..#..T....g..#',
      '#..b.#.......#.....#....v.....#',
      '##D######D######D#######D######',
      '#...x...a......c......a..b....#',
      '#....l.........g.........l....#',
      '#..v........h.x...j.....x.....#',
      '###D########D#######D######D###',
      '#b....#...........#..w..#....K#',
      '#..l..D.....l.....D..l..#.....#',
      '#.w..v#..T.....T..#...g.D...W.#',
      '#..x..#####D#####.#..b..#.....#',
      '#K....#...........#.....#..r..#',
      '###D###...x^^^....####D#####D##',
      '#.b...#..l.^^^.a..#...l....b..#',
      '#..l.^#.g..^^^....#.p.......K^#',
      '#.W..^#...........D........W.^#',
      '#.x...#..c..P..v..#...........#',
      '#.....D...........#..g.....r..#',
      '############E##################',
    ],
  },
  {
    name: 'Upper floor',
    rows: [
      '###############################',
      '#K...L....#.w..#......#......K#',
      '#...l.....#.l..#...l..#.a...l.#',
      '#.T....W..D....D..W...D..g....#',
      '#....x....#.v..#.....b#....r..#',
      '#..m......#....#......#.x.....#',
      '#####D############D#######D####',
      '#....a.....h.....x....a....j..#',
      '#...l..........b.........l....#',
      '#......g.......x.........w....#',
      '###D########D########D#####D###',
      '#q...K#...........#.....#....K#',
      '#..l..D.a...l...a.D..l..#..l..#',
      '#.m..q#...........#...h.D..w..#',
      '#..q..######D######.....#.....#',
      '#.....#...........#..b..#.....#',
      '###D###....ooo....####D#####D##',
      '#..l..#....ooo....#...l...q...#',
      '#.W..o#....ooo....#.....m....o#',
      '#....o#...........#.q........o#',
      '#.x...#..a.....a..#....W......#',
      '#..K..#...........#..h.....K..#',
      '###############################',
    ],
  },
];
