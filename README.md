<p align="center">
  <img src="images/banner.png" alt="Pawplay: record and replay your coding" width="860">
</p>

<p align="center">
  <b>Hit record. Code. Play it back at 250x.</b><br>
  Pawplay records everything you type in VS Code and turns it into coding videos for TikTok, Shorts and YouTube. Or point it at finished code and watch it get typed out like a real person wrote it, with the result running live beside it.
</p>

<p align="center">
  <a href="#getting-started">Getting started</a> ·
  <a href="#record-your-coding">Record</a> ·
  <a href="#auto-type-finished-code">Auto-type</a> ·
  <a href="#the-player">Player</a> ·
  <a href="#live-view">Live view</a> ·
  <a href="#showcase-ending">Showcase</a> ·
  <a href="#sound">Sound</a> ·
  <a href="#start-and-end-cards">Cards</a> ·
  <a href="#exporting">Export</a> ·
  <a href="#faq">FAQ</a>
</p>

<p align="center">
  <img src="images/guide/showcase.gif" alt="Pawplay in VS Code: a cookie game gets typed out, then plays itself" width="860">
</p>

---

## Getting started

1. Install Pawplay, then click the **play-paw** icon in the Activity Bar.
2. Either press **Record** and code like normal, or use **Auto-type** to have your finished code typed out for you.
3. The **player** opens. Pick a look, then press **Export** for an MP4 ready to post.

Everything lives in that one sidebar: recording, auto-typing, your saved recordings, **Settings** and **My videos** (the folder your exports go to).

## Record your coding

<img src="images/guide/record.gif" alt="Recording a few lines in VS Code, then opening them in the player" width="860">

- Press **Record**, code as you normally would, then **Save**. The player opens with your recording.
- **Pause** whenever you like. Anything you do while paused is skipped, so you only keep the good parts.
- Record **all files**, **just this file**, or only the files you **choose**.
- A red **Rec** timer sits in the status bar while you record. <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> starts and stops from anywhere.

## Auto-type finished code

Already wrote the code? Pawplay types it out the way a person would. It:

- writes `Main` first, then jumps back to add the helpers it calls
- adds `using` / `import` lines only when it needs them
- sketches `{ }` first and then fills it in
- makes the odd typo and backspaces it, forgets a `;` and goes back to fix it
- "accepts autocomplete" on long names

The end result is always **exactly** your code. Pick a **typing style** (Careful, Natural, Messy, Fast) or fine-tune speed, typos and jumping around in Settings.

Type out **this file**, a **selection** (great for showing one function being added), **several files**, or a **whole folder**.

### A whole project at once

<img src="images/guide/autotype-folder.gif" alt="Auto-typing a whole project folder" width="860">

Click the **folder** button (or right-click a folder in the Explorer → **Auto-type a whole folder**). You get a checklist of the files, all ticked; untick anything you want to leave out.

<img src="images/guide/folder-checklist.png" alt="The checklist of files to type" width="760">

- Files are typed in the order a person would write them: the page, then its styles, then the code. C/C++ headers come before sources.
- A **file explorer** appears next to the code in the video, and each new file flashes in as it's written.
- Pawplay skips what doesn't belong in a video: `node_modules`, `.git`, build output, lockfiles, images and other binaries, and minified files. It **never** types anything private, such as `.env` files and keys.

## The player

<img src="images/guide/look.gif" alt="Changing themes, shape and zoom in the player" width="860">

The player has five tabs: **Look**, **Live view**, **Clip**, **Sound** and **Cards**.

- **Timeline:** drag anywhere, or play at 0.5x–250x. <kbd>Space</kbd> plays and pauses; <kbd>←</kbd> / <kbd>→</kbd> skip.
- **Look:**
  - Six themes, including "match my VS Code".
  - **16:9** or **9:16 vertical**, as a **floating window** or the **full editor**.
  - Text size, line numbers and an optional big title.
  - **Zoom & focus:** Gentle or Strong. The camera eases in on the line being typed, which is made for vertical videos.
- **Clip:** **Start here** / **End here** (or <kbd>I</kbd> / <kbd>O</kbd>) to export just one part.
- Real syntax colours for C#, JavaScript/TypeScript, Python, Java, C/C++, Go, Rust, PHP, Ruby, Lua, SQL, JSON, CSS, HTML, shell and more. **Markdown** is shown formatted, like a live preview.

