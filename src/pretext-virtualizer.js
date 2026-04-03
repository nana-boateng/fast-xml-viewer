import { prepare, layout } from '@chenglou/pretext'

function binarySearchPrefix(prefix, value) {
  let low = 0
  let high = prefix.length - 1
  while (low < high) {
    const mid = (low + high) >> 1
    if (prefix[mid] <= value) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  return Math.max(0, low - 1)
}

function computeEndPadding(overscanPx, lineHeight) {
  const safeLineHeight = Math.max(1, lineHeight)
  return Math.max(2, Math.ceil(overscanPx / safeLineHeight) + 1)
}

export function createVirtualizer(options) {
  const {
    viewer,
    spacer,
    getLines,
    onRangeChange,
    font = '14px ui-monospace',
    lineHeight = 20,
    horizontalPadding = 120,
    getLineHorizontalChrome = null,
    verticalPadding = 6,
    overscanPx = 300,
    maxPreparedEntries = 25_000,
  } = options

  const preparedCache = new Map()
  let heights = []
  let prefix = [0]
  let width = 0
  let pendingRaf = 0
  let measurementsDirty = true

  function ensurePrepared(text) {
    let prepared = preparedCache.get(text)
    if (prepared) {
      preparedCache.delete(text)
      preparedCache.set(text, prepared)
      return prepared
    }

    prepared = prepare(text, font)
    preparedCache.set(text, prepared)
    if (preparedCache.size > maxPreparedEntries) {
      const firstKey = preparedCache.keys().next().value
      if (firstKey !== undefined) {
        preparedCache.delete(firstKey)
      }
    }
    return prepared
  }

  function measureHeight(text, availableWidth) {
    const safeWidth = Math.max(16, Math.floor(availableWidth))
    const prepared = ensurePrepared(text)
    const measured = layout(prepared, safeWidth, lineHeight)
    return Math.max(lineHeight, measured.height + verticalPadding)
  }

  function getRange() {
    const total = heights.length
    if (total === 0) {
      return { start: 0, end: 0 }
    }
    const top = Math.max(0, viewer.scrollTop - overscanPx)
    const bottom = viewer.scrollTop + viewer.clientHeight + overscanPx
    const start = binarySearchPrefix(prefix, top)
    const endPadding = computeEndPadding(overscanPx, lineHeight)
    const end = Math.min(total, binarySearchPrefix(prefix, bottom) + endPadding)
    return { start, end }
  }

  function renderVisibleNow() {
    const range = getRange()
    onRangeChange({
      ...range,
      topOffset: prefix[range.start] || 0,
      heights,
      prefix,
    })
  }

  function scheduleVisibleRender() {
    if (pendingRaf !== 0) return
    pendingRaf = window.requestAnimationFrame(() => {
      pendingRaf = 0
      renderVisibleNow()
    })
  }

  function recomputeHeights() {
    const lines = getLines()
    heights = new Array(lines.length)
    prefix = new Array(lines.length + 1)
    prefix[0] = 0

    for (let i = 0; i < lines.length; i += 1) {
      const chrome = typeof getLineHorizontalChrome === 'function'
        ? getLineHorizontalChrome(lines[i], i)
        : horizontalPadding
      const availableWidth = width - chrome
      const h = measureHeight(lines[i].text, availableWidth)
      heights[i] = h
      prefix[i + 1] = prefix[i] + h
    }

    spacer.style.height = `${prefix[prefix.length - 1]}px`
  }

  function refresh() {
    const nextWidth = viewer.clientWidth
    const widthChanged = Math.floor(nextWidth) !== Math.floor(width)
    width = nextWidth
    if (measurementsDirty || widthChanged || heights.length !== getLines().length) {
      recomputeHeights()
      measurementsDirty = false
    }
    scheduleVisibleRender()
  }

  function invalidateMeasurements() {
    measurementsDirty = true
  }

  function scrollToIndex(index, align = 'auto') {
    if (index < 0 || index >= heights.length) return
    const start = prefix[index]
    const end = prefix[index + 1]
    const viewportTop = viewer.scrollTop
    const viewportBottom = viewportTop + viewer.clientHeight
    if (align === 'center') {
      viewer.scrollTop = Math.max(0, start - viewer.clientHeight / 2)
      return
    }
    if (start < viewportTop) {
      viewer.scrollTop = start
    } else if (end > viewportBottom) {
      viewer.scrollTop = Math.max(0, end - viewer.clientHeight)
    }
  }

  let resizeRaf = 0
  const resizeObserver = new ResizeObserver(() => {
    if (resizeRaf !== 0) return
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0
      refresh()
    })
  })
  resizeObserver.observe(viewer)
  viewer.addEventListener('scroll', scheduleVisibleRender, { passive: true })

  function destroy() {
    resizeObserver.disconnect()
    viewer.removeEventListener('scroll', scheduleVisibleRender)
    if (pendingRaf !== 0) {
      window.cancelAnimationFrame(pendingRaf)
    }
    if (resizeRaf !== 0) {
      window.cancelAnimationFrame(resizeRaf)
    }
  }

  return {
    refresh,
    invalidateMeasurements,
    destroy,
    scrollToIndex,
    getMetrics: () => ({ heights, prefix }),
  }
}
