# Under the Hood

A technical deep-dive into how Image Splitter works, from pixel analysis to final output.

## Architecture overview

```mermaid
flowchart LR
    A[User uploads image] --> B{Split mode?}
    B -->|Auto-detect| C[Downsample for analysis]
    B -->|Manual grid| D[Calculate grid cells]
    C --> E[Build foreground mask]
    E --> F[BFS connected-component labeling]
    F --> G[Filter small components]
    G --> H[Compute bounding boxes]
    H --> I[Scale regions to original resolution]
    D --> J[Define cell regions]
    I --> K[Crop each region from full-res image]
    J --> K
    K --> L[Export as PNGs]
```

## Auto-detect pipeline

The auto-detect algorithm runs in four stages:

### 1. Downsampling

Large images are downsampled to a maximum of 512px on the longest side before analysis. This makes the flood-fill tractable on images of any size while preserving the spatial layout of objects. Final crops always use the original full-resolution image.

```mermaid
flowchart TD
    A[Original image\n4000 × 3000] --> B[Scale factor\nmin 1.0 , 512/4000 = 0.128]
    B --> C[Analysis canvas\n512 × 384]
    C --> D[Pixel analysis runs here]
    D --> E[Regions scaled back\n÷ 0.128 to original coords]
```

### 2. Foreground masking

Every pixel is classified as foreground or background using two criteria:

```
foreground = (alpha > 20) AND NOT (R > 230 AND G > 230 AND B > 230)
```

- **Alpha threshold (> 20)**: Filters out transparent or nearly-transparent pixels. This handles PNG transparency and anti-aliased edges.
- **White threshold (230, 230, 230)**: Filters out white and near-white backgrounds. This catches JPEG images where the background isn't transparent but is white/off-white.

The result is a binary mask — a `Uint8Array` with `1` for foreground and `0` for background.

### 3. Connected-component labeling (BFS flood-fill)

This is the core detection algorithm. It finds groups of connected foreground pixels — each group is a separate "object" in the image.

```mermaid
flowchart TD
    A[Initialize labels array to -1] --> B[Scan pixels left-to-right, top-to-bottom]
    B --> C{Pixel is foreground\nAND unlabeled?}
    C -->|No| B
    C -->|Yes| D[Start new component]
    D --> E[BFS: enqueue pixel]
    E --> F[Dequeue pixel, label it]
    F --> G[Check 4 neighbors\nup/down/left/right]
    G --> H{Neighbor is foreground\nAND unlabeled?}
    H -->|Yes| I[Enqueue neighbor]
    H -->|No| J[Skip]
    I --> F
    J --> F
    F --> K{Queue empty?}
    K -->|No| F
    K -->|Yes| L[Record component\nbounding box + pixel count]
    L --> B
```

**Key implementation details:**

- Uses a flat `Int32Array` as the BFS queue (pre-allocated to image size) — avoids garbage collection from push/pop on a regular array
- 4-connectivity (not 8) — diagonal-only connections don't merge components, which matches how most asset sheets are arranged
- Tracks bounding box (`minX`, `minY`, `maxX`, `maxY`) and pixel count during the BFS — no second pass needed
- Labels array is `Int32Array` initialized to `-1` — each labeled pixel stores its component index

**Complexity**: O(n) where n = total pixels. Each pixel is visited at most twice (once in the scan, once in BFS). Memory is O(n) for the mask, labels, and queue arrays.

### 4. Filtering and bounding boxes

Components with fewer than 0.5% of total pixels are discarded. This eliminates:
- Dust/noise artifacts
- Anti-aliasing fragments between closely spaced objects
- Stray marks or scanning artifacts

The remaining components get padding added to their bounding boxes (user-configurable, 0–64px), clamped to image bounds. Regions are sorted top-to-bottom, then left-to-right.

## Manual grid pipeline

Much simpler — pure arithmetic division:

```
cellWidth  = imageWidth  / columns
cellHeight = imageHeight / rows

for each (row, col):
    x = round(col * cellWidth)
    y = round(row * cellHeight)
    w = round((col + 1) * cellWidth) - x
    h = round((row + 1) * cellHeight) - y
```

Rounding is done per-edge (not per-size) to avoid 1px gaps or overlaps from accumulated floating-point error.

## Cropping and export

```mermaid
flowchart LR
    A[Full-res source canvas] --> B[For each region]
    B --> C[Create crop canvas\nregion.w × region.h]
    C --> D[drawImage with\nsource rect → dest rect]
    D --> E[canvas.toBlob PNG]
    E --> F[Object URL for download]
```

All regions are cropped in parallel using `Promise.all`. Each crop uses `drawImage()` with source rectangle parameters to extract exactly the needed pixels — no intermediate full-size copies.

## Figma plugin architecture

The Figma plugin has a split architecture mandated by the Plugin API:

```mermaid
flowchart TD
    subgraph Sandbox ["code.ts (Plugin sandbox)"]
        A[Export selected layer as PNG bytes] --> B[Send bytes to UI iframe]
        E[Receive cropped base64 PNGs] --> F[Create image handles via figma.createImage]
        F --> G[Create rectangles with image fills]
        G --> H[Place in result frame on canvas]
    end
    subgraph UI ["ui.html (Browser iframe)"]
        B --> C[Decode PNG, run analysis/grid]
        C --> D[Crop regions, encode as base64]
        D --> E
    end
```

**Why this split?** The Plugin API sandbox has no Canvas API or image decoding — it can create images from bytes and set them as fills, but can't read or manipulate pixels. The UI iframe is a standard browser environment with full Canvas API access. So the flow is:

1. **Sandbox** exports the selected Figma layer as PNG bytes
2. **UI iframe** decodes the image, runs the detection/grid algorithm, crops each region, and encodes crops as base64 PNG
3. **Sandbox** receives the base64 strings, converts to `Uint8Array`, creates Figma image handles, and places them as fills on new rectangle nodes

Messages between sandbox and iframe use `figma.ui.postMessage` / `parent.postMessage` with structured `{ type, ... }` payloads.

## Performance characteristics

| Image size | Analysis time | Crop time | Total |
|-----------|--------------|-----------|-------|
| 1000 × 1000 | ~15ms | ~30ms | ~50ms |
| 4000 × 3000 | ~20ms (downsampled to 512) | ~80ms | ~120ms |
| 8000 × 6000 | ~25ms (downsampled to 512) | ~200ms | ~250ms |

The bottleneck is always cropping and PNG encoding, not analysis — because analysis runs on the downsampled image while crops use full resolution.