## Live view

Show what the code **does**, right next to it, in the player and in every video.

<img src="images/guide/live-view.png" alt="The Live view tab with a showcase script" width="860">

**Browser** (HTML, CSS, JavaScript):
- The page builds itself as the code is typed. Linked stylesheets and scripts are picked up automatically, even from subfolders.
- The page's JavaScript really runs, so lists built in code, canvas games and animations all show up.
- The page runs sealed off from your files and the internet. Images show as placeholders.
- **Try the page:** pause, click **Try the page**, and click around the real running page. Press <kbd>Esc</kbd> to go back.

<img src="images/live-videos.png" alt="Live view: a website building itself, and Python and C++ programs running" width="860">

**Terminal** (everything else): once the code is finished, a styled terminal "runs" it. The command is typed, the output prints, and answers get typed in. It always plays at normal speed, even in a 250x video, so people can read it.

**Run it for real** fills the terminal with your program's **actual output**, using the tools on your PC:

| Language | Needs |
| --- | --- |
| Python | Python |
| JavaScript / TypeScript | Node.js (TypeScript: Node 22+ or tsx) |
| C# | .NET SDK |
| C / C++ | gcc / g++ or clang |
| Java | Java 11+ |
| Go, Rust, Ruby, PHP, Lua | their usual toolchain |
| Bash / PowerShell | bash / pwsh |

Colours and screen clears come through as well, so `Console.ForegroundColor`, ANSI colours and `Console.Clear()` look like they do in a real console.

Prefer to write it yourself? The terminal script is plain text: `$ ` starts a command, `{text}` is typed by the user, `\e[36m` changes colour, a line with just `\e[2J` clears the screen, and everything else is output.

## Showcase ending

<img src="images/guide/showcase-stats.png" alt="A cookie game playing itself at the end of the video" width="860">

Once the code is typed, the page grows to fill the whole video and Pawplay **plays with it**. It clicks, types, presses keys, drags and scrolls, with a visible pointer, click ripples and on-screen keys so viewers can follow along.

- **Auto** clicks through whatever looks clickable.
- **My steps** plays a short script you write in the Live view tab, one step per line:

| Step | What it does |
| --- | --- |
| `click #start` | Moves the pointer there and clicks. Add `x10` to click ten times |
| `click .card@3` | The 4th thing matching `.card` |
| `click 50% 40%` | A spot on the page |
| `click #k-7 fast` | Quick taps, for keypads and menus |
| `key ArrowUp x3` | Presses a key (`up`, `space`, `enter`… work too) |
| `type #name Hello!` | Clicks a field and types into it |
| `drag 20% 50% to 80% 50%` | Drags the mouse |
| `move 30% 60%` | Moves the pointer, which triggers hover effects |
| `scroll down` · `scroll 800` · `scroll #projects` · `scroll top` | Smooth scrolling; add seconds to set the speed: `scroll #about 1.5` |
| `wait 1.5` | Pauses (seconds) |

In exported videos the page runs on a frame-perfect clock, so animations, timers and games play at their real speed no matter how long the video takes to make.

## Sound

<img src="images/guide/sound.gif" alt="Adding a song and editing it on the sound timeline" width="860">

Give your video a sound track in the **Sound** tab:

- **Add audio files.** MP3, WAV, OGG and FLAC work everywhere.
- A timeline under the player shows the finished video, with markers for the start card, the code, the showcase and the end card.
- **Move** a clip by dragging it, and **cut** it by dragging its edges (it snaps to the markers).
- **Split** at the playhead (or press <kbd>S</kbd>), **duplicate**, **mute**, **delete**.
- Each clip has a **volume** and a **fade in / fade out**, and there's a **master volume**.
- **Preview** plays the mix. **Video speed** sets how fast the code plays in the export, so the timeline matches the video you'll get.

<img src="images/guide/sound.png" alt="The Sound tab" width="860">

The mix is built into your MP4 or WebM. Songs longer than the video are trimmed to fit, with a gentle fade.

## Start and end cards

<img src="images/guide/cards.gif" alt="Customizing the start and end cards" width="860">

Every video can open with a **start card** and close with an **end card**. Turn either off, or make them yours in the **Cards** tab, which plays your card live while you edit:

