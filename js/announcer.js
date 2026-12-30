// The announcer: what is called out, and when. The words are in snd/voices.wav, made by tools/make-voices.py.
const SIZES = [[12000, 'godlike', 'Godlike'], [6000, 'unreal', 'Unreal slide'], [2500, 'huge', 'Huge slide'], [1000, 'great', 'Great slide'], [300, 'nice', 'Nice slide']];
const STREAKS = { 3: ['spree', 'Drifting spree'], 5: ['rampage', 'Rampage'], 8: ['unstoppable', 'Unstoppable'], 12: ['legend', 'Legendary'] };
export const SMALLEST = 300;       // slides below this are not called out, and do not count for a streak

// `say(word, wait)` plays a word; with `wait` it lets the one before it finish.
export function createAnnouncer(say, clock = () => performance.now()) {
  let streak = 0, first = true, full = false, last = -1e9;
  const speak = (word, wait) => { last = clock(); say(word, wait); };
  return {
    begin() { streak = 0; first = true; full = false; },
    // The multiplier while sliding: ×5 is called once a slide.
    times(n) { if (n >= 5 && !full) { full = true; speak('combo'); } },
    // A slide has brought `v` points. Returns the words for the screen.
    slide(v) {
      full = false; if (v < SMALLEST) return ''; streak++; const [, word, text] = SIZES.find(([least]) => v >= least), run = STREAKS[streak] ?? (streak > 12 && (streak - 12) % 5 === 0 ? STREAKS[12] : null);
      if (run) speak(run[0]); else if (first && v < 2500) speak('first'); else if (word !== 'nice' || clock() - last > 5000) speak(word);        // small slides are not called out one after another
      first = false; return run ? `${run[1]}! ${streak} slides in a row` : text;
    },
    // In the derby arena: a streak of hits has brought `v` points, and a rival is wrecked.
    hits(v) { full = false; const word = v >= 12000 ? 'godlike' : v >= 6000 ? 'unreal' : v >= 2500 ? 'rampage' : ''; if (word) speak(word); return v >= SMALLEST ? 'Streak' : ''; },
    wreck() { speak('destroyed'); },
    // A near miss, `level` 1 to 3 for how close. Only when nothing else was called out lately.
    near(level) { if (clock() - last > 2500) speak(level > 1 ? 'close' : 'miss'); },
    // A crash ends the streak. `lost` is what the slide was worth.
    crash(lost) { if (lost >= 1000 || streak >= 3) speak('denied'); streak = 0; full = false; },
    record() { speak('record', true); },
  };
}
