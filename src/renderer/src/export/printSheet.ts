import grainUrl from '@/assets/grain-pine.png'

const PAPER = '#f2d27c'
const PAPER2 = '#ebc568'
const PINE = '#17423a'
const GREEN = '#5b9a7e'
const FONT = '"Schibsted Grotesk Variable", "Schibsted Grotesk", Arial, sans-serif'

export interface SheetItem {
  symbol: string
  numeral: string
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function crop(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.beginPath()
  ctx.moveTo(x - 12, y)
  ctx.lineTo(x + 12, y)
  ctx.moveTo(x, y - 12)
  ctx.lineTo(x, y + 12)
  ctx.stroke()
}

/** Druckbogen im Riso-Look als PNG */
export async function printSheet(items: SheetItem[], title: string, pattern: string | null): Promise<Uint8Array> {
  await Promise.all([
    document.fonts.load(`italic 800 40px ${FONT}`),
    document.fonts.load(`700 20px ${FONT}`),
    document.fonts.load(`800 20px ${FONT}`)
  ]).catch(() => undefined)

  const W = 1600
  const cardW = 200
  const cardH = 118
  const gap = 34
  const perRow = Math.max(1, Math.floor((W - 160 + gap) / (cardW + gap)))
  const rows = Math.max(1, Math.ceil(items.length / perRow))
  const H = 330 + rows * (cardH + gap) + (pattern ? 90 : 30)

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  const grain = await loadImage(grainUrl)
  if (grain) {
    const pat = ctx.createPattern(grain, 'repeat')
    if (pat) {
      ctx.fillStyle = pat
      ctx.fillRect(0, 0, W, H)
    }
  }

  ctx.strokeStyle = PINE
  ctx.lineWidth = 3
  crop(ctx, 36, 36)
  crop(ctx, W - 36, 36)
  crop(ctx, 36, H - 36)
  crop(ctx, W - 36, H - 36)

  // Kopf
  ctx.textBaseline = 'alphabetic'
  ctx.font = `italic 800 30px ${FONT}`
  ctx.fillStyle = PINE
  ctx.fillText('chordwatcher', 80, 104)
  ctx.font = `700 22px ${FONT}`
  const date = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const right = `${title} · ${date}`
  ctx.fillText(right, W - 80 - ctx.measureText(right).width, 104)
  ctx.fillRect(80, 128, W - 160, 3)

  // Überschrift mit Register-Versatz
  ctx.font = `800 104px ${FONT}`
  ctx.fillStyle = GREEN
  ctx.fillText('verlauf', 80 + 5, 244 + 4)
  ctx.fillStyle = PINE
  ctx.fillText('verlauf', 80, 244)

  // Druckbögen
  items.forEach((it, i) => {
    const r = Math.floor(i / perRow)
    const c = i % perRow
    const x = 80 + c * (cardW + gap)
    const y = 300 + r * (cardH + gap)
    ctx.fillStyle = i === items.length - 1 ? PINE : GREEN
    ctx.fillRect(x + 7, y + 7, cardW, cardH)
    ctx.fillStyle = PAPER2
    ctx.fillRect(x, y, cardW, cardH)
    ctx.strokeStyle = PINE
    ctx.lineWidth = 3
    ctx.strokeRect(x + 1.5, y + 1.5, cardW - 3, cardH - 3)
    ctx.fillStyle = PINE
    let size = 48
    ctx.font = `italic 800 ${size}px ${FONT}`
    while (ctx.measureText(it.symbol).width > cardW - 36 && size > 22) {
      size -= 2
      ctx.font = `italic 800 ${size}px ${FONT}`
    }
    ctx.fillText(it.symbol, x + 18, y + 62)
    ctx.font = `700 22px ${FONT}`
    ctx.fillText(it.numeral, x + 18, y + 96)
  })

  if (pattern) {
    const y = 300 + rows * (cardH + gap) + 30
    ctx.font = `italic 800 26px ${FONT}`
    const w = ctx.measureText(pattern).width + 44
    ctx.save()
    ctx.translate(80, y)
    ctx.rotate(-0.035)
    ctx.fillStyle = GREEN
    ctx.beginPath()
    ctx.roundRect(0, 0, w, 50, 25)
    ctx.fill()
    ctx.fillStyle = PINE
    ctx.fillText(pattern, 22, 34)
    ctx.restore()
  }

  const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'))
  return new Uint8Array(await blob.arrayBuffer())
}
