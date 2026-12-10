import dagre from '@dagrejs/dagre'

type FlowNode = { id: string; label?: string; shape?: string; parentId?: string; isGroup?: boolean }
type FlowEdge = { start: string; end: string; label?: string; arrowTypeStart?: string; arrowTypeEnd?: string; pattern?: string; minlen?: number }
type FlowDatabase = {
  getDirection(): string | undefined
  getData(): { nodes: FlowNode[]; edges: FlowEdge[] }
}

function plainLabel(value: string) {
  const textarea = document.createElement('textarea')
  textarea.innerHTML = value
  return textarea.value.replace(/<br\s*\/?\s*>/gi, '\n')
}

/** Parse text with Mermaid and lay it out for the native editor's editable objects. */
export async function readMermaidFlowchart(input: string) {
  const trimmed = input.trim()
  const code = trimmed.match(/^```mermaid[ \t]*\r?\n([\s\S]*?)\r?\n```$/i)?.[1] ?? trimmed
  if (!code || code.length > 50000 || !/^(?:flowchart|graph)\s+LR\b/im.test(code)) throw new Error('Expected a Mermaid flowchart LR')
  // Use a separate configuration from hosts rendering Markdown with the default entry.
  const { default: mermaid } = await import('mermaid/dist/mermaid.esm.min.mjs')
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false, suppressErrorRendering: true })
  const diagram = await mermaid.mermaidAPI.getDiagramFromText(code)
  if (!/^flowchart(?:-v2)?$/.test(diagram.type)) throw new Error('Expected a Mermaid flowchart LR')
  const db = diagram.db as unknown as FlowDatabase
  if (db.getDirection() !== 'LR') throw new Error('Expected a Mermaid flowchart LR')
  const data = db.getData()
  if (!data.nodes.length || data.nodes.length > 250 || data.edges.length > 500) throw new Error('Expected between 1 and 250 nodes and up to 500 connections')

  const graph = new dagre.graphlib.Graph({ compound: true, multigraph: true })
    .setGraph({ rankdir: 'LR', ranksep: 92, nodesep: 38, marginx: 16, marginy: 16 })
    .setDefaultEdgeLabel(() => ({}))
  const nodes = data.nodes.map(node => ({ ...node, label: plainLabel(node.label ?? node.id) }))
  const nodeIds = new Set(nodes.map(node => node.id))
  for (const node of nodes) {
    const lines = node.label.split('\n')
    const width = Math.min(320, Math.max(116, ...lines.map(line => [...line].reduce((size, letter) => size + (letter.charCodeAt(0) > 255 ? 15 : 8), 40))))
    const height = Math.max(62, lines.length * 21 + 28)
    const round = node.shape === 'circle' || node.shape === 'doublecircle'
    graph.setNode(node.id, { width, height: round ? Math.max(width, height) : height })
  }
  for (const node of nodes) {
    if (node.parentId && nodeIds.has(node.parentId)) graph.setParent(node.id, node.parentId)
  }
  const end = (id: string, last: boolean): string => {
    const children = graph.children(id)
    if (!children?.length) return id
    return end(last ? children[children.length - 1] : children[0], last)
  }
  const edges = data.edges.map(edge => ({ ...edge, label: plainLabel(edge.label ?? '') }))
  for (const [index, edge] of edges.entries()) {
    if (!nodeIds.has(edge.start) || !nodeIds.has(edge.end)) throw new Error('Unknown flowchart connection')
    graph.setEdge(end(edge.start, true), end(edge.end, false), {
      minlen: Math.max(1, edge.minlen || 1),
      width: Math.min(220, edge.label.length * 8),
      height: edge.label ? 20 : 0,
    }, String(index))
  }
  dagre.layout(graph)
  return {
    nodes: nodes.map(node => {
      const geometry = graph.node(node.id)
      return { ...node, x: Math.round(geometry.x - geometry.width / 2), y: Math.round(geometry.y - geometry.height / 2), width: Math.round(geometry.width), height: Math.round(geometry.height) }
    }),
    edges: edges.filter(edge => edge.pattern !== 'invisible'),
    width: Math.ceil(graph.graph().width || 0),
    height: Math.ceil(graph.graph().height || 0),
  }
}
