<p align="center">
  <img src="images/banner.png" alt="Pawplay: record and replay your coding" width="860">
</p>

<p align="center">
  <b>Hit record. Code. Play it back at 250x.</b><br>
  Pawplay records everything you type in VS Code and replays it at any speed, ready for your coding videos. Or point it at finished code and watch it get typed out like a real person wrote it.
</p>

<p align="center">
  <a href="#the-player">Player</a> ·
  <a href="#videos-for-tiktok-shorts-and-youtube">Videos</a> ·
  <a href="#faq">FAQ</a>
</p>

---

## Everything in one sidebar

Click the **play-paw** icon in the Activity Bar.

<img src="images/sidebar.png" alt="The Pawplay sidebar" width="300" align="right">

**Record.** One big button. Code like normal, then **Save**.
- **Pause** whenever you like. Whatever you do while paused is skipped, so you only keep the good parts.
- Record **all files**, **just this file**, or only the files you **choose**.

**Auto-type.** Already finished the code? Pawplay types it out like a person would. It:
- writes `Main` first, then jumps back to add the helpers it calls
- adds `using` / `import` lines only when it needs them
- sketches `{ }` first and then fills it in
- makes the odd typo and backspaces it
- forgets a `;` and goes back to fix it
- "accepts autocomplete" on long names

Type out a **whole file**, several files, or just a **selection** (perfect for showing one method being added to an existing file). Pick a **typing style** (Careful, Natural, Messy, Fast) or fine-tune it in Settings. The end result is always **exactly** your code.

**Recordings.** Everything you record or auto-type is saved. Click one to open it, or hover to export, rename or delete it.

<br clear="right">

## The player

<img src="images/player.png" alt="The Pawplay player" width="860">

- **Timeline:** drag anywhere, or play at 0.5x–250x. <kbd>Space</kbd> plays/pauses, <kbd>←</kbd>/<kbd>→</kbd> skip.
- **Clip:** **Start here** / **End here** (or <kbd>I</kbd> / <kbd>O</kbd>) to export just one part.
- **Look:** six themes, **16:9** or **9:16 vertical**, **floating window** or **full editor** layout, text size, line numbers and an optional big **title**.
- Real syntax colours for C#, JavaScript/TypeScript, Python, Java, C/C++, Go, Rust, PHP, Ruby, Lua, SQL, JSON, CSS, HTML, shell and more.
- **Markdown is shown formatted** (headings, bold, checkboxes, tables, code blocks), like a live preview.

## Videos for TikTok, Shorts and YouTube

<img src="images/vertical.png" alt="Three vertical videos made with Pawplay" width="760">

Click **Export** and choose:

| | |
| --- | --- |
| **Video** | **MP4**, which plays everywhere (phones, Windows, Mac, every editor and app) |
| **GIF** | For READMEs and Discord |
| **Recording** | A `.pawplay` file anyone with Pawplay can open and replay |

Quality **480p–1440p**, **30 or 60 fps**, any speed, whole recording or just your clip. Videos are drawn frame by frame, so they're perfectly smooth. Every export carries a small "made with Pawplay" badge.

Exports go straight into **Videos/Pawplay** in your home folder (change it in Settings, or turn on "ask every time"). **My videos** at the bottom of the sidebar opens that folder.

If your VS Code can't encode MP4 itself, Pawplay uses its own built-in MP4 encoder automatically. It's a bit slower, but you still get a normal MP4.

## Settings

Click **Settings** at the bottom of the sidebar (or the gear in the player) for everything in one place, with live previews: video look, exporting, typing style, recording and playback.

<img src="images/settings.png" alt="Pawplay settings" width="760">

## Prefer a real editor tab?

In **Settings → Playback**, choose **Editor tab** to have recordings typed into a copy of the file in VS Code itself. While it plays: <kbd>Esc</kbd> stops, <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Space</kbd> pauses, <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>→</kbd>/<kbd>←</kbd> changes speed. Your real files are never touched.

<a id="settings"></a>
Shortcut: <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> starts and stops recording from anywhere.

<a id="faq"></a>
## FAQ

**Does it record anything outside VS Code?**
No. It only records edits and cursor moves in files open in VS Code, and only while the red **● Rec** button is showing. Recordings are stored locally.

**Can I get WebM instead of MP4?**
Yes: Settings → Exporting → Video file type. WebM files are smaller, but not every player opens them.

**Which languages does auto-replay work with?**
All of them. It understands brace languages (C#, Java, JS/TS, C/C++, Go, Rust…) and indentation languages (Python, YAML), and anything else gets typed sensibly too.

**What's in a recording file?**
Plain JSON: the starting text of each file you touched, plus a timeline of edits and cursor moves. Don't share recordings of files containing secrets.

## Also by tay_pup

**[Pawmark](https://marketplace.visualstudio.com/items?itemName=tay-pup.pawmark)**: live Markdown notes inside VS Code.

Found a bug or have an idea? [Open an issue](https://github.com/tay-pup/pawplay/issues).
