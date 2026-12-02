# Changelog

## 1.6.1 — Run it for real: C# console fixes, colours and clears

- Fixed: C# programs that call `Console.Clear()` crashed under **Run it for real** with "The handle is invalid". `ReadKey`, cursor and window size calls had the same problem. The copy Pawplay runs now uses safe versions of these calls; your files are never changed.
- `Console.ReadKey()` takes its key from your inputs (one per line).
- C# output is UTF-8, so box drawing, ASCII art and emoji come through intact.
- The terminal keeps **colours**: `Console.ForegroundColor`, ANSI codes from any language, bold. In the script they're written as `\e[36m`.
- When a program **clears the screen**, the terminal clears too (`\e[2J` on its own line in the script).
- Wide output such as ASCII-art banners shrinks to fit the terminal instead of wrapping, and emoji take their proper width.

## 1.6.0 — Sound tracks and your own cards

- **Sound tab:** add songs or voice-overs to your video.
  - Clips go on a timeline under the player, with markers for the cards, the code, the showcase and the end card.
  - Drag to move, drag the edges to cut, split at the playhead, duplicate, mute and delete.
  - Each clip has a volume and fades, and there's a master volume.
  - Preview the mix. A video-speed control keeps the timeline matched to your export.
  - The mix is built into MP4 (AAC where available, otherwise Opus) and WebM, including with the built-in MP4 encoder.
- **Cards tab:** the start and end cards are fully yours.
  - Titles, subtitles, language chips, a button and your handle.
  - Logo on or off, and how long each card shows.
  - Seven styles or custom colours, four patterns, four animations (rise, pop, typewriter, fade).
  - The player plays your card live while you edit.
- **Showcase scripts** can now `scroll` (down, up, top, bottom, a number of pixels, or to an element) and use `fast` clicks for keypads and menus.
- Smooth scrolling (`scroll-behavior`, `scrollTo({behavior: 'smooth'})`, `#anchor` links) plays at true speed in exported videos.
- Long pages are captured properly while scrolled, with fixed and sticky elements pinned where they really are.
- Fixed: typing in the showcase or terminal script boxes no longer triggers player shortcuts (spaces were being swallowed).
- Fixed: quick changes in the player or Settings could be undone by an older update arriving late; settings now save one at a time.
- The player's tabs now show an icon over each name, to fit five.

## 1.5.0 — Whole folders and showcase endings

- **Auto-type a whole folder:** pick a folder (sidebar folder button, or right-click a folder in the Explorer) and Pawplay types the entire project. A checklist lets you leave files out. Junk and private files (`node_modules`, `.git`, build output, lockfiles, binaries, `.env`, keys) are skipped automatically.
- Files are typed in a natural order: HTML, then CSS, then code; C/C++ headers before sources.
- **File explorer** next to the code in the player and in videos, with new files flashing in as they're written (Settings → Video look: Auto, Always or Never).
- Tabs keep the file being typed on screen, even with lots of files open.
- **Showcase ending:** after the code, the page goes full screen and Pawplay clicks, types, presses keys and drags in it, with a visible pointer, click ripples and keycaps. Auto mode, or write your own steps in the Live view tab.
- Exported videos run the page on a frame-perfect virtual clock: animations, timers and canvas drawings play at their true speed, and CSS animations now show up in the browser view.
- Canvas drawings in the browser view are drawn at full resolution.
- Fixed: forms in the browser view now run their submit handlers (the page still can't navigate away).
- Fixed: pages using `100vh`/`100vw` or `@media` widths were laid out for the size of the video instead of the page (full-height layouts and responsive pages now look right).
- Live view understands folders: `css/style.css`, `../js/app.js` and friends are linked properly, and *Run it for real* keeps subfolders (C/C++ headers in other folders are found too).

## 1.4.0 — Zoom, cards and real JavaScript

- **Zoom & focus:** the camera smoothly zooms in on the line being typed and eases back out when typing pauses. Off, Gentle or Strong, in the player's Look tab and in Settings.
- **Intro and end cards:** exported videos open with a title card (title, languages, files) and end with a "made with Pawplay" card showing your handle. Set them in the export window or Settings.
- **Real JavaScript in the browser preview:** pages run their scripts, so lists built in code, canvas drawings and live counters appear in the player and in videos. Scripts linked with `<script src>` are picked up from the recording. The page runs sealed off from your files and the internet.
- **Try the page:** pause and click around the real running page right inside the player. Esc or "Done trying" to go back.
- New "Run the page's JavaScript" switch in Live view settings.

## 1.3.0 — Live view

- **Live view** next to the code, in the player and in exported videos (16:9 side by side, 9:16 stacked).
- **Browser** for HTML/CSS: the page builds itself as it's typed, with linked stylesheets applied.
- **Terminal** for everything else: a scripted terminal that runs the program after the code is written (Bash or PowerShell style). It always plays at readable speed.
- **Run it for real:** runs your finished code and captures its real output, typing in your inputs. Supports Python, JavaScript, TypeScript, C#, C, C++, Java, Go, Rust, Ruby, PHP, Lua, Bash and PowerShell.
- Player side panel now has tabs: **Look**, **Live view**, **Clip**.
- New **Live view** section in Settings: mode, terminal style, size and text size.
- Code shrinks automatically in split view so long lines fit.

## 1.2.0 — Redesign, vertical video and MP4 everywhere

- **New sidebar:** one big Record button, clear sections, typing-style presets (Careful, Natural, Messy, Fast), cleaner recordings list.
- **New Settings page** with live previews: video look, exporting, typing style, recording and playback.
- **Redesigned player:** side panel with theme chips, shape, layout, text size, title and clips.
- **Vertical 9:16 video** for TikTok, YouTube Shorts and Reels, plus an optional big title above the code.
- **MP4 by default**, so it plays everywhere. Pawplay includes its own MP4 encoder for VS Code builds that can't make MP4 themselves. WebM is still available in Settings.
- **Export folder:** videos save straight to Videos/Pawplay (changeable, or ask every time). "My videos" opens it.
- **Markdown is formatted** in the player and videos: headings, bold, code, checkboxes, quotes, tables and code blocks.
- The "made with Pawplay" badge is now on every export.
- "Frame" is now called **Layout**: Floating window or Full editor.

## 1.1.0 — Sidebar, player and exports

- New Pawplay sidebar (play-paw icon): record, pause, auto-type, library and export settings, with live status and progress bars.
- New built-in player: timeline scrubbing, 0.5x–250x, clips (set start/end), six themes, window or full-screen frame, font size, line numbers, watermark.
- Export to WebM video, MP4 (when supported), GIF or a shareable .pawplay file, at 480p/720p/1080p/1440p and 30/60 fps. Videos render frame by frame.
- Recording: pause/resume (skips what you do in between), record only the current file or chosen files, optional cursor recording.
- Auto-type a selection inside an existing file.
- .pawplay files open straight into the player.
- Recordings can be renamed, exported and deleted from the sidebar.

## 1.0.0 — First release

- Record every edit, cursor move and file switch, then replay at 1x–250x.
- Live speed changes, pause, stop and a countdown before playback.
- Long pauses in recordings are shortened automatically.
- Auto-replay: any file typed out like a person wrote it (non-linear order, imports added on demand, typos, fixed mistakes, autocomplete, auto-closing brackets, auto-indent).
- Recordings library: replay, save a copy, delete, open shared recordings.
