import type { SceneNode } from "./index";
type SurfaceTarget = { kind: "canvas"; id: string };
type SurfaceItem = {
  target: SurfaceTarget;
  label: string;
  value: string;
  page?: number;
  objectType?: string;
  position?: [unknown, unknown];
  // Position is relative to siblings present on both sides.
  parent?: string;
  properties: unknown;
};

type SurfaceIndex = Map<string, SurfaceItem>;
function appendItem(
  index: SurfaceIndex,
  id: string[],
  item: SurfaceItem,
  limit: number,
) {
  if (index.size >= limit) throw Error("Snapshot comparison limit");
  const key = JSON.stringify(id);
  if (index.has(key)) throw Error("Duplicate snapshot item");
  index.set(key, item);
}

export function canvasIndex(scene: SceneNode, limit = Infinity) {
  const index: SurfaceIndex = new Map();
  const add = (map: SurfaceIndex, id: string[], item: SurfaceItem) =>
    appendItem(map, id, item, limit);
  function visit(node: SceneNode, parent: string, position: string) {
    const { id, children, ...properties } = node;
    if (!id) throw Error("Missing element identity");
    const { x, y, width, height } = node;
    const coords = [x, y, width, height].map((n) =>
      typeof n === "number" ? Math.round(n * 100) / 100 : "–",
    );
    const geometry = `(${coords[0]}, ${coords[1]}) · ${coords[2]} × ${coords[3]}`;
    add(index, [id], {
      target: { kind: "canvas", id },
      parent,
      properties,
      objectType: node.tag,
      label: node.name ? `#${position} · ${node.name}` : `#${position}`,
      position: [x, y],
      value: typeof node.text === "string" ? node.text : geometry,
    });
    children?.forEach((child, i) => visit(child, id, `${position}.${i + 1}`));
  }
  scene.children?.forEach((child, i) => visit(child, "", String(i + 1)));
  return index;
}
