export function getSvgBounds(svgData) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const path of svgData?.paths ?? []) {
    for (const subPath of path.subPaths) {
      for (const { x, y } of subPath.getPoints()) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (minX === Infinity) return { cx: 0, cy: 0, width: 0, height: 0 };

  return {
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    width: maxX - minX,
    height: maxY - minY,
  };
}
