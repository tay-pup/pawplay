# Pawplay brand guide

## Name

**Pawplay**: paw + replay. It's the sister extension to **Pawmark**: same paw-on-a-page family, different colour.

- Extension ID: `tay-pup.pawplay`
- Commands and settings: `pawplay.*`
- Always written **Pawplay**.

## Taglines

- Main: **Hit record. Code. Play it back at 250x.**
- Short: *Record and replay your coding, or fake it beautifully.*
- Playful: *Every keystroke, on fast-forward.*

## Colours

| Name | Hex | Use |
| --- | --- | --- |
| Deep Lagoon | `#102A2E` | Backgrounds, Marketplace banner |
| Pawplay Teal | `#21C7B4` | Main accent, icon tile |
| Fold Teal | `#159E8F` | Icon fold, pressed states |
| Mint | `#9FF5E6` | Highlights, progress bars |
| Paper | `#F4FFFD` | The paw, text on dark |

The family: Pawmark is pink (`#FF5FA2`) for writing, Pawplay is teal (`#21C7B4`) for replaying.

## Logo / icon (generate in ChatGPT)

Save as `assets/icon.png`, 512×512 PNG.

> Design a VS Code extension icon for "Pawplay", a sister icon to an existing one. Match this exact style: a flat vector rounded-corner square tile with its top-right corner folded down like a dog-eared page (the fold a slightly darker shade), and a chunky off-white paw print centred on the tile. Transparent background, 512×512, even padding of about 8%, no text, no outlines, no drop shadow, readable at 28×28 pixels.
>
> What's different from the sister icon: the tile is teal (#21C7B4) with the fold in deeper teal (#159E8F), and the paw is off-white (#F4FFFD). The paw's large main pad is replaced by a rounded "play" triangle pointing right, with the four toe beans arranged in an arc above and to the left of it, as if the paw is pressing play. Optionally, two short speed lines curve behind the triangle on its left side, in mint (#9FF5E6).

## Marketplace banner (generate in ChatGPT)

Save as `images/banner.png`, about 1720×480.

> Wide 1720×480 banner for "Pawplay", a VS Code extension that records and replays coding. Deep lagoon background (#102A2E) with a faint pattern of tiny teal paw prints. On the left, the Pawplay icon (teal dog-eared tile with a white paw whose main pad is a play button). Next to it, the word "Pawplay" in a bold soft serif in off-white (#F4FFFD), and underneath "Hit record. Code. Play it back at 250x." in a clean sans-serif in mint (#9FF5E6). On the right, a tilted dark code-editor window mid-typing: half-written C# code with a blinking cursor, a small autocomplete popup, and a sleek playback bar at the bottom with pause, a progress line and a "250x" speed pill in teal. Flat, modern, crisp, no clutter.

## Screenshots and GIFs to capture

| File | What to show |
| --- | --- |
| `images/record.gif` | Clicking Pawplay → Start recording, typing a few lines, then stopping. |
| `images/replay.gif` | The same code replaying at 25x with the status bar speed control visible. |
| `images/auto.gif` | Auto-replay of a C# file: main method first, then jumping up to add a helper and a `using`. |
| `images/controls.png` | The status bar during playback: pause, time, speed, stop. |

## Publishing

1. Create the GitHub repo **tay-pup/pawplay** (public, empty).
2. Generate `assets/icon.png` and `images/banner.png`.
3. Build the VSIX and upload it at marketplace.visualstudio.com/manage → **+ New extension → Visual Studio Code**.