- **Start card:** title, subtitle, language chips, and how long it shows.
- **End card:** headline, a line under it, a **button** ("Follow for part 2"), your **handle**, the Pawplay logo on or off, and how long it shows.
- **Style:** Theme, Midnight, Sunset, Neon, Ocean, Candy, Paper, or **Custom** colours.
- **Pattern:** paws, dots, grid, glow or none.
- **Animation:** rise, pop, typewriter or fade.

<img src="images/guide/cards-end.png" alt="A custom end card" width="860">

## Exporting

<img src="images/guide/export.png" alt="The export window" width="860">

Click **Export** and choose:

| | |
| --- | --- |
| **Video** | **MP4**, which plays everywhere: phones, Windows, Mac and every app |
| **GIF** | For READMEs and Discord |
| **Recording** | A `.pawplay` file anyone with Pawplay can open and replay |

- Quality **480p–1440p**, **30 or 60 fps**, any speed, and the whole recording or just your clip.
- Videos are drawn frame by frame, so they're perfectly smooth. Every export carries a small "made with Pawplay" badge.
- Exports go straight into **Videos/Pawplay** in your home folder. You can change that in Settings, or turn on "ask every time". **My videos** opens the folder.
- If your VS Code can't encode MP4 itself, Pawplay uses its own built-in encoder: a little slower, but still a normal MP4.

## Settings

Click **Settings** at the bottom of the sidebar (or the gear in the player). Everything is in one place, with live previews.

<img src="images/guide/settings-look.png" alt="Settings: video look" width="860">

- **Video look:** themes, shape, layout, zoom, file explorer, Markdown formatting.
- **Exporting:** format, quality, smoothness, speed, file type, start and end cards, where videos are saved.
- **Live view:** browser or terminal, sizes, running JavaScript, showcase endings.
- **Typing style:** speed, typos, forgetting and fixing, autocomplete, jumping around.
- **Recording** and **Playback**.

<img src="images/guide/settings-export.png" alt="Settings: exporting and cards" width="860">

## Shortcuts

| Where | Keys | Does |
| --- | --- | --- |
| Anywhere | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> | Start / stop recording |
| Player | <kbd>Space</kbd> | Play / pause |
| Player | <kbd>←</kbd> / <kbd>→</kbd> | Skip back / forward |
| Player | <kbd>I</kbd> / <kbd>O</kbd> | Clip start / end |
| Sound timeline | <kbd>S</kbd> · <kbd>Delete</kbd> · <kbd>←</kbd> <kbd>→</kbd> | Split · remove · nudge the clip |
| Try the page | <kbd>Esc</kbd> | Back to the player |

Prefer recordings typed into a real editor tab? In **Settings → Playback** choose **Editor tab**. While it plays, <kbd>Esc</kbd> stops, <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Space</kbd> pauses and <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>→</kbd>/<kbd>←</kbd> change speed. Your real files are never touched.

## Privacy

- Pawplay only records edits and cursor moves in files open in VS Code, and only while the red **Rec** timer is showing. Recordings stay on your computer.
- Pages in Live view run sealed off: they can't reach your files, VS Code or the internet.
- Your code only runs when you click **Run it for real**.
- Auto-typing a folder never includes `.env` files, keys or credentials.

<a id="faq"></a>
## FAQ

**Can I get WebM instead of MP4?**
Yes: Settings → Exporting → Video file type. WebM files are smaller, but not every player opens them.

**Which languages does auto-type work with?**
All of them. It understands brace languages (C#, Java, JS/TS, C/C++, Go, Rust…) and indentation languages (Python, YAML), and types anything else sensibly too.

**My sound track didn't make it into the video.**
GIFs have no sound. For MP4, VS Code needs an audio encoder: Windows and Mac have AAC built in; elsewhere Pawplay uses Opus, which plays in browsers, VLC and Windows. If neither is available, the export tells you it saved without sound.

**Can I use any song?**
Use music you have the rights to: your own, YouTube Audio Library, royalty-free libraries, or tracks you generated on a plan that grants commercial use. Popular songs will get your video muted or claimed.

**What's in a recording file?**
Plain JSON: the starting text of each file you touched, plus a timeline of edits and cursor moves. Don't share recordings of files that contain secrets.

## Also by tay_pup

**[Pawmark](https://marketplace.visualstudio.com/items?itemName=tay-pup.pawmark)**: live Markdown notes inside VS Code.

Found a bug or have an idea? [Open an issue](https://github.com/tay-pup/pawplay/issues).
