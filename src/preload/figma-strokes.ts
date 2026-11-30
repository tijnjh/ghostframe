/**
 * "Figma strokes" for the site iframe: makes CSS borders lay out like Figma's inside strokes.
 *
 * A CSS border sits between the box edge and the padding, so it adds to the element's size and
 * pushes the content in. A Figma inside stroke is painted over the padding and takes no space.
 * Shrinking each bordered side's padding by its border width gives the box Figma's size and
 * content position, while the border itself (and its hover/focus colours) stays live.
 *
 * Sides whose padding is smaller than the border (dividers, unpadded inputs, avatars) can't be
 * compensated this way and are left alone.
 */

const SIDES = ['top', 'right', 'bottom', 'left'] as const

/** Per touched element: its original inline padding (value + priority) and what we set. */
const touched = new Map<HTMLElement, { original: [string, string][], applied: (string | null)[] }>()

let enabled = false
let observer: MutationObserver | null = null
let timer = 0

function restore(): void {
  for (const [el, { original, applied }] of touched) {
    SIDES.forEach((side, i) => {
      const prop = `padding-${side}`
      // Leave it if the page has since written its own value.
      if (applied[i] === null || el.style.getPropertyValue(prop) !== applied[i]) return
      const [value, priority] = original[i]
      if (value) el.style.setProperty(prop, value, priority)
      else el.style.removeProperty(prop)
    })
  }
  touched.clear()
}

function apply(): void {
  observer?.disconnect()
  restore()

  // Read everything first, then write, so the browser lays out once instead of per element.
  const plan: [HTMLElement, (string | null)[]][] = []
  for (const el of document.querySelectorAll<HTMLElement>('body *')) {
    if (!(el instanceof HTMLElement)) continue
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.display === 'contents') continue
    if (cs.display.startsWith('table') && cs.borderCollapse === 'collapse') continue
    let changed = false
    const pads = SIDES.map((side) => {
      const style = cs.getPropertyValue(`border-${side}-style`)
      const border = style === 'none' || style === 'hidden' ? 0 : Number.parseFloat(cs.getPropertyValue(`border-${side}-width`))
      const padding = Number.parseFloat(cs.getPropertyValue(`padding-${side}`))
      if (!(border > 0) || padding < border) return null
      changed = true
      return `${padding - border}px`
    })
    if (changed) plan.push([el, pads])
  }
  for (const [el, pads] of plan) {
    const original = SIDES.map(side => [el.style.getPropertyValue(`padding-${side}`), el.style.getPropertyPriority(`padding-${side}`)] as [string, string])
    pads.forEach((pad, i) => {
      if (pad !== null) el.style.setProperty(`padding-${SIDES[i]}`, pad, 'important')
    })
    touched.set(el, { original, applied: pads })
  }

  if (enabled) observe()
}

function schedule(): void {
  clearTimeout(timer)
  timer = window.setTimeout(apply, 100)
}

function observe(): void {
  observer ??= new MutationObserver(schedule)
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'open', 'hidden'] })
}

export function setFigmaStrokes(on: boolean): void {
  if (on === enabled) return
  enabled = on
  clearTimeout(timer)
  if (on) {
    window.addEventListener('resize', schedule)
    if (document.body) apply()
    else document.addEventListener('DOMContentLoaded', apply, { once: true })
  }
  else {
    window.removeEventListener('resize', schedule)
    observer?.disconnect()
    restore()
  }
}
