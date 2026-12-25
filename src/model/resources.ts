import type { SceneNode } from "./index";

/** Raw records are passed through, including invalid ones, so the caller can reject them. */
export function visitSceneResources(
  scene: SceneNode,
  callbacks: {
    image: (node: SceneNode) => void;
    resource: (record: unknown) => void;
  },
) {
  const visit = (node: SceneNode) => {
    const data = node.data as
      | {
          kind?: string;
          resource?: unknown;
          richText?: { value?: { resource?: unknown }[] };
        }
      | undefined;
    if (node.tag === "Image") callbacks.image(node);
    if (data?.kind === "attachment") callbacks.resource(data.resource);
    for (const block of data?.richText?.value ?? [])
      if (block.resource) callbacks.resource(block.resource);
    node.children?.forEach(visit);
  };
  visit(scene);
}

export function scenePlainText(node: SceneNode): string {
  return [
    typeof node.text === "string" ? node.text : "",
    ...(node.children ?? []).map(scenePlainText),
  ].join("\n");
}
