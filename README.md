<p align="center">
  <img src="images/banner.png" alt="Pawplay: record and replay your coding" width="860">
</p>

<p align="center">
  <b>Hit record. Code. Play it back at 250x.</b><br>
  Pawplay records everything you type in VS Code and replays it at any speed, ready for your coding videos. Or point it at finished code and watch it get typed out like a real person wrote it.
</p>

<p align="center">
  <a href="#the-player">Player</a> ·
  <a href="#live-view-show-what-the-code-does">Live view</a> ·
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

Type out a **whole file**, several files, a **whole folder**, or just a **selection** (perfect for showing one method being added to an existing file). Pick a **typing style** (Careful, Natural, Messy, Fast) or fine-tune it in Settings. The end result is always **exactly** your code.

**Type a whole folder.** Click the folder button (or right-click a folder in the Explorer → *Auto-type a whole folder*) and Pawplay types the entire project, file after file, with a **file explorer** in the video where each new file flashes in. It types in the order a person would (the page, then styles, then code; C/C++ headers before sources) and you get a checklist to untick anything. It skips what doesn't belong in a video: `node_modules`, `.git`, build output, lockfiles, images and other binaries, minified files, and anything private like `.env` files and keys.

**Recordings.** Everything you record or auto-type is saved. Click one to open it, or hover to export, rename or delete it.

<br clear="right">

## The player

<img src="images/player.png" alt="The Pawplay player" width="860">

- **Timeline:** drag anywhere, or play at 0.5x–250x. <kbd>Space</kbd> plays/pauses, <kbd>←</kbd>/<kbd>→</kbd> skip.
- **Clip:** **Start here** / **End here** (or <kbd>I</kbd> / <kbd>O</kbd>) to export just one part.
- **Tabs:** Look, Live view and Clip, all in the side panel.
- **Look:** six themes, **16:9** or **9:16 vertical**, **floating window** or **full editor** layout, text size, line numbers and an optional big **title**.
- Real syntax colours for C#, JavaScript/TypeScript, Python, Java, C/C++, Go, Rust, PHP, Ruby, Lua, SQL, JSON, CSS, HTML, shell and more.
- **Markdown is shown formatted** (headings, bold, checkboxes, tables, code blocks), like a live preview.

## Live view: show what the code does

<img src="images/live-videos.png" alt="Live view: a website building itself, and Python and C++ programs running" width="860">

Turn on **Live view** and Pawplay shows the result next to the code, in the player and in every video you export:

- **Browser** for HTML, CSS and JavaScript: the page builds itself as the code is typed, in a real browser frame. Linked stylesheets and scripts are picked up automatically, and the page's JavaScript really runs, so lists built in code, canvas drawings and live counters all show up in the video. The page runs sealed off from your files and the internet. Images show as placeholders.
- **Try the page:** pause, click **Try the page** in the Live view tab, and the real running page appears over the preview so you can click buttons and type into it. Press **Esc** or **Done trying** to go back.

- **Showcase ending:** once the code is typed, the page grows to fill the whole video and Pawplay **plays with it**: clicking buttons, pressing keys, typing into fields and dragging, with a pointer, click ripples and on-screen keys so viewers can follow. **Auto** clicks through whatever looks clickable; **My steps** plays a little script you write in the Live view tab:

  ```
  click #start
  click .cookie x10
  key ArrowUp x3
  type #name Hello!
  drag 20% 50% to 80% 50%
  wait 1.5
  ```

  Aim at a CSS selector (`.card@3` is the 4th match) or a spot on the page (`50% 40%`). In exported videos the page runs on a frame-perfect clock, so animations play at their real speed however long the video takes to render.
- **Terminal** for everything else: once the code is finished, a styled terminal "runs" it: the command is typed, the output prints, and inputs get typed in. It always plays at normal speed, even in a 250x video, so people can read it.

<img src="images/try-page.png" alt="Trying the real running page inside the Pawplay player" width="860">

**Run it for real** fills the terminal with your program's **actual output**. Pawplay runs your finished code with the tools on your PC and types in any answers you give it:

| Language | Needs |
| --- | --- |
| Python | Python |
| JavaScript / TypeScript | Node.js (TypeScript: Node 22+ or tsx) |
| C# | .NET SDK |
| C / C++ | gcc / g++ or clang |
| Java | Java 11+ |
| Go, Rust, Ruby, PHP, Lua | their usual toolchain |
| Bash / PowerShell | bash / pwsh |

Prefer to write it yourself? The terminal script is plain text: `$ ` starts a command, `{text}` is typed by the user, and everything else is output.

<img src="images/live.png" alt="The Live view tab in the Pawplay player" width="860">

## Videos for TikTok, Shorts and YouTube

<img src="images/vertical.png" alt="Three vertical videos made with Pawplay" width="760">

Click **Export** and choose:

| | |
| --- | --- |
| **Video** | **MP4**, which plays everywhere (phones, Windows, Mac, every editor and app) |
| **GIF** | For READMEs and Discord |
| **Recording** | A `.pawplay` file anyone with Pawplay can open and replay |

Quality **480p–1440p**, **30 or 60 fps**, any speed, whole recording or just your clip.

**Intro and end cards:** videos open with a title card (title, languages and files) and close with a "made with Pawplay" card that can show your handle. Both are on by default; switch them off or change the text in the export window or in Settings.

**Zoom & focus:** in the player's Look tab, pick **Gentle** or **Strong** and the camera smoothly zooms in on the line being typed, then eases back out when typing pauses. Made for vertical videos. Videos are drawn frame by frame, so they're perfectly smooth. Every export carries a small "made with Pawplay" badge.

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
