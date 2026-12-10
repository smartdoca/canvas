import { Frame, Group, Rect, Text, type IUI } from 'leafer-ui'
import { createElementId } from '../../../model'
import { connectionPorts, connectorGeometry, makeConnector, makeDiagram, setConnectorPath, type DiagramShape } from './scene'
import type { readMermaidFlowchart } from './mermaidFlowchart'

const shapes: Record<string, DiagramShape> = {
  circle: 'ellipse', doublecircle: 'ellipse', stadium: 'rounded', roundedRect: 'rounded',
  round: 'rounded', diamond: 'diamond', cylinder: 'cylinder', triangle: 'triangle',
  hexagon: 'hexagon', leanRight: 'parallelogram', leanLeft: 'parallelogram', document: 'document',
}
const head = (kind?: string) => kind === 'arrow_circle' ? 'circle' : !kind || kind === 'none' ? 'none' : 'arrow'

export function makeMermaidCanvasGroup(chart: Awaited<ReturnType<typeof readMermaidFlowchart>>, x: number, y: number) {
  const group = new Group({ id: createElementId(), name: 'group', x, y, editable: true })
  const nodes = new Map(chart.nodes.map(node => [node.id, node]))
  const elements = new Map<string, IUI>()
  for (const node of chart.nodes) {
    if (node.isGroup) {
      const section = new Group({ id: createElementId(), name: 'group', editable: true })
      section.add(new Rect({ id: createElementId(), width: node.width, height: node.height, fill: 'rgba(130,160,210,0.08)', stroke: '#a8bde8', strokeWidth: 1, cornerRadius: 8, editable: false }))
      section.add(new Text({ id: createElementId(), name: 'text', text: node.label, x: 8, y: 4, width: Math.max(1, node.width - 16), fill: '#41454c', fontSize: 13, textAlign: 'center', editable: true }))
      elements.set(node.id, section)
    } else {
      const shape = shapes[node.shape || ''] || 'rect'
      elements.set(node.id, makeDiagram(shape, 0, 0, node.label, node.width, node.height))
    }
  }
  for (const node of chart.nodes) {
    const element = elements.get(node.id)!
    const parent = node.parentId ? nodes.get(node.parentId) : undefined
    element.set({ x: node.x - (parent?.x || 0), y: node.y - (parent?.y || 0) })
    const owner = parent ? elements.get(parent.id) as Group : group
    owner.add(element)
  }
  for (const edge of chart.edges) {
    const source = nodes.get(edge.start)!, target = nodes.get(edge.end)!
    const leftToRight = source.x <= target.x
    const sourceAnchor = leftToRight ? connectionPorts[1] : connectionPorts[3]
    const targetAnchor = leftToRight ? connectionPorts[3] : connectionPorts[1]
    const from = { x: source.x + source.width * sourceAnchor.x, y: source.y + source.height * sourceAnchor.y }
    const to = { x: target.x + target.width * targetAnchor.x, y: target.y + target.height * targetAnchor.y }
    const line = makeConnector(from, to, 'elbow', elements.get(edge.start)!.id, elements.get(edge.end)!.id)
    line.data = { ...line.data, sourceAnchor, targetAnchor, startHead: head(edge.arrowTypeStart), endHead: head(edge.arrowTypeEnd) }
    if (edge.pattern === 'dotted') line.set({ dashPattern: [4, 4] })
    if (edge.pattern === 'thick') line.set({ strokeWidth: 3 })
    setConnectorPath(line, from, to)
    group.add(line)
    if (edge.label) {
      const middle = connectorGeometry(from, to, line.data).middle
      const width = Math.min(230, Math.max(72, edge.label.length * 10 + 16))
      const offset = { x: 0, y: -16 }
      const label = new Frame({ id: createElementId(), name: 'connector-label', x: middle.x - width / 2, y: middle.y + offset.y - 13,
        width, height: 26, fill: 'rgba(0,0,0,0)', overflow: 'show', editable: true, hitChildren: false,
        editConfig: { resizeable: false, rotateable: false }, data: { kind: 'connector-label', ownerId: line.id, offset } })
      label.add(new Text({ id: createElementId(), name: 'text', text: edge.label, x: 5, y: 3, width: width - 10, height: 20, fontSize: 13,
        fill: '#41454c', textAlign: 'center', verticalAlign: 'middle', editable: true, data: { kind: 'node-label' } }))
      line.data = { ...line.data, labelId: label.id }
      group.add(label)
    }
  }
  return group
}
