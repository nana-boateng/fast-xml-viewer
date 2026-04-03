# Fast XML Viewer

Minimal, framework-free XML viewer built with **Bun** + vanilla JavaScript.

It uses **[@chenglou/pretext](https://github.com/chenglou/pretext)** for fast text measurement so large XML documents can be rendered with virtual scrolling (without DOM measurement in the hot path).

## Features

- Open XML via file picker
- Drag-and-drop XML files
- Paste raw XML text and load
- Fold/unfold nodes
- Expand all / collapse all
- In-place search with highlighted matches and next/prev navigation
- Keyboard navigation (tree-style arrows, Home/End, Space toggle)

## Stack

- Runtime/package manager: **Bun**
- UI: **Vanilla HTML/CSS/JS**
- XML parser: browser-native `DOMParser`
- Measurement/virtualization: `@chenglou/pretext`

## Development

```bash
bun install
bun run dev
```

Then open the local URL Bun prints in the terminal.

## Build

```bash
bun run build
```

Output is written to `dist/`.

## Security and safety notes

- XML is parsed as data (`application/xml`) and parse errors are surfaced.
- `DOCTYPE` and `ENTITY` declarations are rejected.
- Input limits are enforced (file size, character count, depth, node count).
- Render path uses safe DOM APIs (`textContent`/text nodes), not HTML injection.
- CSP is set in `index.html` to keep script/style sources tight.
