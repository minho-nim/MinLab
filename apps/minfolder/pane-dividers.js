// Fractions belong to the layout slots, so moving a folder to another slot preserves its size.
export function createPaneDividers(grid) {
  const layouts = new Map()
  let layoutKey
  return function sync(count, layout, maximized) {
    const key = maximized || count < 2 ? 'single' : count + '-' + layout
    if (key === layoutKey) return
    layoutKey = key
    for (const grip of grid.querySelectorAll('.pane-divider')) grip.remove()
    grid.style.removeProperty('grid-template-columns')
    grid.style.removeProperty('grid-template-rows')
    if (key === 'single') return

    const columns = layout === 'side' ? count : layout === 'stack' ? 1 : 2
    const rows = Math.ceil(count / columns)
    if (!layouts.has(key)) layouts.set(key, {
      columns: Array(columns).fill(1 / columns),
      rows: Array(rows).fill(1 / rows)
    })
    const sizes = layouts.get(key)

    function addAxis(axis) {
      const horizontal = axis === 'columns'
      const tracks = sizes[axis]
      const property = 'grid-template-' + axis
      const dimension = horizontal ? 'width' : 'height'
      const coordinate = horizontal ? 'clientX' : 'clientY'
      const grips = []
      function paint() {
        grid.style.setProperty(property, tracks.map(weight => 'minmax(0,' + weight + 'fr)').join(' '))
        for (const [i, grip] of grips.entries()) {
          grip.setAttribute('aria-valuenow', Math.round(100 * tracks[i] / (tracks[i] + tracks[i + 1])))
        }
      }
      for (let i = 0; i + 1 < tracks.length; i++) {
        const grip = document.createElement('div')
        grip.className = 'pane-divider'
        grip.tabIndex = 0
        grip.setAttribute('role', 'separator')
        grip.setAttribute('aria-orientation', horizontal ? 'vertical' : 'horizontal')
        grip.setAttribute('aria-label', (horizontal ? '열' : '행') + ' ' + (i + 1) + ' 창 크기 조절')
        grip.title = '끌거나 방향키로 창 크기 조절 · 두 번 눌러 균등 분할'
        if (horizontal) {
          grip.style.gridColumn = (i + 1) + " / " + (i + 2)
          grip.style.gridRow = count === 3 && layout === 'grid' ? '1 / 2' : '1 / -1'
        } else {
          grip.style.gridColumn = '1 / -1'
          grip.style.gridRow = (i + 1) + " / " + (i + 2)
        }
        function startResize() {
          const style = getComputedStyle(grid)
          const gap = parseFloat(horizontal ? style.columnGap : style.rowGap)
          const length = grid.getBoundingClientRect()[dimension] - gap * (tracks.length - 1)
          const initial = tracks[i], pair = initial + tracks[i + 1]
          const minimum = Math.min(pair / 2, (horizontal ? 112 : 56) / Math.max(1, length))
          return delta => {
            tracks[i] = Math.max(minimum, Math.min(pair - minimum, initial + delta / Math.max(1, length)))
            tracks[i + 1] = pair - tracks[i]
            paint()
          }
        }
        grip.onpointerdown = event => {
          if (event.button !== 0) return
          event.preventDefault()
          grip.focus({preventScroll:true})
          grip.setPointerCapture(event.pointerId)
          const start = event[coordinate], resize = startResize()
          grip.onpointermove = move => resize(move[coordinate] - start)
          grip.onlostpointercapture = () => { grip.onpointermove = null }
        }
        grip.onkeydown = event => {
          const keys = horizontal ? ['ArrowLeft','ArrowRight'] : ['ArrowUp','ArrowDown']
          if (!keys.includes(event.key)) return
          event.preventDefault()
          startResize()(event.key === keys[0] ? -12 : 12)
        }
        grip.ondblclick = () => {
          const half = (tracks[i] + tracks[i + 1]) / 2
          tracks[i] = tracks[i + 1] = half
          paint()
        }
        grid.append(grip)
        grips.push(grip)
      }
      paint()
    }
    addAxis('columns')
    addAxis('rows')
  }
}
