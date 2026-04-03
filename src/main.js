import { parseXml } from './xml-parser.js'
import { createTreeModel } from './tree-model.js'
import { createVirtualizer } from './pretext-virtualizer.js'
import { createSearchController } from './search.js'
import { createRenderer } from './renderer.js'

const fileInput = document.querySelector('#file-input')
const pasteToggle = document.querySelector('#paste-toggle')
const reloadBtn = document.querySelector('#reload-btn')
const expandAllBtn = document.querySelector('#expand-all-btn')
const collapseAllBtn = document.querySelector('#collapse-all-btn')
const searchInput = document.querySelector('#search-input')
const searchPrevBtn = document.querySelector('#search-prev')
const searchNextBtn = document.querySelector('#search-next')
const searchCount = document.querySelector('#search-count')
const statusText = document.querySelector('#status-text')
const pastePanel = document.querySelector('#paste-panel')
const pasteArea = document.querySelector('#paste-area')
const loadPasteBtn = document.querySelector('#load-paste-btn')
const clearPasteBtn = document.querySelector('#clear-paste-btn')
const dropOverlay = document.querySelector('#drop-overlay')
const viewer = document.querySelector('#viewer')
const spacer = document.querySelector('#viewer-spacer')
const rowsLayer = document.querySelector('#viewer-rows')
const MAX_FILE_BYTES = 12 * 1024 * 1024
const INDENT_PX = 16
const ROW_LEFT_PADDING_BASE = 10
const ROW_RIGHT_PADDING = 10
const GUTTER_MIN_WIDTH = 78
const GUTTER_GAP = 8

const appState = {
  model: null,
  lines: [],
  lastSource: null,
}

const search = createSearchController()

const renderer = createRenderer({
  rowsLayer,
  getLines: () => appState.lines,
  search,
  onToggle: (nodeId, lineIndex) => {
    appState.model.toggleNode(nodeId)
    refreshLinesAndRender(lineIndex)
    const nextIndex = Math.min(lineIndex, Math.max(0, appState.lines.length - 1))
    renderer.setActiveLine(nextIndex)
    virtualizer.scrollToIndex(nextIndex)
    updateStatus()
  },
  onActiveLineChange: () => {},
  indentPx: INDENT_PX,
})

const virtualizer = createVirtualizer({
  viewer,
  spacer,
  rowsLayer,
  getLines: () => appState.lines,
  onRangeChange: (range) => {
    renderer.renderRange(range)
    renderer.focusActiveIfVisible()
  },
  font: '14px ui-monospace',
  lineHeight: 20,
  horizontalPadding: 140,
  getLineHorizontalChrome: (line) => (
    ROW_LEFT_PADDING_BASE
    + line.depth * INDENT_PX
    + ROW_RIGHT_PADDING
    + GUTTER_MIN_WIDTH
    + GUTTER_GAP
  ),
})

function setControlsEnabled(enabled) {
  reloadBtn.disabled = !enabled
  expandAllBtn.disabled = !enabled
  collapseAllBtn.disabled = !enabled
  searchInput.disabled = !enabled
  searchPrevBtn.disabled = !enabled
  searchNextBtn.disabled = !enabled
}

function setStatus(text, isError = false) {
  statusText.textContent = text
  statusText.style.color = isError ? 'var(--error)' : 'var(--muted)'
}

function updateSearchCount() {
  const count = search.count
  if (count === 0) {
    searchCount.textContent = '0 matches'
    return
  }
  searchCount.textContent = `${search.activeOrdinal} of ${count} matches`
}

function updateStatus() {
  if (!appState.model) {
    setStatus('Load an XML file to begin.')
    return
  }
  setStatus(`Loaded ${appState.lines.length.toLocaleString()} visible lines. Collapsed nodes: ${appState.model.collapsedCount.toLocaleString()}.`)
}

function applySearchAndRefresh(keepActiveMatchVisible = false) {
  search.buildMatches(appState.lines, searchInput.value)
  virtualizer.refresh()
  renderer.rerenderVisible()
  updateSearchCount()

  if (keepActiveMatchVisible) {
    const active = search.getActiveMatch()
    if (active) {
      renderer.setActiveLine(active.lineIndex)
      virtualizer.scrollToIndex(active.lineIndex)
      virtualizer.refresh()
    }
  }
}

