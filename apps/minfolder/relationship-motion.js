// Move the existing graph geometry. Relationships and folder state stay in the view.
export function createRelationshipMotion({layout, paint, enabled}) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let remaining = 0
  let held = null

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    remaining = 0
    held = null
  }

  function step() {
    frame = 0
    if (!enabled()) {
      stop()
      return
    }
    const {nodes, edges, width, height} = layout()
    const index = new Map(nodes.map(node => [node.id, node]))
    for (const node of nodes) {
      node.vx = (node.vx ?? 0) * .72
      node.vy = (node.vy ?? 0) * .72
    }

    function push(a, b, dx, dy, force) {
      if (a.id !== held) {
        const mass = a.hub ? 2.5 : 1
        a.vx += dx * force / mass
        a.vy += dy * force / mass
      }
      if (b.id !== held) {
        const mass = b.hub ? 2.5 : 1
        b.vx -= dx * force / mass
        b.vy -= dy * force / mass
      }
    }

    for (const edge of edges) {
      const a = index.get(edge.source), b = index.get(edge.target)
      const dx = b.x - a.x, dy = b.y - a.y
      const distance = Math.max(1, Math.hypot(dx, dy))
      const desired = a.group === b.group ? 48 : 170
      const extension = Math.max(-45, Math.min(45, distance - desired))
      push(a, b, dx / distance, dy / distance, extension * .055)
    }

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j]
        const dx = b.x - a.x || .1, dy = b.y - a.y || .1
        const distance = Math.hypot(dx, dy)
        const gap = Math.max(6,a.radius + 2) + Math.max(6,b.radius + 2) + 4
        if (distance < gap) push(a, b, dx / distance, dy / distance, (distance - gap) * .25)
      }
    }

    for (const node of nodes) {
      if (node.id === held) continue
      node.vx += (node.anchorX - node.x) * .018
      node.vy += (node.anchorY - node.y) * .018
      node.x = Math.max(15, Math.min(width - 15, node.x + Math.max(-12, Math.min(12, node.vx))))
      node.y = Math.max(15, Math.min(height - 15, node.y + Math.max(-12, Math.min(12, node.vy))))
    }
    paint()
    if (--remaining > 0) frame = requestAnimationFrame(step)
  }

  function wake(duration) {
    if (reducedMotion.matches || !enabled()) return
    remaining = Math.max(duration, remaining)
    if (!frame) frame = requestAnimationFrame(step)
  }

  return {
    stop,
    wake,
    drag(node, x, y) {
      held = node.id
      node.x = x
      node.y = y
      node.vx = node.vy = 0
      paint()
      wake(20)
    },
    release(node) {
      held = null
      // Keep part of the user's adjustment while the neighborhood relaxes.
      node.anchorX = node.x * .65 + node.anchorX * .35
      node.anchorY = node.y * .65 + node.anchorY * .35
      wake(45)
    }
  }
}
