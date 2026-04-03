const DEFAULT_LIMITS = {
  maxCharacters: 12_000_000,
  maxNodes: 200_000,
  maxDepth: 256,
  maxTextPreviewLength: 2_000,
}

function clipPreview(value, max) {
  if (value.length <= max) return value
  return `${value.slice(0, max)}…`
}

function parseAttributes(element, maxTextPreviewLength) {
  const attributes = []
  for (const attr of element.attributes) {
    attributes.push({
      name: attr.name,
      value: clipPreview(attr.value, maxTextPreviewLength),
    })
  }
  return attributes
}

export function parseXml(xmlText, limits = {}) {
  const resolved = { ...DEFAULT_LIMITS, ...limits }
  if (typeof xmlText !== 'string' || xmlText.trim().length === 0) {
    throw new Error('XML input is empty.')
  }

  if (xmlText.length > resolved.maxCharacters) {
    throw new Error(`XML is too large. Maximum ${resolved.maxCharacters.toLocaleString()} characters.`)
  }

  const normalizedInput = xmlText.toUpperCase()
  if (normalizedInput.includes('<!DOCTYPE') || normalizedInput.includes('<!ENTITY')) {
    throw new Error('DOCTYPE and ENTITY declarations are not allowed for security reasons.')
  }

  const parser = new DOMParser()
  const documentNode = parser.parseFromString(xmlText, 'application/xml')
  const parserError = documentNode.querySelector('parsererror')
  if (parserError) {
    throw new Error(parserError.textContent?.trim() || 'Invalid XML document.')
  }

  const rootElement = documentNode.documentElement
  if (!rootElement) {
    throw new Error('No XML root element found.')
  }

  let idCounter = 0
  let nodeCount = 0

  function nextId() {
    idCounter += 1
    return `n${idCounter}`
  }

  function walk(domNode, depth, parentId) {
    if (depth > resolved.maxDepth) {
      throw new Error(`XML depth exceeds limit (${resolved.maxDepth}).`)
    }

    nodeCount += 1
    if (nodeCount > resolved.maxNodes) {
      throw new Error(`XML node count exceeds limit (${resolved.maxNodes.toLocaleString()}).`)
    }

    if (domNode.nodeType === Node.ELEMENT_NODE) {
      const element = domNode
      const node = {
        id: nextId(),
        parentId,
        depth,
        type: 'element',
        name: element.tagName,
        attributes: parseAttributes(element, resolved.maxTextPreviewLength),
        children: [],
      }
      for (const child of element.childNodes) {
        const childNode = walk(child, depth + 1, node.id)
        if (childNode) node.children.push(childNode)
      }
      return node
    }

    if (domNode.nodeType === Node.TEXT_NODE) {
      const content = domNode.nodeValue ?? ''
      if (content.trim().length === 0) {
        return null
      }
      return {
        id: nextId(),
        parentId,
        depth,
        type: 'text',
        value: clipPreview(content, resolved.maxTextPreviewLength),
        children: [],
      }
    }

    if (domNode.nodeType === Node.COMMENT_NODE) {
      return {
        id: nextId(),
        parentId,
        depth,
        type: 'comment',
        value: clipPreview(domNode.nodeValue ?? '', resolved.maxTextPreviewLength),
        children: [],
      }
    }

    if (domNode.nodeType === Node.CDATA_SECTION_NODE) {
      return {
        id: nextId(),
        parentId,
        depth,
        type: 'cdata',
        value: clipPreview(domNode.nodeValue ?? '', resolved.maxTextPreviewLength),
        children: [],
      }
    }

    if (domNode.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
      return {
        id: nextId(),
        parentId,
        depth,
        type: 'pi',
        name: domNode.nodeName,
        value: clipPreview(domNode.nodeValue ?? '', resolved.maxTextPreviewLength),
        children: [],
      }
    }

    return null
  }

  const tree = walk(rootElement, 0, null)
  return { tree, stats: { nodeCount, sourceLength: xmlText.length } }
}