function refreshLinesAndRender(preferredActiveIndex = renderer.activeLineIndex) {
  appState.lines = appState.model ? appState.model.flatten() : []
  const clamped = appState.lines.length === 0
    ? -1
    : Math.min(Math.max(preferredActiveIndex, 0), appState.lines.length - 1)
  renderer.setActiveLine(clamped)
  virtualizer.invalidateMeasurements()
  applySearchAndRefresh(false)
}

function loadXmlText(xmlText, source) {
  try {
    const { tree, stats } = parseXml(xmlText)
    appState.model = createTreeModel(tree)
    appState.lines = appState.model.flatten()
    appState.lastSource = source
    renderer.setActiveLine(0)
    setControlsEnabled(true)
    virtualizer.invalidateMeasurements()
    applySearchAndRefresh(true)
    setStatus(`Loaded XML (${stats.nodeCount.toLocaleString()} nodes, ${stats.sourceLength.toLocaleString()} chars).`)
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Failed to parse XML.', true)
    setControlsEnabled(false)
    appState.model = null
    appState.lines = []
    appState.lastSource = null
    renderer.setActiveLine(-1)
    search.buildMatches([], '')
    updateSearchCount()
    virtualizer.refresh()
  }
}

async function loadFromFile(file) {
  if (file.size > MAX_FILE_BYTES) {
    setStatus(`File is too large. Maximum ${(MAX_FILE_BYTES / (1024 * 1024)).toFixed(0)} MB.`, true)
    return
  }
  const xmlText = await file.text()
  loadXmlText(xmlText, { type: 'file', file })
}

async function reloadLastSource() {
  if (!appState.lastSource) return
  if (appState.lastSource.type === 'file') {
    await loadFromFile(appState.lastSource.file)
    return
  }
  if (appState.lastSource.type === 'paste') {
    loadXmlText(appState.lastSource.xmlText, appState.lastSource)
  }
}

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0]
  if (!file) return
  await loadFromFile(file)
})

pasteToggle.addEventListener('click', () => {
  pastePanel.classList.toggle('hidden')
  if (!pastePanel.classList.contains('hidden')) {
    pasteArea.focus()
  }
})

loadPasteBtn.addEventListener('click', () => {
  const xmlText = pasteArea.value
  loadXmlText(xmlText, { type: 'paste', xmlText })
})

clearPasteBtn.addEventListener('click', () => {
  pasteArea.value = ''
  pasteArea.focus()
})

reloadBtn.addEventListener('click', async () => {
  await reloadLastSource()
})

expandAllBtn.addEventListener('click', () => {
  if (!appState.model) return
  appState.model.expandAll()
  refreshLinesAndRender()
  updateStatus()
})

collapseAllBtn.addEventListener('click', () => {
  if (!appState.model) return
  appState.model.collapseAll()
  refreshLinesAndRender()
  updateStatus()
})

searchInput.addEventListener('input', () => {
  applySearchAndRefresh(true)
})

searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault()
    searchInput.value = ''
    applySearchAndRefresh(false)
    viewer.focus()
    return
  }

  if (event.key === 'Enter') {
    event.preventDefault()
    const match = event.shiftKey ? search.previousMatch() : search.nextMatch()
    if (!match) return
    renderer.setActiveLine(match.lineIndex)
    virtualizer.scrollToIndex(match.lineIndex, 'center')
    virtualizer.refresh()
    updateSearchCount()
  }
})

searchNextBtn.addEventListener('click', () => {
  const match = search.nextMatch()
  if (!match) return
  renderer.setActiveLine(match.lineIndex)
  virtualizer.scrollToIndex(match.lineIndex, 'center')
  virtualizer.refresh()
  updateSearchCount()
})

searchPrevBtn.addEventListener('click', () => {
  const match = search.previousMatch()
  if (!match) return
  renderer.setActiveLine(match.lineIndex)
  virtualizer.scrollToIndex(match.lineIndex, 'center')
  virtualizer.refresh()
  updateSearchCount()
})

