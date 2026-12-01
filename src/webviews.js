'use strict';
const vscode = require('vscode');
const crypto = require('crypto');

function nonce() { return crypto.randomBytes(16).toString('base64').replace(/[^\w]/g, ''); }

function asset(webview, extUri, ...p) { return webview.asWebviewUri(vscode.Uri.joinPath(extUri, 'media', ...p)); }

function shell(webview, extUri, { title, css, script, body }) {
  const n = nonce();
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data: blob:; font-src ${webview.cspSource}; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${n}' ${webview.cspSource}; worker-src blob:; media-src blob:;">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${asset(webview, extUri, 'vendor', 'codicon.css')}">
<link rel="stylesheet" href="${asset(webview, extUri, css)}">
<title>${title}</title>
</head>
<body>
${body}
<script type="module" nonce="${n}" src="${asset(webview, extUri, script)}"></script>
</body>
</html>`;
}

function playerHtml(webview, extUri) {
  return shell(webview, extUri, {
    title: 'Pawplay Player',
    css: 'player.css',
    script: 'player.js',
    body: `
<header>
  <div class="ttl"><i class="codicon codicon-play-circle"></i><span id="title">Loading…</span><span id="meta"></span></div>
  <button id="exportBtn" class="primary"><i class="codicon codicon-export"></i> Export</button>
</header>
<div id="stage"><canvas id="view"></canvas></div>
<div id="bar">
  <button id="play" class="icon" title="Play (Space)"><i class="codicon codicon-play"></i></button>
  <button id="restart" class="icon" title="Play from the start"><i class="codicon codicon-debug-restart"></i></button>
  <span id="time">0:00 / 0:00</span>
  <div class="timeline"><div id="trimband"></div><input id="scrub" type="range" min="0" max="1000" step="0.1" value="0" aria-label="Timeline"></div>
  <label class="inline" title="Playback speed"><i class="codicon codicon-dashboard"></i><select id="speed"></select></label>
</div>
<div id="tools">
  <div class="group">
    <span class="lbl">Clip</span>
    <button id="markIn" title="Start the clip here (I)"><i class="codicon codicon-debug-step-into"></i> Set start</button>
    <button id="markOut" title="End the clip here (O)"><i class="codicon codicon-debug-step-out"></i> Set end</button>
    <button id="clearTrim" title="Use the whole recording"><i class="codicon codicon-close"></i></button>
    <span id="trimInfo" class="muted"></span>
  </div>
  <div class="group">
    <span class="lbl">Look</span>
    <select id="theme" title="Theme"></select>
    <select id="frameStyle" title="Frame"></select>
    <label class="inline" title="Font size"><i class="codicon codicon-text-size"></i><input id="fontSize" type="range" min="16" max="56" step="1"></label>
    <label class="check"><input id="lineNumbers" type="checkbox"> Line numbers</label>
    <label class="check"><input id="watermark" type="checkbox"> Watermark</label>
  </div>
</div>
<dialog id="exportDlg">
  <h2><i class="codicon codicon-export"></i> Export</h2>
  <div class="grid">
    <label>Format<select id="exFormat"></select></label>
    <label>Resolution<select id="exRes"></select></label>
    <label>Frame rate<select id="exFps"></select></label>
    <label>Speed<select id="exSpeed"></select></label>
  </div>
  <label class="check"><input id="exUseTrim" type="checkbox"> Only export the clip I marked</label>
  <p id="exEstimate" class="muted"></p>
  <div id="exProgress"><div class="track"><div id="exBar"></div></div><div id="exLabel" class="muted"></div></div>
  <div class="actions"><button id="exportCancel">Close</button><button id="exportGo" class="primary">Export</button></div>
</dialog>`
  });
}

function sidebarHtml(webview, extUri) {
  return shell(webview, extUri, {
    title: 'Pawplay',
    css: 'sidebar.css',
    script: 'sidebar.js',
    body: `
<section id="status" class="status idle">
  <div class="row"><span id="stDot" class="dot"></span><span id="stText">Ready</span><span id="stTime" class="right"></span></div>
  <div id="stTrack" class="track hidden"><div id="stBar"></div></div>
</section>

<details open id="secRecord"><summary><i class="codicon codicon-record"></i> Record</summary>
  <div class="buttons" id="recIdle">
    <button id="recStart" class="primary big"><i class="codicon codicon-record"></i> Start recording</button>
  </div>
  <div class="buttons hidden" id="recLive">
    <button id="recPause"><i class="codicon codicon-debug-pause"></i> Pause</button>
    <button id="recStop" class="primary"><i class="codicon codicon-debug-stop"></i> Stop &amp; save</button>
    <button id="recDiscard" class="icon" title="Throw this recording away"><i class="codicon codicon-trash"></i></button>
  </div>
  <label>What to record
    <select id="recScope">
      <option value="all">Every file I edit</option>
      <option value="active">Only the file I'm in when I press record</option>
      <option value="picked">Only files I choose…</option>
    </select>
  </label>
  <div id="pickedRow" class="hidden"><button id="recPick"><i class="codicon codicon-files"></i> Choose files</button> <span id="pickedInfo" class="muted"></span></div>
  <label class="check"><input type="checkbox" data-key="record.cursor"> Record cursor moves and selections</label>
  <label class="check"><input type="checkbox" data-key="record.openPlayerAfter"> Open the player when I stop</label>
  <p class="hint">Pause skips whatever you do in between, so you can record only the parts you want.</p>
</details>

<details open id="secAuto"><summary><i class="codicon codicon-sparkle"></i> Auto-type</summary>
  <div class="buttons">
    <button id="autoFile" class="primary"><i class="codicon codicon-file-code"></i> This file</button>
    <button id="autoSel"><i class="codicon codicon-selection"></i> Selection</button>
    <button id="autoPick" class="icon" title="Choose files"><i class="codicon codicon-files"></i></button>
  </div>
  <div class="slider"><span>Typing speed</span><input type="range" min="20" max="200" step="5" data-key="auto.wordsPerMinute"><output></output><em>wpm</em></div>
  <div class="slider"><span>Typos</span><input type="range" min="0" max="0.3" step="0.01" data-key="auto.typos" data-pct><output></output></div>
  <div class="slider"><span>Missed ; fixed later</span><input type="range" min="0" max="0.6" step="0.02" data-key="auto.fixMistakes" data-pct><output></output></div>
  <div class="slider"><span>Uses autocomplete</span><input type="range" min="0" max="1" step="0.05" data-key="auto.autocomplete" data-pct><output></output></div>
  <div class="slider"><span>Jumps around</span><input type="range" min="0" max="1" step="0.05" data-key="auto.hopAround" data-pct><output></output></div>
  <label class="check"><input type="checkbox" data-key="auto.randomSeed"> Different every time</label>
</details>

<details open id="secLib"><summary><i class="codicon codicon-library"></i> Recordings <span id="libCount" class="count"></span></summary>
  <ul id="lib"></ul>
  <div class="buttons small">
    <button id="libImport"><i class="codicon codicon-folder-opened"></i> Open .pawplay</button>
    <button id="libFolder" class="icon" title="Show recordings folder"><i class="codicon codicon-go-to-file"></i></button>
  </div>
</details>

<details id="secExport"><summary><i class="codicon codicon-export"></i> Export defaults</summary>
  <label>Format<select data-key="export.format">
    <option value="webm">Video · WebM</option><option value="mp4">Video · MP4 (if supported)</option><option value="gif">GIF</option><option value="pawplay">Shareable .pawplay</option></select></label>
  <div class="two">
    <label>Resolution<select data-key="export.resolution"><option value="480">480p</option><option value="720">720p</option><option value="1080">1080p</option><option value="1440">1440p</option></select></label>
    <label>Frame rate<select data-key="export.fps" data-num><option value="30">30 fps</option><option value="60">60 fps</option></select></label>
  </div>
  <label>Speed<select data-key="export.speed" data-num>
    <option value="0.5">0.5x</option><option value="1">1x</option><option value="2">2x</option><option value="3">3x</option><option value="5">5x</option><option value="10">10x</option><option value="25">25x</option><option value="50">50x</option><option value="100">100x</option><option value="250">250x</option></select></label>
  <label>Theme<select data-key="view.theme">
    <option value="match">Match VS Code</option><option value="dark-modern">Dark Modern</option><option value="shades-of-purple">Shades of Purple</option><option value="light-modern">Light Modern</option><option value="pawplay-lagoon">Pawplay Lagoon</option><option value="pawmark-pink">Pawmark Pink</option></select></label>
  <label>Frame<select data-key="view.frame"><option value="window">Window on a backdrop</option><option value="full">Full screen editor</option></select></label>
  <div class="slider"><span>Font size</span><input type="range" min="16" max="56" step="1" data-key="view.fontSize"><output></output></div>
  <label class="check"><input type="checkbox" data-key="view.lineNumbers"> Line numbers</label>
  <label class="check"><input type="checkbox" data-key="view.watermark"> Pawplay watermark</label>
</details>

<details id="secPlay"><summary><i class="codicon codicon-settings-gear"></i> Playback</summary>
  <label>Open replays in<select data-key="playIn"><option value="player">Pawplay player (timeline, export)</option><option value="editor">A real editor tab (types into a copy)</option></select></label>
  <div class="slider"><span>Shorten pauses over</span><input type="range" min="0" max="10000" step="250" data-key="maxPauseMs" data-sec><output></output></div>
  <div class="slider"><span>Editor countdown</span><input type="range" min="0" max="10" step="1" data-key="countdownSeconds"><output></output><em>s</em></div>
</details>`
  });
}

module.exports = { playerHtml, sidebarHtml };
