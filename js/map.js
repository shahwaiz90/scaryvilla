// The mansion, one floor per grid. One character = one cell (S metres square).
//
//  #  wall           .  floor          D  door (open / close)     E  front door (exit)
//  W  wardrobe       O  built-in closet (both hide you)
//  T  table                  l  chandelier              K  possible key spot
//  P  player start (on the jetty)   F  start inside the foyer (story checkpoints)   L  lady start
//
// Outside (ground floor only; the upper floor has blank ' ' cells there, which count as solid):
//  ,  lawn            :  gravel drive        s  beach sand      =  the jetty
//  %  the sea (you can't swim)              J  jungle (too thick to get through)
//  |  iron fence (you can see through it)    G  the gate (open)
//  H  hedge           Z  foot of a corner tower (solid)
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
// The crypt (third grid) lies under the graveyard and the house, reached only through secret passages.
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
      '#..b.#.......#O....#....v.....#',
      '##D######D######D#######D######',
      '#...x...a......c......a..b....#',
      '#....l.........g.........l....#',
      '#..v........h.x...j.....x.....#',
      '###D########D#######D######D###',
      '#b....#...........#..w..#O...K#',
      '#..l..D.....l.....D..l..#.....#',
      '#.w..v#..T.....T..#...g.D...W.#',
      '#..x..#####D#####.#..b..#.....#',
      '#K...O#...........#.....#..r..#',
      '###D###...x^^^....####D#####D##',
      '#.b...#..l.^^^.a..#...l....b..#',
      '#..l.^#.g..^^^....#.p.......K^#',
      '#.W..^#...........D........W.^#',
      '#.x...#..c..F..v..#...........#',
      '#.....D...........#..g.....r..#',
      '############E##################',
      'H,,Z,,,,,,,:::,,,,,,,,,,,,,Z,,H',
      'H,,,,,,,,,,:::,,,,,,,,,,,,,,,,H',
      'H,,,,,,,,:::::::,,,,,,,,,,,,,,H',
      'H,,,,,,,,:::::::,,,,,,,,,,,,,,H',
      'H,,,,,,,,:::::::,,,,,,,,,,,,,,H',
      'H,,,,,,,,,,:::,,,,,,,,,,,,,,,,H',
      'H,,,,,,,,,,:::,,,,,,,,,,,,,,,,H',
      '|||||||||||GGG|||||||||||||||||',
      'JJsssssssssssssssssssssssssssJJ',
      'JJJsssssssssssssssssssssssssJJJ',
      'JJJsssssssssssssssssssssssssJJJ',
      '%%%%ssssssss=ssssssssssssss%%%%',
      '%%%%%sssss%%=%%%sssssss%%%%%%%%',
      '%%%%%%%%%%%%=%%%%%%%%%%%%%%%%%%',
      '%%%%%%%%%%%%=%%%%%%%%%%%%%%%%%%',
      '%%%%%%%%%%%%P%%%%%%%%%%%%%%%%%%',
      '%%%%%%%%%%%%=%%%%%%%%%%%%%%%%%%',
      '%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%',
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
      '#..m......#....#O.....#.x.....#',
      '#####D############D#######D####',
      '#....a.....h.....x....a....j..#',
      '#...l..........b.........l....#',
      '#......g.......x.........w....#',
      '###D########D########D#########',
      '#q...K#...........#.....#....K#',
      '#..l..D.a...l...a.D..l..#..l..#',
      '#.m..q#O..........#...h.D..w..#',
      '#..q..######D######.....#.....#',
      '#.....#...........#..b..#.....#',
      '###D###....ooo....####D########',
      '#..l..#....ooo....#...l...q...#',
      '#.W..o#....ooo....#.....m....o#',
      '#....o#...........#.q........o#',
      '#.x...#..a.....a..#....W......#',
      '#..K..#...........#.Oh.....K..#',
      '###############################',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
    ],
  },
  {
    name: 'Crypt',
    rows: [
      '                               ',
      '                 ###########   ',
      '                 #.........#   ',
      '                 #.......K.#   ',
      '                 #.........#   ',
      '                 #........O#   ',
      '                 #.b.......#   ',
      '               ###.........#   ',
      '               #.....#######   ',
      '     #######   #.#####         ',
      '     #.....#   #.#             ',
      '     #....O#####.#             ',
      '     #.m.........#             ',
      '     #...q.#####.#             ',
      '     #.....#   #.#             ',
      '     #######   #x#             ',
      '               #.#             ',
      '               #.#             ',
      '               #.#             ',
      '               #x#             ',
      '               #.#             ',
      '               #.#             ',
      '            ####.###           ',
      '            #......#           ',
      '            #O.....#           ',
      '            #....g.#    ###### ',
      '            #......######....# ',
      '            #........x.......# ',
      '            #......######....# ',
      '            #.K....#    ###### ',
      '            #......#           ',
      '            ##..w..#           ',
      '             #.w...#           ',
      '             #...w.#           ',
      '             #.w...#           ',
      '             #######           ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
      '                               ',
    ],
  },
];

// Room names for hints and the mini map: [floor, firstRow, lastRow, firstCol, lastCol, name]
export const ROOMS = [
  [0, 1, 5, 1, 4, 'west bedroom'], [0, 1, 5, 6, 12, 'music room'], [0, 1, 5, 14, 18, 'study'], [0, 1, 5, 20, 29, 'library'],
  [0, 7, 9, 1, 29, 'main hall'],
  [0, 11, 15, 1, 5, 'kitchen'], [0, 11, 13, 7, 17, 'dining room'], [0, 11, 15, 19, 23, 'bathroom'], [0, 11, 15, 25, 29, 'east bedroom'],
  [0, 14, 21, 7, 17, 'foyer'], [0, 17, 21, 1, 5, 'pantry'], [0, 17, 21, 19, 29, 'nursery'],
  [1, 1, 5, 1, 9, 'master bedroom'], [1, 1, 5, 11, 14, 'master bathroom'], [1, 1, 5, 16, 21, 'guest room'], [1, 1, 5, 23, 29, 'attic'],
  [1, 7, 9, 1, 29, 'upstairs corridor'],
  [1, 11, 15, 1, 5, 'upstairs nursery'], [1, 11, 13, 7, 17, 'gallery'], [1, 11, 15, 19, 23, 'sewing room'], [1, 11, 15, 25, 29, 'chapel'],
  [1, 14, 21, 7, 17, 'balcony over the foyer'],
  [2, 2, 8, 16, 26, 'crypt chapel'], [2, 9, 22, 16, 16, 'tunnel'], [2, 10, 14, 6, 15, "Lily's tomb"], [2, 31, 34, 13, 18, 'flooded cistern'], [2, 23, 30, 13, 18, 'ossuary'], [2, 27, 27, 19, 24, 'catacombs'], [2, 26, 28, 25, 28, 'mausoleum vault'],
  [0, 25, 29, 18, 29, 'graveyard'], [0, 23, 29, 1, 29, 'front lawn'], [0, 30, 30, 0, 30, 'front gate'], [0, 33, 40, 12, 12, 'jetty'], [0, 31, 40, 0, 30, 'beach'], [1, 17, 21, 1, 5, "servants' quarters"], [1, 17, 21, 19, 29, 'playroom'],
];

// The safe room: close its door from the inside and it bolts. She can't get in.
export const SAFE_ROOM = { door: [1, 13, 24], room: 'chapel' };
