// Villa layout. One character = one cell (S metres square).
//  #  wall          .  floor         D  door (open/close)     E  front door (exit)
//  W  wardrobe      T  table         v  fragile vase (loud!)  x  creaky floorboard
//  l  chandelier    K  possible key  P  player start          L  lady start
export const S = 2.6;   // cell size (m)
export const H = 3.2;   // wall height (m)

export const MAP = [
  '#########################',
  '#K....#.......#........K#',
  '#..l..#...v...#....l....#',
  '#..W..D...l...D....x....#',
  '#.....#...T.K.#.........#',
  '##D######D#########D#####',
  '#K..x....l.......l....#.#',
  '#.....................D.#',
  '#..v..#####D#####..x..#W#',
  '#..l..#.........#..K..###',
  '###D###.........###D#####',
  '#.....#....P....#.......#',
  '#..W..D....l....D...v...#',
  '#..l..#..T......#...l...#',
  '#..x..#####.#####...K...#',
  '#.....D....x....#.......#',
  '#L....#....l....D...W...#',
  '#############E###########',
];
