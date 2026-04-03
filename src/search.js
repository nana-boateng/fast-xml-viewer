export function createSearchController() {
  const state = {
    query: '',
    matchesByLine: new Map(),
    orderedMatches: [],
    activeIndex: -1,
  }

  function buildMatches(lines, query) {
    const normalized = query.trim().toLowerCase()
    state.query = normalized
    state.matchesByLine.clear()
    state.orderedMatches = []
    state.activeIndex = -1

    if (normalized.length === 0) {
      return state
    }

    for (let i = 0; i < lines.length; i += 1) {
      const text = lines[i].text
      const lower = text.toLowerCase()
      let from = 0
      const ranges = []
      while (true) {
        const index = lower.indexOf(normalized, from)
        if (index === -1) break
        ranges.push({ start: index, end: index + normalized.length })
        state.orderedMatches.push({ lineIndex: i, start: index, end: index + normalized.length })
        from = index + Math.max(1, normalized.length)
      }
      if (ranges.length > 0) {
        state.matchesByLine.set(i, ranges)
      }
    }

    if (state.orderedMatches.length > 0) {
      state.activeIndex = 0
    }

    return state
  }

  function nextMatch() {
    if (state.orderedMatches.length === 0) return null
    state.activeIndex = (state.activeIndex + 1) % state.orderedMatches.length
    return state.orderedMatches[state.activeIndex]
  }

  function previousMatch() {
    if (state.orderedMatches.length === 0) return null
    state.activeIndex = (state.activeIndex - 1 + state.orderedMatches.length) % state.orderedMatches.length
    return state.orderedMatches[state.activeIndex]
  }

  function getActiveMatch() {
    if (state.activeIndex < 0 || state.activeIndex >= state.orderedMatches.length) {
      return null
    }
    return state.orderedMatches[state.activeIndex]
  }

  function getMatchRanges(lineIndex) {
    return state.matchesByLine.get(lineIndex) || []
  }

  return {
    buildMatches,
    nextMatch,
    previousMatch,
    getActiveMatch,
    getMatchRanges,
    get count() {
      return state.orderedMatches.length
    },
    get activeOrdinal() {
      return state.activeIndex >= 0 ? state.activeIndex + 1 : 0
    },
    get query() {
      return state.query
    },
  }
}
