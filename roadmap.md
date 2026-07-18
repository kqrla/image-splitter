# Roadmap

Planned improvements and ideas for future versions.

## Near-term

- [ ] **Adjustable background threshold** — let users tune the white/transparency detection sensitivity instead of hardcoded values (alpha > 20, RGB > 230)
- [ ] **Merge nearby objects** — option to merge components that are within N pixels of each other, useful for multi-part assets that should stay together
- [ ] **ZIP download** — bundle all pieces into a single ZIP file instead of triggering multiple individual downloads
- [ ] **SVG output** — option to wrap each crop in an SVG for scalable use
- [ ] **Custom background color detection** — detect and filter backgrounds that aren't white (e.g., solid blue, grey)

## Mid-term

- [ ] **Preview before split** — overlay detected bounding boxes on the image before committing, so users can verify the detection
- [ ] **Manual region adjustment** — drag to resize or merge detected regions before splitting
- [ ] **Batch processing** — upload multiple images and split them all with the same settings
- [ ] **Name template** — configurable naming pattern for output files (e.g., `{filename}_{row}_{col}.png`)
- [ ] **JPEG / WebP output** — choose output format and quality, not just PNG
- [ ] **Trim whitespace** — option to trim remaining whitespace from each cropped piece

## Longer-term

- [ ] **Smart detection with edge detection** — use Sobel/Canny edge detection for more accurate object boundaries on complex backgrounds
- [ ] **Irregular shapes** — crop to the actual silhouette (transparent outside the object) instead of rectangular bounding boxes
- [ ] **Content-aware splitting** — detect grid lines, gutters, or dividers in the image and split along them automatically
- [ ] **PWA support** — make the web app installable with offline support
- [ ] **Figma plugin: live preview** — show bounding box overlays on the canvas before splitting
- [ ] **CLI tool** — Node.js command-line version for scripted/batch workflows

## Community ideas

Have a feature request? Open an issue!
