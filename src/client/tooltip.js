/**
 * Shared Tooltip and placement for the self-developed DSH plugins.
 *
 * Local copy of the host primitive Tooltip styling (MIT, 0.3.0-rc.3):
 * fixed-position bubble, transform-based sides, data-align edges, preferred
 * side then opposite then perpendicular, 12px viewport margin, hover/focus
 * triggers and Escape dismissal. Use the browser top layer for clipping and
 * stacking while keeping host theme variables inherited from the anchor.
 */

export const TOOLTIP_CSS = `
.dsh-tooltip{
  display:inline-flex;
  align-items:safe center;
  gap:8px;
  position:fixed;
  inset:auto;
  margin:0;
  border:0;
  z-index:100;
  width:max-content;
  box-sizing:border-box;
  max-width:min(50vw, calc(100vw - 24px));
  max-height:calc(100vh - 24px);
  overflow:auto;
  padding:3px 7px;
  border-radius:var(--dsw-radius-sm);
  background:var(--dsw-alias-tooltip-bg);
  color:var(--dsw-alias-tooltip-label);
  font-size:13px;
  line-height:20px;
  white-space:pre-line;
  overflow-wrap:anywhere;
  pointer-events:none;
  animation:dsh-tooltip-in 150ms var(--ds-ease-in-out);
}
:where(html[data-platform='darwin']) .dsh-tooltip{-webkit-app-region:no-drag}
.dsh-tooltip-label{min-width:0}
.dsh-tooltip[data-side='right'],.dsh-tooltip[data-side='left']{transform:translateY(-50%)}
.dsh-tooltip[data-side='bottom']{transform:translateX(-50%)}
.dsh-tooltip[data-side='top']{transform:translate(-50%,-100%)}
.dsh-tooltip[data-side='bottom'][data-align='end']{transform:translateX(-100%)}
.dsh-tooltip[data-side='top'][data-align='end']{transform:translate(-100%,-100%)}
@keyframes dsh-tooltip-in{from{opacity:0}}
@media (prefers-reduced-motion: reduce){.dsh-tooltip{animation:none}}
`

/**
 * Place a bubble around an anchor rectangle without covering it when a side fits.
 * @param {{anchor: {left:number,right:number,top:number,bottom:number}, width:number, height:number, viewportWidth:number, viewportHeight:number, side:'right'|'left'|'top'|'bottom', align:'center'|'end', gap?:number}} input
 */
export function placeTooltip(input) {
  const { anchor, viewportWidth, viewportHeight, side, align } = input
  const gap = typeof input.gap === 'number' ? input.gap : 8
  const margin = 12
  const maxWidth = Math.max(0, viewportWidth - margin * 2)
  const maxHeight = Math.max(0, viewportHeight - margin * 2)
  const width = Math.min(Math.max(0, input.width), maxWidth)
  const height = Math.min(Math.max(0, input.height), maxHeight)
  const clampX = x => Math.max(margin, Math.min(x, viewportWidth - margin - width))
  const clampY = y => Math.max(margin, Math.min(y, viewportHeight - margin - height))
  const opposite = { right: 'left', left: 'right', top: 'bottom', bottom: 'top' }
  const horizontal = side === 'right' || side === 'left'
  const candidates = [side, opposite[side], ...(horizontal ? ['bottom', 'top'] : ['right', 'left'])]
  const positions = {
    right: { left: anchor.right + 10, top: clampY((anchor.top + anchor.bottom - height) / 2) },
    left: { left: anchor.left - 10 - width, top: clampY((anchor.top + anchor.bottom - height) / 2) },
    bottom: { left: clampX(align === 'end' ? anchor.right - width : (anchor.left + anchor.right - width) / 2), top: anchor.bottom + gap },
    top: { left: clampX(align === 'end' ? anchor.right - width : (anchor.left + anchor.right - width) / 2), top: anchor.top - gap - height },
  }
  for (const candidate of candidates) {
    const position = positions[candidate]
    if (position.left >= margin && position.top >= margin && position.left + width <= viewportWidth - margin && position.top + height <= viewportHeight - margin) {
      return { ...position, side: candidate, width, height, overflow: false }
    }
  }
  const fallback = positions[side]
  return { left: clampX(fallback.left), top: clampY(fallback.top), side, width, height, overflow: true }
}

