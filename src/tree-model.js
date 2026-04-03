function stringifyAttributes(attributes) {
  if (!attributes || attributes.length === 0) return ''
  return attributes
    .map((attr) => {
      const safeValue = attr.value.replaceAll('"', '&quot;')
      return ` ${attr.name}="${safeValue}"`
    })
    .join('')
}

function summarizeTextDescendant(node) {
  if (!node.children || node.children.length === 0) return ''
  for (const child of node.children) {
    if (child.type === 'text') {
      const summary = child.value.trim()
      if (summary.length > 0) {
        return ` ${summary.slice(0, 50)}${summary.length > 50 ? '…' : ''}`
      }
    }
  }
  return ''
}

function getParentOpenLineIndex(lines, lineIndex) {
  const current = lines[lineIndex]
  const targetDepth = current.depth

  if (current.kind === 'element-close') {
    for (let i = lineIndex - 1; i >= 0; i -= 1) {
      const candidate = lines[i]
      if ((candidate.kind === 'element-open' || candidate.kind === 'element-collapsed') && candidate.nodeId === current.nodeId) {
        return i
      }
    }
  }

  for (let i = lineIndex - 1; i >= 0; i -= 1) {
    const candidate = lines[i]
    if ((candidate.kind === 'element-open' || candidate.kind === 'element-collapsed') && candidate.depth < targetDepth) {
      return i
    }
  }
  return null
}

function getFirstChildLineIndex(lines, lineIndex) {
  const current = lines[lineIndex]
  if (!current) return null
  const expectedDepth = current.depth + 1
  for (let i = lineIndex + 1; i < lines.length; i += 1) {
    const candidate = lines[i]
    if (candidate.depth <= current.depth) {
      return null
    }
    if (candidate.depth === expectedDepth) {
      return i
    }
  }
  return null
}

export function createTreeModel(tree) {
  const state = {
    tree,
    collapsed: new Set(),
  }

  function flatten() {
    const lines = []

    function addNode(node, inheritedHidden) {
      if (node.type === 'element') {
        const isCollapsible = node.children.some((child) => child.type !== 'text' || child.value.trim() !== '')
        const isCollapsed = state.collapsed.has(node.id)
        const attrs = stringifyAttributes(node.attributes)

        if (isCollapsible && isCollapsed) {
          lines.push({
            lineId: `${node.id}:collapsed`,
            nodeId: node.id,
            depth: node.depth,
            kind: 'element-collapsed',
            text: `<${node.name}${attrs}>${summarizeTextDescendant(node)}…</${node.name}>`,
            collapsible: true,
            collapsed: true,
            hidden: inheritedHidden,
          })
          return
        }

        const hasChildren = node.children.length > 0
        if (hasChildren) {
          lines.push({
            lineId: `${node.id}:open`,
            nodeId: node.id,
            depth: node.depth,
            kind: 'element-open',
            text: `<${node.name}${attrs}>`,
            collapsible: isCollapsible,
            collapsed: false,
            hidden: inheritedHidden,
          })
          for (const child of node.children) {
            addNode(child, inheritedHidden || isCollapsed)
          }
          lines.push({
            lineId: `${node.id}:close`,
            nodeId: node.id,
            depth: node.depth,
            kind: 'element-close',
            text: `</${node.name}>`,
            collapsible: false,
            collapsed: false,
            hidden: inheritedHidden,
          })
        } else {
          lines.push({
            lineId: `${node.id}:self`,
            nodeId: node.id,
            depth: node.depth,
            kind: 'element-self',
            text: `<${node.name}${attrs} />`,
            collapsible: false,
            collapsed: false,
            hidden: inheritedHidden,
          })
        }
        return
      }

      if (node.type === 'text') {
        lines.push({
          lineId: `${node.id}:text`,
          nodeId: node.id,
          depth: node.depth,
          kind: 'text',
          text: node.value,
          collapsible: false,
          collapsed: false,
          hidden: inheritedHidden,
        })
        return
      }

      if (node.type === 'comment') {
        lines.push({
          lineId: `${node.id}:comment`,
          nodeId: node.id,
          depth: node.depth,
          kind: 'comment',
          text: `<!--${node.value}-->`,
          collapsible: false,
          collapsed: false,
          hidden: inheritedHidden,
        })
        return
      }

      if (node.type === 'cdata') {
        lines.push({
          lineId: `${node.id}:cdata`,
          nodeId: node.id,
          depth: node.depth,
          kind: 'cdata',
          text: `<![CDATA[${node.value}]]>`,
          collapsible: false,
          collapsed: false,
          hidden: inheritedHidden,
        })
        return
      }

      if (node.type === 'pi') {
        lines.push({
          lineId: `${node.id}:pi`,
          nodeId: node.id,
          depth: node.depth,
          kind: 'pi',
          text: `<?${node.name} ${node.value}?>`,
          collapsible: false,
          collapsed: false,
          hidden: inheritedHidden,
        })
      }
    }

    addNode(state.tree, false)
    return lines.filter((line) => !line.hidden)
  }

  function toggleNode(nodeId) {
    if (state.collapsed.has(nodeId)) {
      state.collapsed.delete(nodeId)
    } else {
      state.collapsed.add(nodeId)
    }
  }

  function collapseAll() {
    const next = new Set()
    function walk(node) {
      if (node.type === 'element' && node.children.length > 0) {
        next.add(node.id)
      }
      for (const child of node.children || []) walk(child)
    }
    walk(state.tree)
    state.collapsed = next
  }

  function expandAll() {
    state.collapsed.clear()
  }

  function getParentLineIndex(lines, lineIndex) {
    return getParentOpenLineIndex(lines, lineIndex)
  }

  function getFirstChildIndex(lines, lineIndex) {
    return getFirstChildLineIndex(lines, lineIndex)
  }

  return {
    flatten,
    toggleNode,
    collapseAll,
    expandAll,
    getParentLineIndex,
    getFirstChildIndex,
    get collapsedCount() {
      return state.collapsed.size
    },
  }
}
