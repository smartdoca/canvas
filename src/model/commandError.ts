export type CanvasCommandReason = {
  code:
    | "canvas_diagram_node_invalid"
    | "canvas_diagram_overlap"
    | "canvas_diagram_resize_required"
    | "canvas_diagram_style_required";
};
export class CanvasCommandError extends Error {
  readonly reason?: CanvasCommandReason;
  constructor(message: string, reason?: CanvasCommandReason) {
    super(message);
    this.reason = reason;
  }
}
export function fail(message: string, reason?: CanvasCommandReason): never {
  throw new CanvasCommandError(message, reason);
}
