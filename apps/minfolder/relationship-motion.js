// The seeded layout gives communities a useful starting position. Springs and
// repulsion determine where nodes settle, including after a node is dragged.
export function createRelationshipMotion({layout, paint, enabled}) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let heat = 0
  let held = null
  let graph
  let links = []

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    heat = 0
    held = null
  }

  function push(a, b, dx, dy, force) {
    if (a !== held) {
      const mass = a.hub ? 2.2 : 1
      a.vx += dx * force / mass
      a.vy += dy * force / mass
    }
    if (b !== held) {
      const mass = b.hub ? 2.2 : 1
      b.vx -= dx * force / mass
      b.vy -= dy * force / mass
    }
  }

  function step() {
    frame = 0
    if (reducedMotion.matches || !enabled()) {
      stop()
      return
    }
    const current = layout()
    const {nodes, edges, width, height} = current
    if (current !== graph) {
      graph = current
      const index = new Map(nodes.map(node => [node.id, node]))
      links = edges.map(edge => ({a: index.get(edge.source), b: index.get(edge.target)}))
    }
    const spread = Math.max(.5, Math.min(1.25, Math.sqrt(width * height / Math.max(1, nodes.length) / 3700)))
    for (const node of nodes) {
      node.vx = (node.vx ?? 0) * .76
      node.vy = (node.vy ?? 0) * .76
    }
    for (const {a, b} of links) {
      const dx = b.x - a.x, dy = b.y - a.y
      const distance = Math.max(1, Math.hypot(dx, dy))
      const desired = (a.group === b.group ? 52 : 156) * spread
      const extension = Math.max(-65, Math.min(65, distance - desired))
      push(a, b, dx / distance, dy / distance, extension * .034 * heat)
    }

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j]
        const dx = b.x - a.x, dy = b.y - a.y
        const squared = dx * dx + dy * dy
        if (squared > 210 * 210) continue
        const distance = Math.max(1, Math.sqrt(squared))
        const gap = Math.max(6, a.radius + 2) + Math.max(6, b.radius + 2) + 4
        const repulsion = 360 * spread / Math.max(36, squared)
        const collision = Math.max(0, gap - distance) * .22
        push(a, b, squared ? dx / distance : 1, dy / distance, -(repulsion + collision) * heat)
      }
    }

    for (const node of nodes) {
      if (node === held) continue
      // A mild pull to each community's hub keeps isolated clusters in view.
      const anchorStrength = node.hub || !node.degree ? .008 : .0025
      node.vx += (node.anchorX - node.x) * anchorStrength * heat
      node.vy += (node.anchorY - node.y) * anchorStrength * heat
      node.x = Math.max(15, Math.min(width - 15, node.x + Math.max(-14, Math.min(14, node.vx))))
      node.y = Math.max(15, Math.min(height - 15, node.y + Math.max(-14, Math.min(14, node.vy))))
    }
    paint()
    heat *= .965
    if (heat > .035) frame = requestAnimationFrame(step)
  }

  function wake(amount = 1) {
    if (reducedMotion.matches || !enabled()) return
    heat = Math.max(amount, heat)
    if (!frame) frame = requestAnimationFrame(step)
  }

  return {
    stop,
    wake,
    drag(node, x, y) {
      held = node
      node.x = x
      node.y = y
      node.vx = node.vy = 0
      paint()
      wake(.78)
    },
    release(node) {
      held = null
      node.anchorX = node.x * .7 + node.anchorX * .3
      node.anchorY = node.y * .7 + node.anchorY * .3
      wake(.9)
    }
  }
}
