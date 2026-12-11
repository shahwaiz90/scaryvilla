// Story mode: "The Ashgrove Inheritance" (an original story).
//
// You come back to the house you grew up in. Twenty years ago your little sister Lily vanished here
// during a game of hide-and-seek, and the family left. Your mother never stopped looking for her,
// and she is still looking now.

export const CHAPTERS = {
  1: {
    title: 'Arrival',
    text: 'The solicitor said the house was yours now. Mother had died here, alone, and no one else would take it.\n\nTwenty years since you last saw this island. The night Lily disappeared, the night Father rowed you both away in the rain.\n\nThe boatman would not stay. He left you on the jetty and rowed off into the dark. Up the beach, the front doors of the house are standing open, as if someone is expecting you.',
  },
  2: {
    title: 'The Nursery',
    text: 'Mother kept the nursery locked for twenty years. The townspeople said she sat outside its door every night, singing.\n\nSomething in the house has noticed you. It moves when you aren\'t looking.',
  },
  3: {
    title: 'What the Walls Remember',
    text: 'Mother wrote everything down. Her diary was torn apart and scattered through the rooms she could no longer bear to enter.\n\nThe house remembers that night, too. It wants to show you.',
  },
  4: {
    title: 'The Chapel',
    text: 'Father never spoke of why he left. He wrote it down once, and hid it in the attic where Mother would never look.\n\nShe is hunting now. She thinks you are Lily, hiding from her.',
  },
  5: {
    title: 'Her Room',
    text: 'You know where Lily hid. You know why no one found her.\n\nThe chains on the front door have fallen away. You could simply leave.\n\nOr you could give your mother what she has been searching for.',
  },
};

// The story is a list of steps; each waits for something to happen.
//   note: read a document · item: pick something up · room: walk into a room · time: wait · end: an ending
//   inside: step through the front doors (they slam behind you)
export const STEPS = [
  { ch: 1, obj: 'Walk up to the house', until: { type: 'inside' } },
  { ch: 1, obj: 'Look around the foyer', until: { type: 'time', t: 7 } },
  { ch: 1, obj: 'Find the solicitor\'s letter in the library', until: { type: 'note', id: 'solicitor' } },
  { ch: 2, obj: 'Find the nursery key in the study', until: { type: 'item', id: 'nkey' } },
  { ch: 2, obj: 'Unlock the nursery upstairs', until: { type: 'room', room: 'upstairs nursery' } },
  { ch: 2, obj: 'Find Lily\'s drawing in the nursery', until: { type: 'note', id: 'drawing' } },
  { ch: 3, obj: 'Find Mother\'s diary pages', until: { type: 'notes', ids: ['diary1', 'diary2', 'diary3'] } },
  { ch: 4, obj: 'Search the attic', until: { type: 'note', id: 'father' } },
  { ch: 4, obj: 'Go to the chapel', until: { type: 'note', id: 'chapel' } },
  { ch: 5, obj: 'Find Lily\'s locket in the playroom', until: { type: 'item', id: 'locket' } },
  { ch: 5, obj: 'Lay the locket in the chapel\'s circle, or run for the front door', until: { type: 'end' } },
];

