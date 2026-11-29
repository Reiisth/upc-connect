export type ChartTooltipAnchor = { x: number; y: number; axis: "x" | "y" };

/** The anchor comes from a data category, never the cursor's free y/x position. */
export function chartTooltipPosition(anchor: ChartTooltipAnchor, width: number, height: number, viewportWidth: number, viewportHeight: number) {
  const gap = 12, edge = 8;
  const left = anchor.axis === "x" ? (anchor.x + gap + width <= viewportWidth - edge ? anchor.x + gap : anchor.x - width - gap) : anchor.x;
  const top = anchor.axis === "x" ? anchor.y : anchor.y - height / 2;
  return {left:Math.max(edge,Math.min(left,viewportWidth-width-edge)),top:Math.max(edge,Math.min(top,viewportHeight-height-edge))};
}