/** Anchor a scrollable surface above the trigger, or below when it fits better. */
export function placeFloating(anchor, width, height, viewportWidth, viewportHeight, topClearance = 0, gap = 8) {
  const margin = 12
  const topEdge = Math.min(viewportHeight - margin, topClearance + margin)
  const bottomEdge = viewportHeight - margin
  const spaceAbove = Math.max(0, Math.min(anchor.top - gap, bottomEdge) - topEdge)
  const spaceBelow = Math.max(0, bottomEdge - Math.max(topEdge, anchor.bottom + gap))
  const above = height <= spaceAbove || (height > spaceBelow && spaceAbove >= spaceBelow)
  const space = above ? spaceAbove : spaceBelow
  const maxHeight = space >= Math.min(44, height) ? space : Math.max(0, bottomEdge - topEdge)
  const measuredHeight = Math.min(height, maxHeight)
  const left = Math.max(margin, Math.min(anchor.left, viewportWidth - margin - width))
  const top = above ? anchor.top - gap - measuredHeight : anchor.bottom + gap
  return { left, top: Math.max(topEdge, Math.min(top, bottomEdge - measuredHeight)), maxHeight }
}

export function mountFloating(anchor, surface, gap = 8) {
  if (!anchor || !surface || typeof window === 'undefined') return undefined
  surface.showPopover?.()
  const fit = () => {
    const frame = parseFloat(window.getComputedStyle(surface).getPropertyValue('--dsh-frame-top-clearance')) || 0
    const { width, height } = surface.getBoundingClientRect()
    const naturalHeight = Math.max(height, surface.scrollHeight + surface.offsetHeight - surface.clientHeight)
    const { left, top, maxHeight } = placeFloating(anchor.getBoundingClientRect(), width, naturalHeight, window.innerWidth, window.innerHeight, frame, gap)
    surface.style.left = left + 'px'
    surface.style.top = top + 'px'
    surface.style.maxHeight = maxHeight + 'px'
    surface.style.visibility = 'visible'
  }
  fit()
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null
  observer?.observe(anchor)
  observer?.observe(surface)
  window.addEventListener('resize', fit)
  window.addEventListener('scroll', fit, true)
  return () => {
    observer?.disconnect()
    window.removeEventListener('resize', fit)
    window.removeEventListener('scroll', fit, true)
    if (surface.isConnected) surface.hidePopover?.()
  }
}

