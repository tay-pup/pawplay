// Sound track editing: adding, splitting, trimming and moving clips
import assert from 'assert';
import { emptySound, addClip, splitClip, trimClip, moveClip, removeClip, clipDuration, clipEnd, hasSound } from '../media/audio.js';

const s = emptySound();
const a = addClip(s, 'song.mp3', 'Song', 60, 2);
assert.strictEqual(clipDuration(a), 60);
assert.strictEqual(clipEnd(a), 62);
assert(hasSound(s));

// split at 12 s into the video: left keeps 2..12, right plays the song from 10 s
const b = splitClip(s, a.id, 12);
assert(b);
assert.deepStrictEqual([a.start, a.in, a.out], [2, 0, 10]);
assert.deepStrictEqual([b.start, b.in, b.out], [12, 10, 60]);
assert.strictEqual(s.clips.indexOf(b), s.clips.indexOf(a) + 1, 'the right half sits next to the left');
assert.strictEqual(splitClip(s, a.id, 50), null, 'splitting outside the clip does nothing');

// trim the start of the right half: the audio stays put in the video
trimClip(s, b.id, 'start', 15);
assert.deepStrictEqual([b.start, b.in], [15, 13]);
trimClip(s, b.id, 'start', 0);
assert.deepStrictEqual([b.start, b.in], [2, 0], "can't trim before the file's start");
trimClip(s, b.id, 'end', 30);
assert.strictEqual(b.out, 28);
trimClip(s, b.id, 'end', 999);
assert.strictEqual(b.out, 60, "can't stretch past the file's end");

// fades shrink with the clip
b.fadeIn = 3; b.fadeOut = 5;
trimClip(s, b.id, 'end', 5);
assert(b.fadeIn + b.fadeOut <= clipDuration(b) + 1e-9);

// moving stays inside the video
moveClip(s, a.id, -4, 40);
assert.strictEqual(a.start, 0);
moveClip(s, a.id, 999, 40);
assert(a.start < 40);

removeClip(s, a.id);
removeClip(s, b.id);
assert(!hasSound(s));
console.log('audio ok: add, split, trim, fades, move and remove behave');
