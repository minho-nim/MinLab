// The seeded layout gives communities a useful starting position. Springs and
// repulsion determine where nodes settle, including after a node is dragged.
export function createRelationshipMotion({layout, paint, enabled}) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let heat = 0
  let held = null
  let graph
  let links = []
  let activeNodes = []

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    heat = 0
    held = null
  }

  function push(a, b, dx, dy, force) {
    if (a !== held) {
      const mass = Math.min(2.2, 1 + Math.max(0, a.radius - 4) * .12)
      a.vx += dx * force / mass
      a.vy += dy * force / mass
    }
    if (b !== held) {
      const mass = Math.min(2.2, 1 + Math.max(0, b.radius - 4) * .12)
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
      links = edges.map(edge => {
        const a = index.get(edge.source), b = index.get(edge.target)
        const sameGroup = a.groupKey === b.groupKey
        const length = edge.kind === 'bridge' ? 235 : !sameGroup ? 156 : edge.kind === 'folder' && !a.projectCenter ? 37 : edge.kind === 'project' ? 69 : 52
        const stiffness = edge.kind === 'bridge' ? .006 : (edge.kind === 'type' || edge.kind === 'compare') ? .014 : edge.kind === 'project' ? .022 : .034
        return {a, b, length, stiffness}
      })
      activeNodes = nodes.filter(node => node.degree > 0)
    }
    const spread = Math.max(.5, Math.min(1.25, Math.sqrt(width * height / Math.max(1, nodes.length) / 3700)))
    for (const node of activeNodes) {
      node.vx = (node.vx ?? 0) * .76
      node.vy = (node.vy ?? 0) * .76
    }
    for (const {a, b, length, stiffness} of links) {
      const dx = b.x - a.x, dy = b.y - a.y
      const distance = Math.max(1, Math.hypot(dx, dy))
      const desired = length * spread
      const extension = Math.max(-65, Math.min(65, distance - desired))
      push(a, b, dx / distance, dy / distance, extension * stiffness * heat)
    }

    const cellSize = 90, cells = new Map()
    const stride = Math.ceil(width / cellSize) + 2
    for (const a of activeNodes) {
      const column = Math.floor(a.x / cellSize), row = Math.floor(a.y / cellSize)
      const cell = row * stride + column
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          for (const b of cells.get(cell + dy * stride + dx) ?? []) {
            const x = b.x - a.x, y = b.y - a.y, squared = x * x + y * y
            if (squared > cellSize * cellSize) continue
            const distance = Math.max(1, Math.sqrt(squared))
            const gap = Math.max(6, a.radius + 2) + Math.max(6, b.radius + 2) + 4
            const repulsion = 360 * spread / Math.max(36, squared)
            const collision = Math.max(0, gap - distance) * .22
            push(a, b, squared ? x / distance : 1, y / distance, -(repulsion + collision) * heat)
          }
        }
      }
      if (!cells.has(cell)) cells.set(cell, [])
      cells.get(cell).push(a)
    }

    for (const node of activeNodes) {
      if (node === held) continue
      // A mild pull to each community's hub keeps isolated clusters in view.
      const anchorStrength = node.hub ? .008 : .0025
      node.vx += (node.anchorX - node.x) * anchorStrength * heat
      node.vy += (node.anchorY - node.y) * anchorStrength * heat
      node.x = Math.max(15, Math.min(width - 15, node.x + Math.max(-14, Math.min(14, node.vx))))
      node.y = Math.max(15, Math.min(height - 15, node.y + Math.max(-14, Math.min(14, node.vy))))
    }
    paint()
    heat *= .94
    if (heat > .035) frame = requestAnimationFrame(step)
  }

  function wake(amount = 1) {
    if (reducedMotion.matches || !enabled() || !layout().edges.length) return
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
      if (reducedMotion.matches || !node.degree) {
        if (!frame) frame = requestAnimationFrame(() => {frame = 0;paint()})
      } else wake(.78)
    },
    release(node) {
      held = null
      node.anchorX = node.x
      node.anchorY = node.y
      wake(.68)
    }
  }
}
