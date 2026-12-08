import { Paint, Rect, type App } from 'leafer-ui'

const darkApps = new WeakSet<object>()
type PaintTarget = Parameters<typeof Paint.fill>[1]
type RenderOptions = Parameters<typeof Paint.fill>[3]
type ColorRole = 'text' | 'stroke' | 'connector' | 'surface' | 'board' | 'paper' | 'paper-ink'

export function setCanvasDarkMode(app: App, dark: boolean) {
  if (dark === darkApps.has(app)) return
  if (dark) darkApps.add(app)
  else darkApps.delete(app)
  app.forceRender()
}

export function canvasUsesDarkColors(target: PaintTarget, options: RenderOptions) {
  return Boolean(target.app && darkApps.has(target.app) && !options.exporting && !options.snapshot && !options.shape)
}

export function displayColor(color: string, role?: ColorRole): string
export function displayColor(color: string | undefined, role?: ColorRole): string | undefined
export function displayColor(color: string | undefined, role: ColorRole = 'text') {
  if (!color || /^(?:none|transparent|currentcolor|light-dark\()/i.test(color)) return color
  return `light-dark(${color}, ${mapCanvasColor(color, role)})`
}

const mappedColors = new Map<string, string>()
const colorSamples = new Map<string, { channels: [number, number, number]; alpha: number }>()
let colorSample: CanvasRenderingContext2D | null | undefined

function readColor(color: string) {
  const cached = colorSamples.get(color)
  if (cached) return cached
  if (colorSample === undefined && typeof document !== 'undefined') colorSample = document.createElement('canvas').getContext('2d')
  if (!colorSample) return undefined
  colorSample.fillStyle = '#abcdef'
  colorSample.fillStyle = color
  const normalized = colorSample.fillStyle
  const hex = /^#([a-f0-9]{6})$/i.exec(normalized)?.[1]
  const parts = hex
    ? [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16))
    : /^rgba?\(/.test(normalized) ? normalized.match(/\d*\.?\d+/g)?.map(Number) : undefined
  if (!parts || (normalized === '#abcdef' && color.toLowerCase() !== '#abcdef')) return undefined
  const [red = 0, green = 0, blue = 0, alpha = 1] = parts
  const sample = { channels: [red, green, blue] as [number, number, number], alpha }
  if (colorSamples.size >= 4096) colorSamples.clear()
  colorSamples.set(color, sample)
  return sample
}

export function lightNotePaper(fill: unknown, opacity = 1) {
  if (typeof fill !== 'string') return false
  const sample = readColor(fill)
  if (!sample || sample.alpha * opacity < 0.7) return false
  const [red, green, blue] = sample.channels
  return red * 0.2126 + green * 0.7152 + blue * 0.0722 >= 175
}

function isNote(target?: PaintTarget | null) {
  return target?.name === 'note' || target?.data?.kind === 'note'
}

export function canvasTextRole(target: PaintTarget) {
  const parent = target.parent as PaintTarget | undefined
  return isNote(parent) && lightNotePaper(parent?.fill, parent?.opacity) ? 'paper-ink' : 'text'
}

function canvasFillRole(target: PaintTarget) {
  if (target.tag === 'Text') return canvasTextRole(target)
  return isNote(target) && lightNotePaper(target.fill, target.opacity) ? 'paper' : 'surface'
}

function canvasStrokeRole(target: PaintTarget) {
  return ['connector', 'template-edge'].includes(String(target.data?.kind || target.name)) ? 'connector' : 'stroke'
}

export function mapCanvasColor(color: string, role: ColorRole) {
  const key = role + color
  const cached = mappedColors.get(key)
  if (cached !== undefined) return cached
  const sample = readColor(color)
  if (!sample) return color
  const { channels, alpha } = sample
  const [red, green, blue] = channels
  if (role === 'paper' && red === 255 && green === 242 && blue === 168) return `rgba(233,202,125,${alpha})`
  const minimum = Math.min(...channels), maximum = Math.max(...channels)
  const center = (minimum + maximum) / 2
  const chroma = maximum - minimum
  const darkness = 255 - center
  const light = {
    text: 242 - center * 0.06,
    stroke: 158 + chroma * 0.12,
    connector: 112 + chroma * 0.20,
    surface: 42 + darkness * 0.09 + chroma * 0.23,
    board: 25 + darkness * 0.10 + chroma * 0.09,
    paper: 195 + center * 0.07,
    'paper-ink': 37 + center * 0.05,
  }[role]
  const halfRange = (maximum - minimum) / 2
  const saturation = role === 'board' || role === 'paper-ink' ? 0.30 : 0.57
  const scale = halfRange ? Math.min(saturation, (255 - light) / halfRange, light / halfRange) : 0
  const result = `rgba(${channels.map(channel => Math.round(light + (channel - center) * scale)).join(',')},${alpha})`
  if (mappedColors.size >= 4096) mappedColors.clear()
  mappedColors.set(key, result)
  return result
}

// Paint is Leafer's rendering extension point. Scope the palette to the live app
// and leave the model, hit tests, snapshots, gradients, and decoded images intact.
const fill = Paint.fill
Paint.fill = (color, target, canvas, options) => {
  fill(canvasUsesDarkColors(target, options) ? mapCanvasColor(color, canvasFillRole(target)) : color, target, canvas, options)
}
const fills = Paint.fills
Paint.fills = (paints, target, canvas, options) => {
  const role = canvasFillRole(target)
  fills(canvasUsesDarkColors(target, options)
    ? paints.map(paint => !paint.image && typeof paint.style === 'string' ? { ...paint, style: mapCanvasColor(paint.style, role) } : paint)
    : paints, target, canvas, options)
}
const stroke = Paint.stroke
Paint.stroke = (color, target, canvas, options) => {
  stroke(typeof color === 'string' && canvasUsesDarkColors(target, options) ? mapCanvasColor(color, canvasStrokeRole(target)) : color, target, canvas, options)
}

// Simple rectangles bypass Paint in Leafer. Adapt only the drawing calls in
// that path so the rectangle's fill, stroke, and history remain authoritative.
const drawRect = Rect.prototype.__drawFast
Rect.prototype.__drawFast = function (canvas, options) {
  if (!canvasUsesDarkColors(this, options)) {
    drawRect.call(this, canvas, options)
    return
  }
  const palette = Object.create(canvas) as typeof canvas
  Object.defineProperty(palette, 'fillStyle', {
    get: () => canvas.fillStyle,
    set: (color: string | object) => {
      canvas.fillStyle = typeof color === 'string' ? mapCanvasColor(color, canvasFillRole(this)) : color
    },
  })
  palette.setStroke = (color, ...settings) => {
    canvas.setStroke(typeof color === 'string' ? mapCanvasColor(color, canvasStrokeRole(this)) : color, ...settings)
  }
  drawRect.call(this, palette, options)
}
