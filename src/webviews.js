'use strict';
const vscode = require('vscode');
const crypto = require('crypto');

function nonce() { return crypto.randomBytes(16).toString('base64').replace(/[^\w]/g, ''); }

function asset(webview, extUri, ...p) { return webview.asWebviewUri(vscode.Uri.joinPath(extUri, 'media', ...p)); }

function shell(webview, extUri, { title, css, script, body, runsPages }) {
  const n = nonce();
  // the player runs your web page's JavaScript inside a sandboxed frame, which needs inline scripts
  const scriptSrc = runsPages ? `${webview.cspSource} 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'` : `'nonce-${n}' ${webview.cspSource} 'wasm-unsafe-eval'`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data: blob:; font-src ${webview.cspSource}; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${scriptSrc}; worker-src blob:; media-src ${webview.cspSource} blob: data:; connect-src ${webview.cspSource} data: blob:; frame-src 'self' data: blob:; child-src 'self' data: blob:;">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${asset(webview, extUri, 'vendor', 'codicon.css')}">
<link rel="stylesheet" href="${asset(webview, extUri, 'ui.css')}">
<link rel="stylesheet" href="${asset(webview, extUri, css)}">
<title>${title}</title>
</head>
<body>
${body}
<script type="module" ${runsPages ? '' : `nonce="${n}"`} src="${asset(webview, extUri, script)}"></script>
</body>
</html>`;
}

// ---------------- sidebar ----------------
function sidebarHtml(webview, extUri) {
  return shell(webview, extUri, {
    title: 'Pawplay', css: 'sidebar.css', script: 'sidebar.js',
    body: `
<main class="stack">
  <section class="card hero" id="hero">
    <div id="recIdle" class="stack">
      <button id="recStart" class="recbtn" title="Start recording (Ctrl+Alt+Shift+R)"><span class="dot"></span><span>Record</span></button>
      <p class="muted small center">Captures everything you type, so you can replay it later.</p>
      <div>
        <div class="label">Record</div>
        <div class="seg" id="scope">
          <button data-v="all" title="Every file you edit">All files</button>
          <button data-v="active" title="Only the file you're in when you press Record">This file</button>
          <button data-v="picked" title="Only the files you choose">Chosen</button>
        </div>
        <div id="pickedRow" class="row small hidden" style="margin-top:6px"><span id="pickedInfo" class="muted grow"></span><button id="recPick" class="link">Choose files…</button></div>
      </div>
    </div>
    <div id="recLive" class="hidden stack">
      <div class="live"><span class="pulse"></span><span id="recState">Recording</span></div>
      <div id="recTime" class="timer">0:00</div>
      <div id="recFiles" class="muted small center"></div>
      <div class="row">
        <button id="recPause" class="btn lg grow"><i class="codicon codicon-debug-pause"></i> Pause</button>
        <button id="recStop" class="btn primary lg grow"><i class="codicon codicon-check"></i> Save</button>
      </div>
      <button id="recDiscard" class="link small center">Discard recording</button>
      <p class="muted small center">Paused? Anything you do is skipped until you resume.</p>
    </div>
  </section>

  <section id="busy" class="card hidden">
    <div class="row small"><i class="codicon codicon-loading codicon-modifier-spin"></i><span id="busyLabel" class="grow">Exporting</span><span id="busyPct"></span></div>
    <div class="track" style="margin-top:8px"><div id="busyBar"></div></div>
  </section>

  <section class="card stack">
    <div>
      <div class="title"><i class="codicon codicon-sparkle"></i> Auto-type</div>
      <p class="muted small">Pawplay types your finished code like a person would.</p>
    </div>
    <div class="row">
      <button id="autoFile" class="btn primary grow" title="Type out the file you have open"><i class="codicon codicon-file-code"></i> This file</button>
      <button id="autoSel" class="btn grow" title="Type only the selected code into the rest of the file"><i class="codicon codicon-selection"></i> Selection</button>
      <button id="autoPick" class="btn icon" title="Choose several files"><i class="codicon codicon-files"></i></button>
      <button id="autoFolder" class="btn icon" title="Type a whole folder"><i class="codicon codicon-folder-opened"></i></button>
    </div>
    <div>
      <div class="label">Typing style</div>
      <div class="seg" id="presets">
        <button data-p="careful" title="Slow and tidy, almost no mistakes">Careful</button>
        <button data-p="natural" title="Like a normal person">Natural</button>
        <button data-p="messy" title="Lots of typos and fixes">Messy</button>
        <button data-p="speedy" title="Fast and confident">Fast</button>
      </div>
      <div class="row small" style="margin-top:6px"><span id="presetNote" class="muted grow"></span><button id="tuneStyle" class="link">Fine-tune…</button></div>
    </div>
  </section>

  <section>
    <div class="row libhead"><div class="label grow">Recordings <span id="libCount"></span></div>
      <button id="libImport" class="btn ghost icon" title="Open a .pawplay file"><i class="codicon codicon-folder-opened"></i></button>
    </div>
    <ul id="lib"></ul>
  </section>
</main>
<footer class="row">
  <button id="openSettings" class="btn ghost grow"><i class="codicon codicon-settings-gear"></i> Settings</button>
  <button id="openExports" class="btn ghost grow" title="Open the folder your videos are saved to"><i class="codicon codicon-device-camera-video"></i> My videos</button>
</footer>`
  });
}

// ---------------- settings page ----------------
function settingsHtml(webview, extUri) {
  return shell(webview, extUri, {
    title: 'Pawplay Settings', css: 'settings.css', script: 'settings.js',
    body: `
<nav>
  <div class="brand"><i class="codicon codicon-play-circle"></i> Pawplay</div>
  <a href="#look" class="on"><i class="codicon codicon-paintcan"></i> Video look</a>
  <a href="#export"><i class="codicon codicon-export"></i> Exporting</a>
  <a href="#live"><i class="codicon codicon-preview"></i> Live view</a>
  <a href="#typing"><i class="codicon codicon-sparkle"></i> Typing style</a>
  <a href="#recording"><i class="codicon codicon-record"></i> Recording</a>
  <a href="#playback"><i class="codicon codicon-play"></i> Playback</a>
  <div class="grow"></div>
  <button id="reset" class="btn ghost small"><i class="codicon codicon-discard"></i> Reset all</button>
</nav>
<main>
  <section id="look">
    <h1>Video look</h1>
    <p class="muted">How your code looks in the player and in every video you export.</p>
    <div class="previewWrap"><canvas id="preview"></canvas></div>

    <h2>Theme</h2>
    <div class="tiles themes" id="themes"></div>

    <h2>Shape</h2>
    <div class="tiles two" id="aspect">
      <button class="tile" data-v="wide"><b><span class="shape wide"></span> Widescreen 16:9</b><span>YouTube, Reddit, Twitter, presentations</span></button>
      <button class="tile" data-v="tall"><b><span class="shape tall"></span> Vertical 9:16</b><span>TikTok, YouTube Shorts, Instagram Reels</span></button>
    </div>

    <h2>Layout</h2>
    <div class="tiles two" id="frame">
      <button class="tile" data-v="window"><b><i class="codicon codicon-window"></i> Floating window</b><span>Code in a window with a soft backdrop. Looks polished.</span></button>
      <button class="tile" data-v="full"><b><i class="codicon codicon-screen-full"></i> Full editor</b><span>Code fills the whole frame. More room for long lines.</span></button>
    </div>

    <div class="grid2">
      <div>
        <h2>Text size</h2>
        <div class="slider"><span>Code size</span><output id="fontOut"></output><input id="fontSize" type="range" min="16" max="56" step="1"></div>
      </div>
      <div>
        <h2>Title on video</h2>
        <input id="title" type="text" placeholder="e.g. Building a Discord bot in 30s" style="width:100%">
        <p class="muted small">Big text above the code. Leave empty for none.</p>
      </div>
    </div>
    <h2>Zoom &amp; focus</h2>
    <div class="tiles" id="zoom" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      <button class="tile" data-v="off"><b><i class="codicon codicon-circle-slash"></i> Off</b><span>The whole editor, all the time.</span></button>
      <button class="tile" data-v="gentle"><b><i class="codicon codicon-zoom-in"></i> Gentle</b><span>Leans in on the line being typed.</span></button>
      <button class="tile" data-v="strong"><b><i class="codicon codicon-zoom-in"></i> Strong</b><span>Close-up while typing. Very TikTok.</span></button>
    </div>
    <label class="switch"><span>Line numbers</span><input type="checkbox" data-key="view.lineNumbers"></label>
    <div class="row"><span class="grow">File explorer next to the code</span>
      <div class="seg" id="explorer"><button data-v="auto">Auto</button><button data-v="on">Always</button><button data-v="off">Never</button></div></div>
    <label class="switch"><span>Format Markdown (headings, bold, tables) like a preview</span><input type="checkbox" data-key="view.formatMarkdown"></label>
    <div class="lock"><i class="codicon codicon-lock"></i><span class="grow">The "made with Pawplay" badge is always included.</span></div>
  </section>

  <section id="export">
    <h1>Exporting</h1>
    <p class="muted">The defaults used every time you export. You can still change them in the export window.</p>
    <h2>Format</h2>
    <div class="tiles three" id="format">
      <button class="tile" data-v="video"><b><i class="codicon codicon-device-camera-video"></i> Video</b><span>MP4: plays everywhere. Best for posting.</span></button>
      <button class="tile" data-v="gif"><b><i class="codicon codicon-file-media"></i> GIF</b><span>For READMEs and Discord. Bigger files.</span></button>
      <button class="tile" data-v="pawplay"><b><i class="codicon codicon-file-code"></i> Recording file</b><span>.pawplay: others can replay it in VS Code.</span></button>
    </div>
    <div class="grid2">
      <div>
        <h2>Quality</h2>
        <div class="seg" id="resolution"><button data-v="480">480p</button><button data-v="720">720p</button><button data-v="1080">1080p</button><button data-v="1440">1440p</button></div>
      </div>
      <div>
        <h2>Smoothness</h2>
        <div class="seg" id="fps"><button data-v="30">30 fps</button><button data-v="60">60 fps</button></div>
      </div>
    </div>
    <div class="grid2">
      <div>
        <h2>Speed</h2>
        <select id="speed" style="width:100%"></select>
      </div>
      <div>
        <h2>Video file type</h2>
        <div class="seg" id="videoType"><button data-v="mp4" title="Plays everywhere">MP4</button><button data-v="webm" title="Smaller and faster to make, but not every player opens it">WebM</button></div>
      </div>
    </div>
    <h2>Intro and end cards</h2>
    <div class="grid2">
      <div><label class="switch"><span>Intro card (title, languages, files)</span><input type="checkbox" data-key="cards.intro"></label>
        <input id="introTitle" type="text" placeholder="Intro title (defaults to the recording name)" style="width:100%;margin-top:6px"></div>
      <div><label class="switch"><span>End card ("made with Pawplay")</span><input type="checkbox" data-key="cards.outro"></label>
        <input id="handle" type="text" placeholder="Your handle on the end card, e.g. @taypup" style="width:100%;margin-top:6px"></div>
    </div>
    <div class="cardsPreview"><canvas id="introPreview"></canvas><canvas id="outroPreview"></canvas></div>
    <h2>Save videos to</h2>
    <div class="card row folder"><i class="codicon codicon-folder"></i><span id="folder" class="grow mono"></span><button id="openFolder" class="btn ghost small">Open</button><button id="changeFolder" class="btn small">Change…</button></div>
    <label class="switch"><span>Ask where to save every time</span><input type="checkbox" data-key="export.askWhere"></label>
  </section>

  <section id="live">
    <h1>Live view</h1>
    <p class="muted">Show what the code does right next to it: a browser for HTML/CSS, or a terminal that runs the program once the code is written.</p>
    <h2>Show next to the code</h2>
    <div class="tiles" id="liveMode2" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <button class="tile" data-v="off"><b><i class="codicon codicon-circle-slash"></i> Off</b><span>Just the code.</span></button>
      <button class="tile" data-v="auto"><b><i class="codicon codicon-wand"></i> Auto</b><span>Browser for HTML. Terminal when there's a script.</span></button>
      <button class="tile" data-v="browser"><b><i class="codicon codicon-globe"></i> Browser</b><span>Live web page preview.</span></button>
      <button class="tile" data-v="terminal"><b><i class="codicon codicon-terminal"></i> Terminal</b><span>The program running.</span></button>
    </div>
    <div class="grid2">
      <div><h2>Terminal style</h2><div class="seg" id="shell2"><button data-v="bash">Bash  $</button><button data-v="powershell">PowerShell  PS&gt;</button></div></div>
      <div><h2>Live view size</h2><div class="slider"><span>Share of the frame</span><output></output><input type="range" min="30" max="65" step="1" data-key="live.size" data-fmt="pctInt"></div></div>
    </div>
    <div class="slider"><span>Terminal text size</span><output></output><input type="range" min="14" max="40" step="1" data-key="live.fontSize" data-fmt="px"></div>
    <label class="switch"><span>Run the page's JavaScript in the browser view (sealed off from your files and the internet)</span><input type="checkbox" data-key="live.runJs"></label>
    <h2>Showcase ending</h2>
    <p class="muted small">After the code is typed, the page goes full screen and Pawplay clicks, types and presses keys in it, with a pointer you can see. Write your own steps in the player's Live view tab.</p>
    <div class="tiles" id="showMode2" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      <button class="tile" data-v="off"><b><i class="codicon codicon-circle-slash"></i> Off</b><span>The video ends with the code.</span></button>
      <button class="tile" data-v="auto"><b><i class="codicon codicon-sparkle"></i> Auto</b><span>Clicks through whatever looks clickable.</span></button>
      <button class="tile" data-v="script"><b><i class="codicon codicon-list-ordered"></i> My steps</b><span>Plays the steps you wrote for each recording.</span></button>
    </div>
    <div class="slider"><span>Auto showcase length</span><output></output><input type="range" min="3" max="30" step="1" data-key="showcase.seconds" data-fmt="sec"></div>
  </section>

  <section id="typing">
    <h1>Typing style</h1>
    <p class="muted">How the auto-typer behaves. Start from a style, then fine-tune.</p>
    <div class="seg" id="presets2">
      <button data-p="careful">Careful</button><button data-p="natural">Natural</button><button data-p="messy">Messy</button><button data-p="speedy">Fast</button>
    </div>
    <div class="sliders">
      <div class="slider"><span>Typing speed</span><output></output><input type="range" min="20" max="200" step="5" data-key="auto.wordsPerMinute" data-fmt="wpm"></div>
      <div class="slider"><span>Typos (fixed with backspace)</span><output></output><input type="range" min="0" max="0.3" step="0.01" data-key="auto.typos" data-fmt="pct"></div>
      <div class="slider"><span>Forgets a ; and goes back to fix it</span><output></output><input type="range" min="0" max="0.6" step="0.02" data-key="auto.fixMistakes" data-fmt="pct"></div>
      <div class="slider"><span>Uses autocomplete</span><output></output><input type="range" min="0" max="1" step="0.05" data-key="auto.autocomplete" data-fmt="pct"></div>
      <div class="slider"><span>Jumps around the file</span><output></output><input type="range" min="0" max="1" step="0.05" data-key="auto.hopAround" data-fmt="pct"></div>
    </div>
    <label class="switch"><span>Different every time</span><input type="checkbox" data-key="auto.randomSeed"></label>
  </section>

  <section id="recording">
    <h1>Recording</h1>
    <h2>Record</h2>
    <div class="seg" id="scope"><button data-v="all">All files</button><button data-v="active">This file</button><button data-v="picked">Chosen files</button></div>
    <label class="switch"><span>Record cursor moves and selections</span><input type="checkbox" data-key="record.cursor"></label>
    <label class="switch"><span>Open the player when I save a recording</span><input type="checkbox" data-key="record.openPlayerAfter"></label>
  </section>

  <section id="playback">
    <h1>Playback</h1>
    <h2>Open recordings in</h2>
    <div class="tiles two" id="playIn">
      <button class="tile" data-v="player"><b><i class="codicon codicon-play-circle"></i> Pawplay player</b><span>Timeline, clips, themes and export.</span></button>
      <button class="tile" data-v="editor"><b><i class="codicon codicon-edit"></i> Editor tab</b><span>Types into a copy of the file in VS Code itself.</span></button>
    </div>
    <div class="slider"><span>Shorten pauses longer than</span><output></output><input type="range" min="0" max="10000" step="250" data-key="maxPauseMs" data-fmt="sec"></div>
    <div class="slider"><span>Countdown before editor-tab replays</span><output></output><input type="range" min="0" max="10" step="1" data-key="countdownSeconds" data-fmt="s"></div>
  </section>
</main>`
  });
}

// ---------------- player ----------------
function playerHtml(webview, extUri) {
  return shell(webview, extUri, {
    title: 'Pawplay Player', css: 'player.css', script: 'player.js', runsPages: true,
    body: `
<header class="row">
  <div class="grow ttl"><span id="title">Loading…</span><span id="meta" class="muted"></span></div>
  <button id="openSettings" class="btn ghost" title="All settings"><i class="codicon codicon-settings-gear"></i></button>
  <button id="exportBtn" class="btn primary"><i class="codicon codicon-export"></i> Export</button>
</header>
<div class="body">
  <div class="stagecol">
    <div id="stage"><canvas id="view"></canvas><button id="tryDone" class="btn primary hidden"><i class="codicon codicon-check"></i> Done trying</button></div>
    <div class="transport">
      <button id="play" class="playbtn" title="Play / pause (Space)"><i class="codicon codicon-play"></i></button>
      <button id="restart" class="btn ghost icon" title="Back to the start"><i class="codicon codicon-debug-restart"></i></button>
      <span id="time" class="time">0:00 / 0:00</span>
      <div class="timeline"><div id="trimband"></div><input id="scrub" type="range" min="0" max="1000" step="0.1" value="0" aria-label="Timeline"></div>
      <select id="speed" title="Playback speed"></select>
    </div>
    <div id="soundLane" class="hidden">
      <div class="lanehead">
        <span class="label" style="margin:0">Sound track</span>
        <span id="laneInfo" class="muted small grow"></span>
        <label class="small muted" title="How fast the code plays in the exported video (same as in the Export window)">Video speed <select id="sndSpeed"></select></label>
        <button id="sndPlay" class="btn ghost" title="Play the sound track from the playhead"><i class="codicon codicon-play"></i> Preview</button>
        <button id="sndAdd" class="btn"><i class="codicon codicon-add"></i> Add audio</button>
      </div>
      <canvas id="lane" tabindex="0" aria-label="Sound timeline"></canvas>
    </div>
  </div>
  <aside class="panel">
    <div class="tabs" id="tabs">
      <button data-tab="look" class="on"><i class="codicon codicon-paintcan"></i> Look</button>
      <button data-tab="live"><i class="codicon codicon-preview"></i> Live view</button>
      <button data-tab="clip"><i class="codicon codicon-screen-cut"></i> Clip</button>
      <button data-tab="sound"><i class="codicon codicon-unmute"></i> Sound</button>
      <button data-tab="cards"><i class="codicon codicon-layout"></i> Cards</button>
    </div>
    <div class="tabpage hidden" data-page="sound">
      <div class="pblock">
        <button id="sndAdd2" class="btn primary block"><i class="codicon codicon-add"></i> Add audio files</button>
        <p class="muted small" style="margin:6px 0 0">Music or voice-over for your exported video. MP3, WAV, OGG and FLAC work everywhere. Clips sit on the timeline under the player.</p>
      </div>
      <div class="pblock"><div class="slider"><span class="label">Master volume</span><output id="sndMasterOut"></output><input id="sndMaster" type="range" min="0" max="200" step="1"></div></div>
      <div class="pblock"><div class="label">Clips</div><div id="clipList" class="cliplist"></div></div>
      <div class="pblock hidden" id="clipEdit">
        <div class="label" id="clipName"></div>
        <div class="row small" style="gap:6px;margin-bottom:8px"><span class="grow">Starts at</span><input id="clipStart" type="number" min="0" step="0.1" style="width:80px"> s</div>
        <div class="slider"><span>Volume</span><output id="clipVolOut"></output><input id="clipVol" type="range" min="0" max="200" step="1"></div>
        <div class="slider"><span>Fade in</span><output id="clipFiOut"></output><input id="clipFi" type="range" min="0" max="8" step="0.1"></div>
        <div class="slider"><span>Fade out</span><output id="clipFoOut"></output><input id="clipFo" type="range" min="0" max="8" step="0.1"></div>
        <div class="btnrow">
          <button id="clipSplit" class="btn" title="Split at the playhead (S)"><i class="codicon codicon-split-horizontal"></i> Split</button>
          <button id="clipMute" class="btn" title="Mute this clip"><i class="codicon codicon-mute"></i> Mute</button>
          <button id="clipDup" class="btn" title="Duplicate"><i class="codicon codicon-copy"></i></button>
          <button id="clipDel" class="btn" title="Remove (Delete)"><i class="codicon codicon-trash"></i></button>
        </div>
      </div>
      <div class="pblock"><p class="muted small" style="margin:0"><b>Move</b> a clip by dragging it. <b>Cut</b> it by dragging its edges. <b>Split</b> puts a cut at the playhead (click the ruler to move it). The markers show where the cards, the code and the ending fall in the video.</p></div>
    </div>
    <div class="tabpage hidden" data-page="cards">
      <div class="pblock">
        <div class="seg" id="cardPreview"><button data-v="intro">Start card</button><button data-v="outro">End card</button></div>
        <p class="muted small" style="margin:6px 0 0">The player shows your card while this tab is open.</p>
      </div>
      <div class="pblock" id="introOpts">
        <label class="switch"><span><b>Start card</b></span><input id="cIntro" type="checkbox"></label>
        <input id="cIntroTitle" type="text" placeholder="Title (defaults to the recording name)">
        <input id="cIntroSub" type="text" placeholder="Subtitle (defaults to the file names)">
        <label class="switch"><span>Language chips</span><input id="cChips" type="checkbox"></label>
        <div class="slider"><span>Length</span><output id="cIntroSecOut"></output><input id="cIntroSec" type="range" min="1" max="8" step="0.1"></div>
      </div>
      <div class="pblock hidden" id="outroOpts">
        <label class="switch"><span><b>End card</b></span><input id="cOutro" type="checkbox"></label>
        <input id="cOutroTitle" type="text" placeholder="Headline (defaults to “made with Pawplay”)">
        <input id="cOutroSub" type="text" placeholder="Line under it">
        <input id="cCta" type="text" placeholder="Button, e.g. Follow for part 2">
        <input id="cHandle" type="text" placeholder="Your handle, e.g. @taypup">
        <label class="switch"><span>Pawplay logo</span><input id="cLogo" type="checkbox"></label>
        <div class="slider"><span>Length</span><output id="cOutroSecOut"></output><input id="cOutroSec" type="range" min="1" max="8" step="0.1"></div>
      </div>
      <div class="pblock">
        <div class="label">Style</div>
        <div class="cardstyles" id="cStyle">
          <button data-v="theme" title="Follows the video theme"><i style="background:linear-gradient(135deg,var(--pp-card),var(--pp-line))"></i>Theme</button>
          <button data-v="midnight"><i style="background:linear-gradient(135deg,#0f1024,#2a1650)"></i>Midnight</button>
          <button data-v="sunset"><i style="background:linear-gradient(135deg,#ff5f6d,#ffc371)"></i>Sunset</button>
          <button data-v="neon"><i style="background:linear-gradient(135deg,#05010f,#120a2e);box-shadow:inset 0 0 0 2px #39ffb5"></i>Neon</button>
          <button data-v="ocean"><i style="background:linear-gradient(135deg,#0b3d91,#1fb6c9)"></i>Ocean</button>
          <button data-v="candy"><i style="background:linear-gradient(135deg,#ff9ad5,#a18cff)"></i>Candy</button>
          <button data-v="paper"><i style="background:linear-gradient(135deg,#fbf7ef,#efe6d6)"></i>Paper</button>
          <button data-v="custom"><i class="codicon codicon-symbol-color" style="display:grid;place-items:center"></i>Custom</button>
        </div>
        <div id="cCustom" class="row small hidden" style="gap:8px;margin-top:8px">
          <label class="colorpick">From <input id="cColor1" type="color"></label>
          <label class="colorpick">To <input id="cColor2" type="color"></label>
          <label class="colorpick">Accent <input id="cAccent" type="color"></label>
        </div>
      </div>
      <div class="pblock"><div class="label">Pattern</div>
        <div class="seg" id="cPattern"><button data-v="paws">Paws</button><button data-v="dots">Dots</button><button data-v="grid">Grid</button><button data-v="glow">Glow</button><button data-v="none">None</button></div></div>
      <div class="pblock"><div class="label">Animation</div>
        <div class="seg" id="cAnim"><button data-v="rise">Rise</button><button data-v="pop">Pop</button><button data-v="typewriter">Type</button><button data-v="fade">Fade</button></div></div>
    </div>
    <div class="tabpage" data-page="look">
      <div class="pblock"><div class="label">Theme</div><div class="swatches" id="themes"></div></div>
      <div class="pblock"><div class="label">Shape</div>
        <div class="seg" id="aspect"><button data-v="wide" title="YouTube, Reddit"><span class="shape wide"></span> 16:9</button><button data-v="tall" title="TikTok, Shorts, Reels"><span class="shape tall"></span> 9:16</button></div></div>
      <div class="pblock"><div class="label">Layout</div>
        <div class="seg" id="frame"><button data-v="window">Floating window</button><button data-v="full">Full editor</button></div></div>
      <div class="pblock"><div class="label">Zoom &amp; focus</div>
        <div class="seg" id="zoom"><button data-v="off">Off</button><button data-v="gentle">Gentle</button><button data-v="strong">Strong</button></div>
        <p class="muted small" style="margin:6px 0 0">Zooms in on the line being typed, then eases out.</p></div>
      <div class="pblock"><div class="slider"><span class="label">Text size</span><output id="fontOut"></output><input id="fontSize" type="range" min="16" max="56" step="1"></div></div>
      <div class="pblock"><div class="label">Title on video</div><input id="videoTitle" type="text" placeholder="Optional big title"></div>
      <div class="pblock"><label class="switch"><span>Line numbers</span><input id="lineNumbers" type="checkbox"></label></div>
    </div>
    <div class="tabpage hidden" data-page="live">
      <div class="pblock">
        <div class="label">Show next to the code</div>
        <div class="seg" id="liveMode"><button data-v="off">Off</button><button data-v="auto">Auto</button><button data-v="browser">Browser</button><button data-v="terminal">Terminal</button></div>
        <p id="liveHint" class="muted small" style="margin:8px 0 0"></p>
      </div>
      <div class="pblock"><div class="slider"><span class="label">Live view size</span><output id="liveSizeOut"></output><input id="liveSize" type="range" min="30" max="65" step="1"></div></div>
      <div id="termOpts">
        <div class="pblock">
          <div class="label">Terminal style</div>
          <div class="seg" id="shell"><button data-v="bash">Bash  $</button><button data-v="powershell">PowerShell  PS&gt;</button></div>
        </div>
        <div class="pblock">
          <div class="label">Run it for real</div>
          <p class="muted small" style="margin:0 0 6px">Runs your finished code and records what it prints. If it asks for input, put the answers here, one per line:</p>
          <textarea id="inputs" rows="3" placeholder="50&#10;75&#10;68" spellcheck="false"></textarea>
          <button id="runReal" class="btn primary block" style="margin-top:8px"><i class="codicon codicon-play"></i> Run it for real</button>
          <p id="runStatus" class="small" style="margin:6px 0 0"></p>
        </div>
        <div class="pblock">
          <div class="label">Terminal script</div>
          <textarea id="script" rows="8" spellcheck="false" placeholder="$ dotnet run&#10;Hello!"></textarea>
          <p class="muted small" style="margin:6px 0 0"><code>$ </code> starts a command · <code>{text}</code> is typed by the user · it plays once the code is finished</p>
        </div>
        <div class="pblock"><div class="slider"><span class="label">Terminal text size</span><output id="termFontOut"></output><input id="termFont" type="range" min="14" max="40" step="1"></div></div>
      </div>
      <div id="browserOpts" class="pblock">
        <label class="switch"><span>Run the page's JavaScript</span><input id="runJs" type="checkbox"></label>
        <button id="tryPage" class="btn block" style="margin-top:8px"><i class="codicon codicon-inspect"></i> Try the page</button>
        <p class="muted small" style="margin:6px 0 0">Pauses and lets you click around the real, running page. The page runs sealed off: it can't reach your files or the internet. Images show as placeholders.</p>
        <div class="label" style="margin-top:14px">Showcase ending</div>
        <div class="seg" id="showMode"><button data-v="off">Off</button><button data-v="auto">Auto</button><button data-v="script">My steps</button></div>
        <p class="muted small" id="showHint" style="margin:6px 0 0"></p>
        <div class="slider" id="showSecsRow"><span class="label">Length</span><output id="showSecsOut"></output><input id="showSecs" type="range" min="3" max="30" step="1"></div>
        <div id="showScriptRow">
          <textarea id="showScript" rows="8" spellcheck="false" style="width:100%;font-family:var(--vscode-editor-font-family,monospace);font-size:12px" placeholder="click #start&#10;click .cookie x10&#10;wait 1&#10;key ArrowUp x3&#10;type #name Hello!&#10;drag 20% 50% to 80% 50%"></textarea>
          <p class="muted small" style="margin:4px 0 0">One step per line: <b>click</b>, <b>key</b>, <b>type</b>, <b>drag</b>, <b>move</b>, <b>wait</b>. Aim with a CSS selector (<code>#buy</code>, <code>.card@3</code> for the 4th) or a spot on the page (<code>50% 40%</code>). Add <code>x5</code> to repeat.</p>
          <p class="small" id="showErrors" style="margin:4px 0 0;color:var(--vscode-errorForeground,#f48771)"></p>
        </div>
      </div>
    </div>
    <div class="tabpage hidden" data-page="clip">
      <div class="pblock">
        <div class="label">Export just a part</div>
        <div class="row"><button id="markIn" class="btn grow" title="Clip starts here (I)"><i class="codicon codicon-debug-step-into"></i> Start here</button><button id="markOut" class="btn grow" title="Clip ends here (O)"><i class="codicon codicon-debug-step-out"></i> End here</button></div>
        <div class="row small" style="margin-top:8px"><span id="trimInfo" class="muted grow">Whole recording</span><button id="clearTrim" class="link hidden">Clear</button></div>
        <p class="muted small" style="margin:10px 0 0">Tip: press <b>I</b> and <b>O</b> while watching to set the start and end.</p>
      </div>
    </div>
  </aside>
</div>

<dialog id="exportDlg">
  <div class="dhead"><i class="codicon codicon-export"></i> Export <span class="grow"></span><button id="exportX" class="btn ghost icon" title="Close"><i class="codicon codicon-close"></i></button></div>
  <div class="tiles three" id="exFormat">
    <button class="tile" data-v="video"><b><i class="codicon codicon-device-camera-video"></i> Video</b><span id="exVideoNote">MP4, plays everywhere</span></button>
    <button class="tile" data-v="gif"><b><i class="codicon codicon-file-media"></i> GIF</b><span>READMEs, Discord</span></button>
    <button class="tile" data-v="pawplay"><b><i class="codicon codicon-file-code"></i> Recording</b><span>.pawplay file</span></button>
  </div>
  <div id="exVideoOpts" class="stack">
    <div class="grid2">
      <div><div class="label">Quality</div><div class="seg" id="exRes"><button data-v="480">480p</button><button data-v="720">720p</button><button data-v="1080">1080p</button><button data-v="1440">1440p</button></div></div>
      <div><div class="label">Smoothness</div><div class="seg" id="exFps"><button data-v="30">30 fps</button><button data-v="60">60 fps</button></div></div>
    </div>
    <div class="grid2">
      <div><div class="label">Speed</div><select id="exSpeed" style="width:100%"></select></div>
      <div><div class="label">Part</div><div class="seg" id="exPart"><button data-v="all">Whole thing</button><button data-v="clip">My clip</button></div></div>
    </div>
  </div>
  <div id="exCards" class="grid2">
    <div><label class="switch"><span>Intro card</span><input id="exIntro" type="checkbox"></label><input id="exIntroTitle" type="text" placeholder="Title (defaults to the recording name)" style="width:100%"></div>
    <div><label class="switch"><span>End card</span><input id="exOutro" type="checkbox"></label><input id="exHandle" type="text" placeholder="Your handle, e.g. @taypup" style="width:100%"></div>
  </div>
  <div class="summary card">
    <div class="row small"><i class="codicon codicon-info"></i><span id="exEstimate" class="grow"></span></div>
    <div class="row small" style="margin-top:6px"><i class="codicon codicon-folder"></i><span id="exFolder" class="grow mono"></span><button id="exChange" class="link">Change</button></div>
  </div>
  <div id="exProgress" class="hidden"><div class="track"><div id="exBar"></div></div><div id="exLabel" class="muted small" style="margin-top:6px"></div></div>
  <div class="row actions"><span id="exDone" class="grow small"></span><button id="exportCancel" class="btn">Close</button><button id="exportGo" class="btn primary"><i class="codicon codicon-export"></i> Export</button></div>
</dialog>`
  });
}

module.exports = { playerHtml, sidebarHtml, settingsHtml };
