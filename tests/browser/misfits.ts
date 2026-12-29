/**
 * Everything on the page that does not fit a phone, in words. Runs inside the page, so it may use nothing from outside.
 *
 * A target counts with the whole area that answers to a finger, not with the box that is drawn: a small circle with
 * a wide ::after around it is fine, and so is a check box inside a tall label.
 */
export function misfits(options: { root: string; finger: number; print: number }): string[] {
  const { root: selector, finger, print } = options
  /** Five or six cards side by side leave a strip of each, and that has to do. */
  const CARD_STRIP = 30
  const out = new Set<string>()
  const width = document.documentElement.clientWidth
  const root = document.querySelector<HTMLElement>(selector)
  if (!root) return [`nothing on the page matches ${selector}`]
  if (document.documentElement.scrollWidth > width + 1)
    out.add(`the page is ${document.documentElement.scrollWidth} px wide, the screen only ${width}`)
  if (root.scrollWidth > root.clientWidth + 1)
    out.add(`the content is ${root.scrollWidth} px wide, there is room for ${root.clientWidth}`)

  const text = (e: Element) =>
    (e.getAttribute('aria-label') ?? e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)
  const name = (e: Element) => {
    const cls = (e.getAttribute('class') ?? '').split(' ').filter(Boolean).slice(0, 2)
    return `${[e.tagName.toLowerCase(), ...cls].join('.')} "${text(e)}"`
  }
  const unseen = (e: Element) => {
    if (
      !e.checkVisibility({
        contentVisibilityAuto: true,
        opacityProperty: true,
        visibilityProperty: true,
      })
    )
      return true
    for (let p: Element | null = e; p && p !== root; p = p.parentElement)
      if (getComputedStyle(p).clipPath !== 'none') return true
    return false
  }
  const scrollsSideways = (e: Element) => {
    for (let p = e.parentElement; p && p !== root; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX
      if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth) return true
    }
    return false
  }
  const answers = (e: Element, x: number, y: number) => {
    const hit = document.elementFromPoint(x, y)
    if (!hit) return false
    if (e === hit || e.contains(hit)) return true
    const label = hit.closest('label')
    return !!label && (label.contains(e) || label.htmlFor === e.id)
  }
  /** The longest stretch along a line on which a finger reaches the element, and the middle of it. */
  const stretch = (e: Element, from: number, to: number, at: (i: number) => [number, number]) => {
    let best = 0
    let middle = (from + to) / 2
    let start = from
    for (let i = from; i <= to + 1; i++) {
      if (i <= to && answers(e, ...at(i))) continue
      if (i - start > best) {
        best = i - start
        middle = (start + i) / 2
      }
      start = i + 1
    }
    return [best, middle] as const
  }
  /** Cards overlap to the side and from below, and small circles have a wide halo: so look for the free part, a bit beyond the box. */
  const free = (e: Element) => {
    const b = e.getBoundingClientRect()
    const beyond = finger / 2
    const across = (y: number) =>
      stretch(e, Math.floor(b.left - beyond), Math.ceil(b.right + beyond), (i) => [i, y])
    const down = (x: number) =>
      stretch(e, Math.floor(b.top - beyond), Math.ceil(b.bottom + beyond), (i) => [x, i])
    const [, column] = across(b.top + b.height / 4)
    const [h, middle] = down(column)
    const [w] = across(middle)
    return { w, h, middle }
  }

  for (const e of root.querySelectorAll('*')) {
    if (e.closest('svg') || e.closest('.vh')) continue
    const b = e.getBoundingClientRect()
    if (!b.width || !b.height || unseen(e)) continue
    if ((b.right > width + 1.5 || b.left < -1.5) && !scrollsSideways(e))
      out.add(
        `sticks out of the screen, ${Math.round(b.left)} to ${Math.round(b.right)}: ${name(e)}`,
      )
    const style = getComputedStyle(e)
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())) {
      const size = Number.parseFloat(style.fontSize)
      if (size < print) out.add(`print of ${size} px: ${name(e)}`)
      if (style.overflowX === 'hidden' && e.scrollWidth > e.clientWidth + 2)
        out.add(`text cut off: ${name(e)}`)
    }
    if (!e.matches('button, a[href], summary, input, select, textarea, [role="button"]')) continue
    // a link inside a sentence is as tall as the line, as everywhere
    if (e.tagName === 'A' && style.display === 'inline') continue
    if ((e as HTMLButtonElement).disabled) continue
    e.scrollIntoView({ block: 'center', inline: 'nearest' })
    const { w, h, middle } = free(e)
    const card = e.matches('.card, .d-card')
    if (w < (card ? CARD_STRIP : finger) || h < finger)
      out.add(`only ${w} by ${h} px for a finger: ${name(e)}`)
    if (card && !answers(e, b.left + CARD_STRIP / 2, middle))
      out.add(`covered where people aim: ${name(e)}`)
  }
  return [...out]
}