export function createTooltip(React) {
  const h = React.createElement
  const cloneElement = React.cloneElement
  const Fragment = React.Fragment
  let idSequence = 0

  function isClipped(anchor) {
    if (!anchor) return false
    if (anchor.scrollWidth > anchor.clientWidth) return true
    if (typeof anchor.querySelectorAll !== 'function') return false
    for (const el of anchor.querySelectorAll('*')) {
      if (el && el.scrollWidth > el.clientWidth) return true
    }
    return false
  }

  function Tooltip(props) {
    const { label, side = 'right', align = 'center', delayMs = 0, focusDelayMs = 0, gap = 8, disabled = false, onlyWhenClipped = false, maxWidth, children } = props
    const id = typeof React.useId === 'function' ? React.useId() : null
    const [fallbackId] = React.useState(() => 'sc-tooltip-' + ++idSequence)
    const tooltipId = id ? 'sc-tooltip-' + id : fallbackId
    const [visible, setVisible] = React.useState(false)
    const anchorRef = React.useRef(null)
    const bubbleRef = React.useRef(null)
    const triggers = React.useRef({ hover: false, focus: false })
    const timer = React.useRef(null)
    const pointerFocus = React.useRef(false)
    const pointerTimer = React.useRef(null)

    const cancel = () => {
      if (timer.current !== null) { clearTimeout(timer.current); timer.current = null }
    }
    const withdraw = () => {
      cancel()
      triggers.current.hover = false
      triggers.current.focus = false
      setVisible(false)
    }

    React.useEffect(() => {
      if (disabled) withdraw()
      return () => {
        cancel()
        if (pointerTimer.current !== null) { clearTimeout(pointerTimer.current); pointerTimer.current = null }
      }
    }, [disabled])

    React.useEffect(() => {
      if (!visible) return undefined
      if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined
      const onKeyDown = event => {
        if (event && event.key === 'Escape') withdraw()
      }
      const onPointerDown = event => { if (!anchorRef.current?.contains?.(event.target)) withdraw() }
      document.addEventListener('keydown', onKeyDown)
      document.addEventListener('pointerdown', onPointerDown, true)
      return () => {
        document.removeEventListener?.('keydown', onKeyDown)
        document.removeEventListener?.('pointerdown', onPointerDown, true)
      }
    }, [visible])

    React.useEffect(() => {
      if (!visible) return undefined
      const bubble = bubbleRef.current
      const anchor = anchorRef.current
      if (!bubble || !anchor) return undefined
      bubble.showPopover?.()
      const fit = () => {
        if (typeof anchor.getBoundingClientRect !== 'function' || typeof bubble.getBoundingClientRect !== 'function') return
        const rect = anchor.getBoundingClientRect()
        const measured = bubble.getBoundingClientRect()
        const width = measured && measured.width > 0 ? measured.width : (bubble.offsetWidth || 0)
        const height = measured && measured.height > 0 ? measured.height : (bubble.offsetHeight || 0)
        const viewportWidth = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0
        const viewportHeight = typeof window !== 'undefined' && typeof window.innerHeight === 'number' ? window.innerHeight : 0
        const placement = placeTooltip({ anchor: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }, width, height, viewportWidth, viewportHeight, side, align, gap })
        if (bubble.style) {
          const horizontal = placement.side === 'right' || placement.side === 'left'
          const offsetX = horizontal ? 0 : align === 'end' ? placement.width : placement.width / 2
          const offsetY = horizontal ? placement.height / 2 : placement.side === 'top' ? placement.height : 0
          bubble.style.left = (placement.left + offsetX) + 'px'
          bubble.style.top = (placement.top + offsetY) + 'px'
          bubble.style.visibility = 'visible'
        }
        if (bubble.dataset) bubble.dataset.side = placement.side
        else if (typeof bubble.setAttribute === 'function') bubble.setAttribute('data-side', placement.side)
      }
      fit()
      let observer = null
      if (typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(fit)
        observer.observe(bubble)
        observer.observe(anchor)
      }
      const host = typeof window !== 'undefined' ? window : null
      host?.addEventListener?.('resize', fit)
      host?.addEventListener?.('scroll', fit, true)
      return () => {
        if (observer && typeof observer.disconnect === 'function') observer.disconnect()
        host?.removeEventListener?.('resize', fit)
        host?.removeEventListener?.('scroll', fit, true)
        if (bubble.isConnected) bubble.hidePopover?.()
      }
    }, [visible, side, align, gap, maxWidth, label])

    const anchor = Array.isArray(children) ? children[0] : children
    if (!anchor || typeof anchor !== 'object') return anchor
    const anchorProps = anchor.props || {}

    const showNow = () => {
      if (disabled || typeof label !== 'string' || label === '') return
      const el = anchorRef.current
      if (!el) return
      if (onlyWhenClipped && !isClipped(el)) return
      setVisible(true)
    }
    const afterDelay = delay => {
      cancel()
      if (delay > 0) {
        timer.current = setTimeout(() => { timer.current = null; showNow() }, delay)
      } else {
        showNow()
      }
    }
    const chain = (name, run) => event => {
      const own = anchorProps[name]
      if (typeof own === 'function') own(event)
      run(event)
    }
    const mergedRef = el => {
      anchorRef.current = el
      const ref = anchorProps.ref
      if (typeof ref === 'function') ref(el)
      else if (ref && typeof ref === 'object') ref.current = el
    }
    const describedBy = [anchorProps['aria-describedby'], visible ? tooltipId : ''].filter(Boolean).join(' ')
    const propsForAnchor = {
      ref: mergedRef,
      'aria-describedby': describedBy || undefined,
      onPointerEnter: chain('onPointerEnter', event => {
        if (event && event.pointerType === 'touch') return
        if (event && event.pointerType === 'mouse' && typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !window.matchMedia('(any-hover: hover)').matches) return
        triggers.current.hover = true
        afterDelay(delayMs)
      }),
      onPointerLeave: chain('onPointerLeave', () => {
        triggers.current.hover = false
        cancel()
        if (!triggers.current.focus) setVisible(false)
      }),
      onPointerDown: chain('onPointerDown', event => {
        pointerFocus.current = true
        if (pointerTimer.current !== null) clearTimeout(pointerTimer.current)
        pointerTimer.current = setTimeout(() => { pointerFocus.current = false; pointerTimer.current = null }, 0)
        if (event && event.pointerType === 'touch') withdraw()
      }),
      onClick: chain('onClick', () => {
        triggers.current.focus = false
        cancel()
        setVisible(false)
      }),
      onFocus: chain('onFocus', () => {
        if (pointerFocus.current) return
        triggers.current.focus = true
        afterDelay(focusDelayMs)
      }),
      onBlur: chain('onBlur', () => {
        triggers.current.focus = false
        cancel()
        if (!triggers.current.hover) setVisible(false)
      }),
    }
    const bubble = visible && typeof label === 'string' && label !== ''
      ? h('span', {
          ref: bubbleRef,
          id: tooltipId,
          popover: 'manual',
          role: 'tooltip',
          className: 'dsh-tooltip',
          'data-side': side,
          'data-align': align,
          style: { left: 0, top: 0, visibility: 'hidden', ...(maxWidth === undefined ? {} : { maxWidth: 'min(' + maxWidth + 'px, calc(100vw - 24px))' }) },
        }, h('span', { className: 'dsh-tooltip-label' }, label))
      : null
    return h(Fragment, null, cloneElement(anchor, propsForAnchor), bubble)
  }

  return { Tooltip, CSS: TOOLTIP_CSS, placeTooltip, mountFloating }
}
