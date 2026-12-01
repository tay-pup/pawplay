<p align="center">
  <img src="images/banner.png" alt="Pawplay: record and replay your coding" width="860">
</p>

<p align="center">
  <b>Hit record. Code. Play it back at 250x.</b><br>
  Pawplay records everything you type in VS Code and replays it at any speed, ready for your coding videos. Or point it at finished code and watch it get typed out like a real person wrote it.
</p>

<p align="center">
  <a href="#the-player">Player</a> ·
  <a href="#export">Export</a> ·
  <a href="#settings">Settings</a> ·
  <a href="#faq">FAQ</a>
</p>

---

## Everything in one sidebar

Click the **play-paw** icon in the Activity Bar. Recording, auto-typing, your recordings library and export settings all live there, along with a status bar showing record time or export progress.

<img src="images/sidebar.png" alt="The Pawplay sidebar" width="300" align="right">

**Record.** Hit **Start recording**, code like normal, and **Stop & save**. Pawplay captures every keystroke, backspace, cursor move and file switch.

- **Pause** whenever you like. Whatever you do while paused is skipped, so you only record the parts you want.
- **Choose what to record**: every file, only the file you're in, or only the files you pick.
- Turn cursor recording off if you only care about the typing.

**Auto-type.** Already finished the code? Pawplay types it out like a person would, not top to bottom like a robot. It:

- writes `Main` first, then jumps back to add the helpers it calls
- adds `using` / `import` lines only when it needs them
- sketches `{ }` first and then fills it in
- makes a typo now and then and backspaces it
- forgets a `;` and comes back to fix it
- "accepts autocomplete" on long names
- uses auto-closing brackets and auto-indent

Type out a **whole file**, several files, or just a **selection** (perfect for showing one method being written inside an existing file). Sliders tune the typing speed, typos, mistakes, autocomplete and how much it jumps around. The result always ends up **exactly** like your original code.

**Library.** Every recording and auto-type is saved, newest first. Click one to open it, or hover to export, rename or delete it.

<br clear="right">

## The player

Recordings open in their own tab, like a video editor for code.

<img src="images/player.png" alt="The Pawplay player" width="860">

- **Timeline:** drag to any moment, or play from 0.5x up to 250x. <kbd>Space</kbd> plays and pauses, and <kbd>←</kbd>/<kbd>→</kbd> skip.
- **Clips:** press **Set start** / **Set end** (or <kbd>I</kbd> / <kbd>O</kbd>) to keep just the part you want.
- **Look:** six themes (Match VS Code, Dark Modern, Shades of Purple, Light Modern, Pawplay Lagoon, Pawmark Pink), a window-on-a-backdrop or full-screen frame, font size, line numbers and an optional watermark.
- Real syntax colours for C#, JavaScript/TypeScript, Python, Java, C/C++, Go, Rust, PHP, Ruby, Lua, SQL, JSON, CSS, HTML, Markdown and shell, with file tabs as it switches between files.

## Export

Click **Export** in the player, or the export button on any recording in the sidebar.

| Format | Best for |
| --- | --- |
| **Video (WebM)** | YouTube, TikTok, video editors |
| **Video (MP4)** | When your VS Code supports it (Pawplay checks for you) |
| **GIF** | READMEs, Discord, quick shares |
| **.pawplay** | Sending the recording itself. Anyone with Pawplay can open it and replay it |

Choose **480p, 720p, 1080p or 1440p**, **30 or 60 fps**, the playback speed, and whether to export only your clip. Videos are rendered frame by frame, so they're perfectly smooth, often faster than real time, and look exactly like the player.

You can also open any `.pawplay` file straight from the Explorer, and it opens in the player.

<a id="controls"></a>
## Prefer a real editor tab?

Set **Open replays in → A real editor tab** (Playback section) to have recordings typed into a copy of the file in VS Code itself, with real IntelliSense popups and your own theme. While it plays:

| Control | How |
| --- | --- |
| Pause / resume | Click ⏸ in the status bar, or <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Space</kbd> |
| Change speed | Click the speed, or <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>→</kbd> / <kbd>←</kbd> |
| Stop | <kbd>Esc</kbd> |

Your real files are never touched: replays use temporary copies.

<a id="settings"></a>
## Settings

Everything in the sidebar is a normal VS Code setting too (search **Pawplay** in Settings). Shortcuts: <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> starts and stops recording from anywhere.

<a id="faq"></a>
## FAQ

**Does it record anything outside VS Code?**
No. It only records edits and cursor moves in files open in VS Code, and only while the red **● Rec** button is showing. Recordings are stored locally.

**Why WebM and not always MP4?**
VS Code's built-in browser engine can't always encode MP4. Pawplay offers MP4 when it can. WebM plays everywhere that matters (YouTube, Discord, browsers, VLC, most editors).

**Which languages does auto-replay work with?**
All of them. It understands brace languages (C#, Java, JS/TS, C/C++, Go, Rust…) and indentation languages (Python, YAML), and anything else gets typed sensibly too.

**What's in a recording file?**
Plain JSON: the starting text of each file you touched, plus a timeline of edits and cursor moves. Don't share recordings of files containing secrets.

## Also by tay_pup

**[Pawmark](https://marketplace.visualstudio.com/items?itemName=tay-pup.pawmark)**: live Markdown notes inside VS Code.

Found a bug or have an idea? [Open an issue](https://github.com/tay-pup/pawplay/issues).
