# Features

## Core splitting modes

### Auto-detect
- Automatically identifies separate objects/assets in a single image
- Uses connected-component analysis on pixel data
- Filters out background (transparent and near-white pixels)
- Ignores tiny fragments (< 0.5% of image area) to avoid noise
- Configurable padding around each detected object (0–64px)
- Results sorted top-to-bottom, left-to-right

### Manual grid
- Split into exact rows × columns (1–10 each direction)
- Pixel-perfect cell boundaries with no overlap or gaps
- Great for sprite sheets, texture atlases, and evenly spaced assets

## Image handling
- Supports PNG, JPG, and WebP input
- Outputs individual PNG files for each piece
- Preserves transparency in auto-detect mode
- Processes images entirely client-side (nothing uploaded to any server)

## Web app features
- Drag-and-drop or click-to-upload
- Live preview with checkerboard transparency background
- Real-time control updates (sliders with value readout)
- Context-aware UI: shows only relevant controls per mode
- Individual download per piece
- "Download all" button for batch export
- Responsive dark-themed UI
- Zero dependencies, single HTML file

## Figma plugin features
- Works on any selected layer (frames, groups, images, components)
- Exports the layer as PNG, processes, and places results on canvas
- Results placed in a new frame next to the original
- Each piece becomes its own image-filled rectangle
- Remembers settings per layer (params persistence via plugin data)
- Relaunch support — reopen the plugin from any previously split layer
- Status feedback via Figma notifications
- Auto-scrolls viewport to show results

## Performance
- Downsamples large images to 512px for analysis (full resolution for final crops)
- BFS flood-fill is O(n) — processes a 4K image in under a second
- Parallel crop export using Promise.all
