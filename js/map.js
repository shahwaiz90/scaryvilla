// Villa layout. One character = one cell (S metres square).
//  #  wall          .  floor         D  door (open/close)      E  front door (exit)
//  W  wardrobe      T  table         l  chandelier             K  possible key spot
//  P  player start  L  lady start
// Noise makers:
//  v  fragile vase (smashes, very loud)     x  creaky floorboard
//  b  bottles on the floor (kick = clatter) g  broken glass (crunches every step)
//  p  piano (play it, or bump it running)   r  gramophone (play it to lure her away!)
//  c  grandfather clock (chimes now and then)
export const S = 2.6;   // cell size (m)
export const H = 3.2;   // wall height (m)

export const MAP = [
  '###############################',
  '#K...#.......#.....#.........K#',
  '#.l..#..p....#..l..#....l..L..#',
  '#..W.D...l...D..b..D..........#',
  '#....#.....r.#..K..#..T....g..#',
  '#..b.#.......#.....#....v.....#',
  '##D######D######D#######D######',
  '#...x..........c.........b....#',
  '#....l.........g.........l....#',
  '#..v..........x.........x.....#',
  '###D########D#######D######D###',
  '#b....#...........#.....#....K#',
  '#..l..D.....l.....D..l..#.....#',
  '#....v#..T.....T..#...g.D...W.#',
  '#..x..#####D#####.#..b..#.....#',
  '#K....#...........#.....#..r..#',
  '###D###...x.......####D#####D##',
  '#.b...#.....l.....#...l....b..#',
  '#..l..#.....g.....#.p.......K.#',
  '#.W...D...........D........W..#',
  '#....x#..c..P..v..#...........#',
  '#.....#...........#..g.....r..#',
  '############E##################',
];
