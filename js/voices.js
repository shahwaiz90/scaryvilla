// The voices of the house: the dead of Ashgrove talking to each other in nearby rooms.
// Uses the browser's built-in speech (pitched down and slowed), shown with subtitles.

// ElevenLabs voices used by tools/gen-voices.mjs (premade voices; override with ELEVENLABS_VOICE_<SPEAKER>)
export const VOICE_IDS = {
  man: 'pNInz6obpgDQGcFmaJgB',      // Adam
  woman: '21m00Tcm4TlvDq8ikWAM',    // Rachel
  child: 'jBpfuIE2acCO8z3wKNLl',    // Gigi
  servant: '2EiwWnXFnvU5JabPnv8n',  // Clyde
  mother: 'ThT5KcBeYPX3keUQqHPh',   // Dorothy
};

// a stable file name for each spoken line
export function lineId(who, text) {
  let h = 0; for (const ch of who + '|' + text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `${who}-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28)}-${h.toString(36)}`;
}

const SPEAKERS = {
  man:     { label: 'a man',          pitch: 0.55, rate: 0.82, prefer: /male|daniel|fred|alex|george|arthur|rishi|aaron/i },
  woman:   { label: 'a woman',        pitch: 0.75, rate: 0.8,  prefer: /female|samantha|karen|moira|serena|tessa|victoria|kate|martha/i },
  child:   { label: 'a child',        pitch: 1.7,  rate: 0.9,  prefer: /female|samantha|karen|tessa|victoria/i },
  servant: { label: 'an old servant', pitch: 0.6,  rate: 0.78, prefer: /male|daniel|fred|george|arthur/i },
  mother:  { label: 'your mother',    pitch: 0.8,  rate: 0.76, prefer: /female|samantha|karen|moira|serena|kate|martha/i },
};

// Overheard conversations. {room} is replaced with the room she is in.
export const CHATTER = [
  [['man', 'Did you hear that?'], ['woman', 'Someone is in the house.']],
  [['servant', 'She\'s in the {room} again.'], ['woman', 'Hush. She\'ll hear you.']],
  [['woman', 'Is it the child?'], ['man', 'No. Someone older. Someone alive.']],
  [['child', 'Count with me…'], ['child', '…ninety-eight… ninety-nine…']],
  [['man', 'Who let them in?'], ['servant', 'The door locked itself. It always does.']],
  [['woman', 'Don\'t go upstairs.'], ['man', 'She can hear every step up there.']],
  [['servant', 'Mind the glass, sir.'], ['servant', 'The mistress hears the glass.']],
  [['child', 'Do you want to play?'], ['woman', 'Leave them be, darling.']],
  [['man', 'She\'s moving.'], ['woman', 'Which way?'], ['man', 'Toward the {room}.']],
  [['woman', 'Why won\'t they leave?'], ['servant', 'Nobody leaves. Not while she\'s looking.']],
];

// Short reactions to what you do
export const REACT = {
  noise: [['man', 'Footsteps…'], ['woman', 'Too loud. Far too loud.'], ['servant', 'She heard that.'], ['child', 'You\'re not very good at hiding.']],
  chase: [['woman', 'She\'s coming. Hide!'], ['man', 'Run. RUN!'], ['child', 'She found you!']],
  hide: [['child', 'Shhh… stay very still.'], ['woman', 'Don\'t breathe.'], ['child', 'This is my best hiding place too.']],
  lost: [['servant', 'She\'s gone. For now.'], ['woman', 'She\'ll come back. She always comes back.']],
};

// Memories that play in a room during a story chapter: [chapter, room, lines]
export const MEMORIES = [
  [1, 'library', [['servant', 'The mistress sits up all night now.'], ['servant', 'Singing to an empty room.']]],
  [1, 'foyer', [['mother', 'Is that you? You came home.']]],
  [2, 'study', [['mother', 'Lily loved to spin the globe. Round and round.']]],
  [2, 'upstairs nursery', [['mother', 'Lily? Is that you in there?'], ['mother', 'Come out now. I won\'t be cross.']]],
  [3, 'dining room', [['mother', 'Set another place.'], ['servant', 'Madam, there\'s no one to…'], ['mother', 'SET IT.']]],
  [3, 'master bedroom', [['man', 'Margaret, please. Come to bed.'], ['mother', 'Not until she\'s home.']]],
  [3, 'pantry', [['servant', 'Forty years I served this house.'], ['servant', 'I never heard a child cry like that.']]],
  [4, 'attic', [['man', 'Forgive me, Margaret.'], ['man', 'I couldn\'t tell you. I couldn\'t.']]],
  [4, 'chapel', [['mother', 'Give her back to me.'], ['mother', 'Give her BACK.']]],
  [5, 'playroom', [['child', 'Mummy? I can\'t open it.'], ['child', 'Mummy, it\'s dark in here.']]],
  [5, 'foyer', [['mother', 'Don\'t leave me. Not you too.']]],
];

export class Voices {
  constructor() {
    this.ok = typeof window !== 'undefined' && 'speechSynthesis' in window;
    this.enabled = true; this.busy = false; this.queue = []; this.voices = [];
    this.clips = new Set();      // recorded lines available in assets/voices/
    this.playClip = null;        // (url, where) => Promise, supplied by the game (3D audio)
    fetch('assets/voices/manifest.json').then(r => r.ok ? r.json() : []).then(ids => { this.clips = new Set(ids); }).catch(() => {});
    if (this.ok) {
      const load = () => { this.voices = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); };
      load(); speechSynthesis.onvoiceschanged = load;
    }
  }
  // call from a click/tap so mobile browsers allow speech later
  prime() { if (!this.ok) return; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { /* ignore */ } }
  voiceFor(who) {
    const sp = SPEAKERS[who] || SPEAKERS.man;
    return this.voices.find(v => sp.prefer.test(v.name)) || this.voices[0] || null;
  }
  // lines: [[who, text], ...]; opts: { volume 0..1, where: 'the dining room' | '', onLine(text, label) }
  say(lines, opts = {}) {
    if (!this.enabled || this.busy || (!this.ok && !this.clips.size)) return false;
    this.busy = true;
    const vol = Math.max(0.15, Math.min(1, opts.volume ?? 0.8));
    let i = 0;
    const next = () => {
      if (!this.enabled || i >= lines.length) { this.busy = false; opts.onDone && opts.onDone(); return; }
      const [who, text] = lines[i++], sp = SPEAKERS[who] || SPEAKERS.man;
      opts.onLine && opts.onLine(text, sp.label, opts.where || '');
      const id = lineId(who, text);
      if (this.clips.has(id) && this.playClip) {
        // a recorded line, played in 3D from the room it comes from
        this.playClip(`assets/voices/${id}.mp3`, opts, who).then(() => setTimeout(next, 350), () => setTimeout(next, 350));
        return;
      }
      if (!this.ok) { setTimeout(next, 1200 + text.length * 70); return; }
      const u = new SpeechSynthesisUtterance(text);
      const v = this.voiceFor(who); if (v) u.voice = v;
      u.pitch = sp.pitch; u.rate = sp.rate; u.volume = vol;
      let finished = false;
      const end = () => { if (finished) return; finished = true; setTimeout(next, 450); };
      u.onend = end; u.onerror = end;
      setTimeout(end, 1200 + text.length * 110);   // some browsers never fire onend
      try { speechSynthesis.speak(u); } catch { end(); }
    };
    next();
    return true;
  }
  cancel() { this.queue = []; this.busy = false; if (this.ok) try { speechSynthesis.cancel(); } catch { /* ignore */ } }
}
