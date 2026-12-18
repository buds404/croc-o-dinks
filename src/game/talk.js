/**
 * Friendly swamp trash talk. Everything here is family-friendly on purpose.
 * The player picks from quick-chat lines; each opponent answers in its own voice.
 */

/** Quick-chat lines for the player. `vs` limits a line to one kind of opponent. */
export const PLAYER_LINES = [
  { text: 'See you later, alligator!', vs: 'gator' },
  { text: 'In a while, crocodile!', vs: 'croc' },
  { text: 'Kitchen’s closed, buddy!' },
  { text: 'Is that all you’ve got?' },
  { text: 'All bark, no bite!' },
  { text: 'Dink-credible!' },
  { text: 'Chomp chomp!' },
];

export function playerLines(opponentSpecies) {
  return PLAYER_LINES.filter((l) => !l.vs || l.vs === opponentSpecies).slice(0, 6);
}

/** What each character says: back to a taunt, after winning a point, after losing one. */
export const VOICES = {
  chompy: {
    reply: ['Ha! Love the energy!', 'Bring it on, pal!', 'Smile while you can!', 'Big talk for a small serve!'],
    won: ['Too quick for ya!', 'Woo! Chompy time!', 'Did you blink?'],
    lost: ['Okay, okay, nice one!', 'I’ll get you next time!'],
  },
  sal: {
    reply: ['Cute. Watch this drive.', 'Talk is cheap, my drives aren’t.', 'You’re gonna need a bigger paddle.', 'Save it for the replay.'],
    won: ['Feel that breeze? That was me.', 'Too hot to handle!', 'Snap!'],
    lost: ['Lucky bounce.', 'Hmph. Won’t happen twice.'],
  },
  gabby: {
    reply: ['Sweetie, I invented the dink.', 'Bless your heart.', 'Less talking, more dinking.', 'Cute. Now watch the kitchen line.'],
    won: ['Dinked ya!', 'Soft hands, sharp mind.', 'Mind the kitchen, hon.'],
    lost: ['Fine. Enjoy it while it lasts.', 'Noted. Adjusting.'],
  },
  boudreaux: {
    reply: ['Mm-hmm. Keep talkin’.', 'I’ve wrestled bigger fish.', 'Slow and steady, friend.', 'The Wall has heard it all.'],
    won: ['Nothin’ gets past the Wall.', 'Too slow? Never.', 'That’s a big gator move.'],
    lost: ['Well, I’ll be.', 'Huh. Didn’t see that one.'],
  },
  tatho: {
    reply: ['Hehe! You said a word!', 'My propeller says no.', 'I had a sandwich once. It was great.', 'Wait, which side am I on?'],
    won: ['Wheee! Did I do that?', 'Tatho magic!', 'Boing!'],
    lost: ['Oopsie daisy!', 'That was a warm-up. Probably.'],
  },
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function lineFor(characterId, mood) {
  const v = VOICES[characterId] || VOICES.chompy;
  return pick(v[mood] || v.reply);
}
