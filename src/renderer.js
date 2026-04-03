function createHighlightFragment(text, ranges, activeRange) {
  const fragment = document.createDocumentFragment()
  if (!ranges || ranges.length === 0) {
    fragment.append(document.createTextNode(text))
    return fragment
  }

  let cursor = 0
  for (const range of ranges) {
    if (range.start > cursor) {
      fragment.append(document.createTextNode(text.slice(cursor, range.start)))
    }
    const mark = document.createElement('mark')
    mark.textContent = text.slice(range.start, range.end)
    if (activeRange && activeRange.start === range.start && activeRange.end === range.end) {
      mark.classList.add('active-search-mark')
    }
    fragment.append(mark)
    cursor = range.end
  }
  if (cursor < text.length) {
    fragment.append(document.createTextNode(text.slice(cursor)))
  }
  return fragment
}

export function createRenderer(options) {
  const {
    rowsLayer,
    getLines,
    search,
    onToggle,
    onActiveLineChange,
    indentPx = 16,
  } = options

  let activeLineIndex = -1
  let visibleStart = 0
  let visibleEnd = 0
  let heights = []
  let prefix = []

  function renderRow(line, lineIndex) {
    const row = document.createElement('div')
    row.id = `xml-line-${lineIndex}`
    row.className = `row kind-${line.kind}`
    row.style.top = `${prefix[lineIndex]}px`
    row.style.minHeight = `${Math.max(18, Math.floor(heights[lineIndex] || 18))}px`
    row.style.paddingInlineStart = `${10 + line.depth * indentPx}px`
    row.dataset.lineIndex = String(lineIndex)
    row.setAttribute('role', 'treeitem')
    row.setAttribute('aria-level', String(line.depth + 1))
    row.setAttribute('tabindex', activeLineIndex === lineIndex ? '0' : '-1')

    if (line.collapsible) {
      row.setAttribute('aria-expanded', line.collapsed ? 'false' : 'true')
    }

    if (activeLineIndex === lineIndex) {
      row.classList.add('active')
      row.setAttribute('aria-current', 'true')
    }

    const activeMatch = search.getActiveMatch()
    const matchRanges = search.getMatchRanges(lineIndex)
    if (matchRanges.length > 0) {
      row.classList.add('search-hit')
      if (activeMatch && activeMatch.lineIndex === lineIndex) {
        row.classList.add('active-search-hit')
      }
    }

    const gutter = document.createElement('div')
    gutter.className = 'gutter'

    const lineNumber = document.createElement('span')
    lineNumber.className = 'line-number'
    lineNumber.textContent = String(lineIndex + 1)
    gutter.append(lineNumber)

    if (line.collapsible) {
      const button = document.createElement('button')
      button.className = 'toggle'
      button.type = 'button'
      button.textContent = line.collapsed ? '▸' : '▾'
      button.setAttribute('aria-label', line.collapsed ? 'Expand XML node' : 'Collapse XML node')
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        onToggle(line.nodeId, lineIndex)
      })
      gutter.append(button)
    } else {
      const spacer = document.createElement('span')
      spacer.className = 'toggle-spacer'
      gutter.append(spacer)
    }

    const content = document.createElement('span')
    content.className = 'content'
    content.append(createHighlightFragment(line.text, matchRanges, activeMatch && activeMatch.lineIndex === lineIndex ? activeMatch : null))

    row.addEventListener('click', () => {
      setActiveLine(lineIndex)
      onActiveLineChange(lineIndex)
    })

    row.append(gutter, content)
    return row
  }

  function renderRange(range) {
    visibleStart = range.start
    visibleEnd = range.end
    heights = range.heights
    prefix = range.prefix

    const lines = getLines()
    const fragment = document.createDocumentFragment()
    for (let i = range.start; i < range.end; i += 1) {
      const line = lines[i]
      if (!line) continue
      fragment.append(renderRow(line, i))
    }
    rowsLayer.replaceChildren(fragment)
  }

  function setActiveLine(lineIndex) {
    activeLineIndex = lineIndex
  }

  function rerenderVisible() {
    renderRange({ start: visibleStart, end: visibleEnd, heights, prefix })
  }

  function focusActiveIfVisible() {
    const node = rowsLayer.querySelector(`.row[data-line-index="${activeLineIndex}"]`)
    node?.focus({ preventScroll: true })
  }

  return {
    renderRange,
    rerenderVisible,
    setActiveLine,
    focusActiveIfVisible,
    get activeLineIndex() {
      return activeLineIndex
    },
  }
}
