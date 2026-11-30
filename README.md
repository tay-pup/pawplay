<p align="center">
  <img src="images/banner.png" alt="Pawplay: record and replay your coding" width="860">
</p>

<p align="center">
  <b>Hit record. Code. Play it back at 250x.</b><br>
  Pawplay records everything you type in VS Code and replays it at any speed, ready for your coding videos. Or point it at finished code and watch it get typed out like a real person wrote it.
</p>

<p align="center">
  <a href="#record-and-replay">Record &amp; replay</a> ·
  <a href="#auto-replay">Auto-replay</a> ·
  <a href="#controls">Controls</a> ·
  <a href="#settings">Settings</a> ·
  <a href="#faq">FAQ</a>
</p>

---

## Two ways to make a coding video

**Record & replay.** Click record, code like normal, then stop. Pawplay saves every keystroke, backspace, cursor jump and file switch. Play it back from 1x to 250x and screen-record the result. Hours of work become a tight 60-second timelapse.

**Auto-replay.** Already finished the code? Pick a file and Pawplay types it out from scratch, the way a person would. It doesn't go top to bottom like a robot. It:

- writes the main function first, then goes back to add the helpers it calls
- adds `using` / `import` lines at the top only as it needs them
- sketches a block's `{ }` first and then fills it in
- makes the odd typo and backspaces it
- forgets a `;`, notices a moment later and jumps back to fix it
- types the first few letters of a long name and "accepts the autocomplete"
- has auto-closing brackets and auto-indent, just like the real editor

The final result is always **exactly** your original file, character for character.

## Install

1. Open **Extensions** in VS Code (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>X</kbd>).
2. Search for **Pawplay** and click **Install**.
3. Click **Pawplay** in the status bar (bottom left).

<a id="record-and-replay"></a>
## Record & replay

1. Click **Pawplay → Start recording** in the status bar, or press <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd>. A red **● Rec** timer appears.
2. Code as usual, across as many files as you like.
3. Click the red **● Rec** button to stop. The recording is saved automatically.
4. Click **Replay now**, pick a speed, and start your screen recorder during the 3-second countdown.

Replays happen in **fresh copies** of your files, in a temporary folder. Your real files are never touched.

Long breaks in a recording (getting a coffee, reading docs) are shortened automatically, so the replay never stalls. You can change or switch this off with `pawplay.maxPauseMs`.

**Replay a recording…** lists everything you've recorded, newest first. From that list you can save a copy (to share or keep with a project), delete it, or open a `.pawplay.json` file someone sent you.

<a id="auto-replay"></a>
## Auto-replay

- Right-click in a file, or on files in the Explorer, and choose **Pawplay: Auto-Replay (Fake Typing)**. Select several files to have them typed one after another.
- Or click **Pawplay → Auto-replay this file**.

Every run is a little different. Tune the typist in settings: typing speed, how often they make typos, how much they hop around, and how much they use autocomplete.

<a id="controls"></a>
## Controls while playing

| Control | How |
| --- | --- |
| Pause / resume | Click the ⏸ timer in the status bar, or <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Space</kbd> |
| Change speed live | Click the speed (e.g. **10x**), or <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>→</kbd> / <kbd>←</kbd> |
| Stop | <kbd>Esc</kbd>, or the ⏹ button |

Speeds: **1x, 2x, 3x, 5x, 10x, 25x, 50x, 100x, 250x**, or any custom speed from 0.25x to 250x.

If you type in the replay file while it plays, Pawplay stops cleanly instead of making a mess.

<a id="settings"></a>
## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `pawplay.askSpeedBeforeReplay` | on | Ask for a speed every time |
| `pawplay.defaultSpeed` | `1` | Speed when not asking |
| `pawplay.countdownSeconds` | `3` | Countdown before playback (time to start OBS) |
| `pawplay.maxPauseMs` | `1500` | Shorten long pauses in recordings (`0` keeps them) |
| `pawplay.recordingsFolder` | default | Where recordings are saved |
| `pawplay.showStatusBar` | on | Show the status bar button |
| `pawplay.auto.wordsPerMinute` | `75` | Fake typist's speed at 1x |
| `pawplay.auto.typos` | `0.04` | Chance of a typo per word |
| `pawplay.auto.fixMistakes` | `0.12` | Chance of a forgotten `;` that gets fixed |
| `pawplay.auto.autocomplete` | `0.7` | How often long names get autocompleted |
| `pawplay.auto.hopAround` | `0.35` | How much it jumps around (`0` = top to bottom) |
| `pawplay.auto.randomSeed` | on | A different run every time |

<a id="faq"></a>
## FAQ

**Does it record anything outside VS Code?**
No. It only records edits and cursor moves in files open in VS Code, and only while the red **● Rec** button is showing. Recordings are stored locally.

**Can I make the editor look cleaner for videos?**
Yes. Try Zen Mode (<kbd>Ctrl</kbd>+<kbd>K</kbd> <kbd>Z</kbd>), hide the minimap, and turn up the font size before you replay.

**Which languages does auto-replay work with?**
All of them. It understands brace languages (C#, Java, JS/TS, C/C++, Go, Rust…) and indentation languages (Python, YAML), and anything else gets typed sensibly too.

**What's in a recording file?**
Plain JSON: the starting text of each file you touched, plus a timeline of edits and cursor moves. Don't share recordings of files containing secrets.

## Also by tay_pup

**[Pawmark](https://marketplace.visualstudio.com/items?itemName=tay-pup.pawmark)**: live Markdown notes inside VS Code.

Found a bug or have an idea? [Open an issue](https://github.com/tay-pup/pawplay/issues).