document.addEventListener('keydown', (event) => {
  const meta = event.metaKey || event.ctrlKey
  if (meta && event.key.toLowerCase() === 'f') {
    event.preventDefault()
    if (searchInput.disabled) return
    searchInput.focus()
    searchInput.select()
  }
})

viewer.addEventListener('keydown', (event) => {
  if (!appState.model || appState.lines.length === 0) return

  const active = renderer.activeLineIndex < 0 ? 0 : renderer.activeLineIndex
  const line = appState.lines[active]

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    const next = Math.min(appState.lines.length - 1, active + 1)
    renderer.setActiveLine(next)
    virtualizer.scrollToIndex(next)
    virtualizer.refresh()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    const prev = Math.max(0, active - 1)
    renderer.setActiveLine(prev)
    virtualizer.scrollToIndex(prev)
    virtualizer.refresh()
  } else if (event.key === 'Home') {
    event.preventDefault()
    renderer.setActiveLine(0)
    virtualizer.scrollToIndex(0)
    virtualizer.refresh()
  } else if (event.key === 'End') {
    event.preventDefault()
    const last = appState.lines.length - 1
    renderer.setActiveLine(last)
    virtualizer.scrollToIndex(last)
    virtualizer.refresh()
  } else if (event.key === 'ArrowLeft') {
    if (!line) return
    event.preventDefault()
    if (line.collapsible && !line.collapsed) {
      appState.model.toggleNode(line.nodeId)
      refreshLinesAndRender(active)
      virtualizer.scrollToIndex(renderer.activeLineIndex)
      virtualizer.refresh()
      updateStatus()
    } else {
      const parentIndex = appState.model.getParentLineIndex(appState.lines, active)
      if (parentIndex !== null) {
        renderer.setActiveLine(parentIndex)
        virtualizer.scrollToIndex(parentIndex)
        virtualizer.refresh()
      }
    }
  } else if (event.key === 'ArrowRight') {
    if (!line) return
    event.preventDefault()
    if (line.collapsible && line.collapsed) {
      appState.model.toggleNode(line.nodeId)
      refreshLinesAndRender(active)
      renderer.setActiveLine(active)
      virtualizer.scrollToIndex(active)
      virtualizer.refresh()
      updateStatus()
    } else {
      const childIndex = appState.model.getFirstChildIndex(appState.lines, active)
      if (childIndex !== null) {
        renderer.setActiveLine(childIndex)
        virtualizer.scrollToIndex(childIndex)
        virtualizer.refresh()
      }
    }
  } else if (event.key === ' ' || event.key === 'Spacebar') {
    if (!line || !line.collapsible) return
    event.preventDefault()
    appState.model.toggleNode(line.nodeId)
    refreshLinesAndRender(active)
    const nextIndex = Math.min(active, Math.max(0, appState.lines.length - 1))
    renderer.setActiveLine(nextIndex)
    virtualizer.scrollToIndex(nextIndex)
    virtualizer.refresh()
    updateStatus()
  }
})

let dragCounter = 0
window.addEventListener('dragenter', (event) => {
  event.preventDefault()
  dragCounter += 1
  dropOverlay.classList.remove('hidden')
})

window.addEventListener('dragover', (event) => {
  event.preventDefault()
})

window.addEventListener('dragleave', (event) => {
  event.preventDefault()
  dragCounter = Math.max(0, dragCounter - 1)
  if (dragCounter === 0) {
    dropOverlay.classList.add('hidden')
  }
})

window.addEventListener('drop', async (event) => {
  event.preventDefault()
  dragCounter = 0
  dropOverlay.classList.add('hidden')
  const file = event.dataTransfer?.files?.[0]
  if (!file) return
  await loadFromFile(file)
})

window.addEventListener('beforeunload', () => {
  virtualizer.destroy()
})

async function bootstrap() {
  if ('fonts' in document) {
    try {
      await document.fonts.ready
    } catch (error) {
      console.warn('Font readiness check failed:', error)
    }
  }
  setControlsEnabled(false)
  updateSearchCount()
  virtualizer.refresh()
  setStatus('Load an XML file, drag-and-drop one, or paste raw XML.')
}

bootstrap()
