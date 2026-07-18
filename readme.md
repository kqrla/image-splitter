# Image Splitter

Split images into separate pieces — either by **auto-detecting** distinct objects in the image, or by splitting into a **manual grid** of rows and columns.

Available as a **Figma plugin** and a **standalone web app** (zero dependencies, runs entirely in the browser).

## How it works

### Auto-detect mode
Drops your image onto a canvas, analyzes pixel data to find connected non-transparent/non-white regions using flood-fill, and crops each detected object into its own image — with configurable padding around each piece.

### Manual grid mode
Divides the image into an exact grid of rows × columns, producing one cropped image per cell.

## Quick start

### Web app
Open `web/index.html` in any modern browser. No build step, no server, no dependencies.

1. Drag and drop an image (or click to upload)
2. Choose **Auto-detect** or **Manual grid**
3. Adjust settings (padding, rows, columns)
4. Click **Split image**
5. Download individual pieces or all at once

### Figma plugin
The plugin is deployed inside Figma. Select any layer, open Image Splitter from the Tools panel, configure, and split.

## Project structure

```
├── readme.md              # You are here
├── features.md            # Feature list
├── usecases.md            # Use case examples
├── underthehood.md        # Technical deep-dive with diagrams
├── roadmap.md             # Planned improvements
├── figma-plugin/          # Figma plugin source
│   ├── manifest.json
│   ├── code.ts
│   └── ui.html
└── web/                   # Standalone web app
    └── index.html
```

## Tech stack

- **Web app**: Vanilla HTML/CSS/JS, Canvas API, zero dependencies
- **Figma plugin**: TypeScript, Figma Plugin API, PropsKit UI components
- **Image analysis**: Connected-component labeling via BFS flood-fill
- **No server**: All processing happens client-side in the browser

## License

MIT
