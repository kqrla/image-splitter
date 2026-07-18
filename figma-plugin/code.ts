type Params = { mode: 'Auto-detect' | 'Manual grid'; cols: number; rows: number; padding: number }
type CropRegion = { x: number; y: number; w: number; h: number }
type RunMsg =
  | { type: 'action'; id: string; params: Partial<Params> }
  | { type: 'resize'; height: number }
  | { type: 'crops-ready'; crops: string[]; regions: CropRegion[]; imageWidth: number; imageHeight: number }

const TOOL_ID = '2a0a5bd6-37e4-4d06-997a-ffb9129fcefe'
const DISPLAY_NAME = 'Image splitter'
const ATTACH_KEY = TOOL_ID + ':params'
const DEFAULTS: Params = { mode: 'Auto-detect', cols: 2, rows: 2, padding: 8 }
let latestParams: Params = DEFAULTS
let isExecuting = false

function finiteNumber(value: unknown, fallback: number): number {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function normalizeParams(input: Partial<Params> | null | undefined): Params {
  const value = input ?? {}
  return {
    mode: ['Auto-detect', 'Manual grid'].includes(String(value.mode))
      ? (String(value.mode) as Params['mode'])
      : DEFAULTS.mode,
    cols: clamp(finiteNumber(value.cols, DEFAULTS.cols), 1, 10),
    rows: clamp(finiteNumber(value.rows, DEFAULTS.rows), 1, 10),
    padding: clamp(finiteNumber(value.padding, DEFAULTS.padding), 0, 64),
  }
}

function htmlEscapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function safeParseParams(s: string): Params | null {
  try {
    const obj = JSON.parse(s)
    if (typeof obj?.mode !== 'string') return null
    return normalizeParams(obj)
  } catch {
    return null
  }
}

function singleSelectedTarget(): SceneNode | null {
  const sel = figma.currentPage.selection
  return sel.length === 1 ? (sel[0] ?? null) : null
}

function pushActionStates(): void {
  const target = singleSelectedTarget()
  const enabled = target != null && !isExecuting
  const status = isExecuting ? 'Processing…' : enabled ? 'Layer selected' : 'Select a layer'
  figma.ui.postMessage({
    type: 'action-state',
    actions: { split: { enabled, label: 'Split image', status } },
  })
}

function refreshSelection(): void {
  if (isExecuting) return
  const target = singleSelectedTarget()
  if (target) {
    const stored = safeParseParams(target.getPluginData(ATTACH_KEY))
    if (stored) {
      latestParams = stored
      figma.ui.postMessage({ type: 'params-change', params: latestParams })
    }
  }
  pushActionStates()
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

let cropResolver:
  | ((data: { crops: string[]; regions: CropRegion[]; imageWidth: number; imageHeight: number }) => void)
  | null = null

async function runSplit(params: Params, target: SceneNode): Promise<void> {
  isExecuting = true
  pushActionStates()
  const notifs: Array<{ cancel: () => void }> = []
  const notify = (msg: string) => {
    for (const n of notifs) { try { n.cancel() } catch { /* ok */ } }
    notifs.length = 0
    const h = figma.notify(msg, { timeout: 60000 })
    notifs.push(h)
  }
  try {
    notify('Exporting layer…')
    let bytes: Uint8Array
    try {
      bytes = await target.exportAsync({ format: 'PNG' })
    } catch {
      figma.notify('Could not export this layer as an image', { error: true })
      return
    }

    notify(params.mode === 'Auto-detect' ? 'Detecting objects…' : 'Splitting…')

    figma.ui.postMessage({
      type: 'process-image',
      bytes: Array.from(bytes),
      mode: params.mode,
      cols: params.cols,
      rows: params.rows,
      padding: params.padding,
    })

    const { crops, regions, imageWidth, imageHeight } = await new Promise<{
      crops: string[]
      regions: CropRegion[]
      imageWidth: number
      imageHeight: number
    }>((resolve) => {
      cropResolver = resolve
    })
    cropResolver = null

    if (crops.length === 0) {
      figma.notify('No separate objects found — try Manual grid mode', { error: true })
      return
    }

    notify(`Placing ${crops.length} piece${crops.length === 1 ? '' : 's'}…`)

    const parentNode = target.parent
    if (!parentNode || !('appendChild' in parentNode)) {
      figma.notify('Cannot place results here', { error: true })
      return
    }

    const scaleX = target.width / imageWidth
    const scaleY = target.height / imageHeight
    const isGrid = params.mode === 'Manual grid'

    const resultFrame = figma.createFrame()
    resultFrame.name = (target.name || 'Image') + ' (split)'
    resultFrame.fills = []
    resultFrame.clipsContent = false

    if (isGrid) {
      resultFrame.resize(Math.max(1, Math.round(imageWidth * scaleX)), Math.max(1, Math.round(imageHeight * scaleY)))
    } else {
      const totalW = regions.reduce((s, r) => s + Math.round(r.w * scaleX), 0) + (crops.length - 1) * 12
      const totalH = Math.max(...regions.map(r => Math.round(r.h * scaleY)))
      resultFrame.resize(Math.max(1, totalW), Math.max(1, totalH))
    }

    ;(parentNode as FrameNode).appendChild(resultFrame)
    resultFrame.x = target.x + target.width + 32
    resultFrame.y = target.y

    let cursorX = 0
    for (let i = 0; i < crops.length; i++) {
      const region = regions[i]
      const nodeW = Math.max(1, Math.round(region.w * scaleX))
      const nodeH = Math.max(1, Math.round(region.h * scaleY))
      const imgHandle = figma.createImage(base64ToBytes(crops[i]))
      const rect = figma.createRectangle()
      rect.name = (target.name || 'Image') + ' ' + String(i + 1)
      rect.resize(nodeW, nodeH)
      rect.fills = [{ type: 'IMAGE', scaleMode: 'FILL', imageHash: imgHandle.hash }]
      resultFrame.appendChild(rect)
      if (isGrid) {
        rect.x = Math.round(region.x * scaleX)
        rect.y = Math.round(region.y * scaleY)
      } else {
        rect.x = cursorX
        rect.y = 0
        cursorX += nodeW + 12
      }
    }

    if (!isGrid) {
      resultFrame.resize(Math.max(1, cursorX - 12), resultFrame.height)
    }

    target.setPluginData(ATTACH_KEY, JSON.stringify(params))
    resultFrame.setRelaunchData({ [TOOL_ID]: DISPLAY_NAME })
    figma.root.setRelaunchData({ [TOOL_ID]: DISPLAY_NAME })
    for (const n of notifs) { try { n.cancel() } catch { /* ok */ } }
    figma.viewport.scrollAndZoomIntoView([resultFrame])
    figma.notify(`Split into ${crops.length} piece${crops.length === 1 ? '' : 's'}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    figma.notify(message, { error: true })
    throw error
  } finally {
    for (const n of notifs) { try { n.cancel() } catch { /* ok */ } }
    isExecuting = false
    pushActionStates()
  }
}

const initialTarget = singleSelectedTarget()
const initialStored = initialTarget ? safeParseParams(initialTarget.getPluginData(ATTACH_KEY)) : null
const initialParams: Params = initialStored ?? DEFAULTS
latestParams = initialParams

let html = __html__
html = html.replace(/(id="mode"[^>]*\bvalue=")[^"]*(")/, '$1' + htmlEscapeAttribute(String(initialParams.mode)) + '$2')
html = html.replace(/(id="cols"[^>]*\bvalue=")[^"]*(")/, '$1' + htmlEscapeAttribute(String(initialParams.cols)) + '$2')
html = html.replace(/(id="rows"[^>]*\bvalue=")[^"]*(")/, '$1' + htmlEscapeAttribute(String(initialParams.rows)) + '$2')
html = html.replace(/(id="padding"[^>]*\bvalue=")[^"]*(")/, '$1' + htmlEscapeAttribute(String(initialParams.padding)) + '$2')

figma.root.setRelaunchData({ [TOOL_ID]: DISPLAY_NAME })
figma.showUI(html, { width: 280, height: 320 })
pushActionStates()
figma.on('selectionchange', refreshSelection)

figma.ui.onmessage = (msg: RunMsg) => {
  if (msg.type === 'resize') {
    figma.ui.resize(280, Math.max(120, Math.min(900, Math.round(msg.height))))
    return
  }
  if (msg.type === 'crops-ready') {
    if (cropResolver) {
      cropResolver({ crops: msg.crops, regions: msg.regions, imageWidth: msg.imageWidth, imageHeight: msg.imageHeight })
    }
    return
  }
  if (msg.type === 'action' && msg.id === 'split') {
    const target = singleSelectedTarget()
    if (!target || isExecuting) return
    latestParams = normalizeParams(msg.params)
    void runSplit(latestParams, target)
    return
  }
}