// Documents and objects, spawned when their chapter begins.
// where: [floor, row, col, dx, dz, y]   (y 0.86 = on a table)
export const ITEMS = [
  {
    id: 'solicitor', ch: 1, kind: 'note', where: [0, 4, 22, 0.6, 0.28, 0.86], title: 'Letter from Holloway & Pryce, Solicitors',
    text: 'Dear sir or madam,\n\nWe regret to inform you of the passing of your mother, Mrs. Margaret Ashgrove. As her only surviving child, Ashgrove House and its contents now pass to you.\n\nWe must add, in confidence, that the staff refused to stay on. Mrs. Ashgrove was found in the upstairs nursery. The door had been locked from the outside.\n\nThe nursery key was last seen in the study.\n\nYours faithfully,\nE. Holloway',
  },
  { id: 'nkey', ch: 2, kind: 'item', where: [0, 2, 17, 0, 0, 0.35], title: 'the nursery key', text: 'A small iron key with a faded pink ribbon.' },
  {
    id: 'drawing', ch: 2, kind: 'note', where: [1, 13, 3, 0, 0, 0.01], title: 'A child\'s drawing',
    text: 'Crayon on yellowed paper. A big house. A tall lady with long dark hair. A little girl inside a box with slats.\n\nIn careful, wobbly letters:\n\n"MY BEST HIDING PLACE. MUMMY WILL NEVER FIND ME. — LILY, 6"',
  },
  {
    id: 'diary1', ch: 3, kind: 'note', where: [1, 3, 2, -0.5, 0, 0.86], title: 'Mother\'s diary, page 1',
    text: '14th October.\n\nWe played hide-and-seek after supper, like always. Lily laughed and ran upstairs. I counted to one hundred.\n\nI have been counting ever since.\n\nThe police searched the grounds, the lake, the woods. They did not search the house properly. Edmund says I am not well. Edmund says I must stop singing at night.',
  },
  {
    id: 'diary2', ch: 3, kind: 'note', where: [0, 13, 9, 0.5, 0.2, 0.86], title: 'Mother\'s diary, page 2',
    text: 'I set her place at the table every evening. Edmund will not sit with us anymore.\n\nLast night I heard her. A tiny knocking, high up in the walls of the playroom. Tap. Tap. Tap. I called her name until my throat bled. The knocking stopped.\n\nEdmund says it is the pipes.',
  },
  {
    id: 'diary3', ch: 3, kind: 'note', where: [0, 19, 3, 0, 0, 0.01], title: 'Mother\'s diary, page 3',
    text: 'Edmund has gone. He would not look at me.\n\nI have locked the nursery so no one can take her things. I keep the key in the study, in the globe, where Lily liked to spin it.\n\nIf you are reading this, my darling: I am still looking. Come out now. Come out, wherever you are. I won\'t be cross.',
  },
  {
    id: 'father', ch: 4, kind: 'note', where: [1, 2, 26, 0, 0, 0.01], title: 'Father\'s letter, never sent',
    text: 'Margaret,\n\nI found her. The second night, while you slept. The old closet in the playroom: the latch had jammed from the outside. She must have pulled it shut behind her.\n\nI could not tell you. I could not bear what it would do to you. I told the police nothing. I told myself she would want to stay in the house she loved.\n\nI have hidden her locket in the chapel, under the candles. I am a coward. Forgive me.\n\nEdmund',
  },
  {
    id: 'chapel', ch: 4, kind: 'note', where: [1, 12, 28, 0, 0, 0.01], title: 'Scratched into the chapel floor',
    text: 'Someone has scratched words into the boards beside the circle, over and over, with something sharp.\n\n"SHE IS STILL IN THE PLAYROOM"\n"GIVE HER BACK TO HER MOTHER"\n"GIVE HER BACK"\n\nThe candles in the circle flicker, though there is no draught.',
  },
  { id: 'locket', ch: 5, kind: 'item', where: [1, 20, 20, 0, 0.4, 0.05], title: 'Lily\'s locket', text: 'A tiny gold locket. Inside: a photograph of your mother, smiling, holding a little girl on her knee.' },
];

export const ENDINGS = {
  rest: {
    title: 'Ending: Rest',
    text: 'You lay the locket in the circle. The candles flare white.\n\nShe stands at the edge of the light, and for a moment she is only your mother again, tired and thin, her hair grey. She kneels, picks up the locket, and holds it to her chest.\n\nSomewhere upstairs, very faintly, a little girl laughs.\n\nThe house is quiet now. For the first time in twenty years, nobody is looking for anyone.',
  },
  alone: {
    title: 'Ending: Alone',
    text: 'You pull the front doors open and run out into the rain, and you do not look back.\n\nBehind you, high in the nursery window, a pale figure presses her hands to the glass.\n\nShe is still counting. She will always be counting.',
  },
};
