// Compile once per scene. "after" orders two systems, while "changedBy"
// additionally lets a consumer sleep until one of its producers publishes.
// A producer returning true signals a change for this frame only.
export type TimeDomain = 'real' | 'simulation'
export type FrameSystem = {
  id: string
  label?: string
  after?: readonly string[]
  changedBy?: readonly string[]
  priority?: number
  clock?: TimeDomain
  when?: () => boolean
  run: (dt: number) => boolean | void
}

export function framePlan(systems: readonly FrameSystem[]) {
  const names = new Map<string, FrameSystem>()
  for (const system of systems) {
    if (!system.id.trim() || names.has(system.id))
      throw new Error('Invalid or duplicate system: ' + system.id)
    if (!Number.isFinite(system.priority ?? 0))
      throw new Error('Invalid priority: ' + system.id)
    names.set(system.id, system)
  }
  const dependencies = new Map<string, Set<string>>()
  for (const system of systems) {
    const deps = new Set([...(system.after ?? []), ...(system.changedBy ?? [])])
    for (const id of deps)
      if (!names.has(id))
        throw new Error('Missing dependency: ' + system.id + ' -> ' + id)
    dependencies.set(system.id, deps)
  }
  const compare = (a: FrameSystem, b: FrameSystem) =>
    (b.priority ?? 0) - (a.priority ?? 0) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  const ordered: FrameSystem[] = []
  while (dependencies.size) {
    let next: FrameSystem | undefined
    for (const [id, deps] of dependencies) {
      if (deps.size) continue
      const candidate = names.get(id)!
      if (!next || compare(candidate, next) < 0) next = candidate
    }
    if (!next) {
      const trail: string[] = []
      let id = dependencies.keys().next().value!
      while (!trail.includes(id)) {
        trail.push(id)
        id = dependencies.get(id)!.values().next().value!
      }
      throw new Error(
        'Circular dependency: ' +
          [...trail.slice(trail.indexOf(id)), id].join(' -> '),
      )
    }
    ordered.push(next)
    dependencies.delete(next.id)
    for (const deps of dependencies.values()) deps.delete(next.id)
  }
  const indices = new Map(ordered.map((s, i) => [s.id, i]))
  const schedule = ordered.map(
    ({ id, label, after, changedBy, priority, clock, when }) => ({
      conditional: !!when,
      id,
      label: label ?? id,
      after: [...(after ?? [])],
      changedBy: [...(changedBy ?? [])],
      priority: priority ?? 0,
      clock: clock ?? 'real',
    }),
  )
  const steps = ordered.map((system, i) => ({
    run: system.run,
    when: system.when,
    simulation: schedule[i].clock === 'simulation',
    sources: schedule[i].changedBy.map((id) => indices.get(id)!),
  }))
  const changed = new Uint8Array(steps.length)
  const runs = new Uint32Array(steps.length)
  let running = false,
    frames = 0
  function resetCounters() {
    runs.fill(0)
    frames = 0
  }
  function snapshot() {
    return { frames, order: schedule.map((s, i) => ({ ...s, runs: runs[i] })) }
  }
  function run(dt: number, scale = 1) {
    if (running) throw new Error('Frame plan cannot re-enter')
    if (!(dt >= 0 && scale >= 0 && Number.isFinite(dt * scale)))
      throw new Error('Invalid frame time')
    running = true
    try {
      const simDt = dt * scale
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]
        let due = step.sources.length === 0
        for (let j = 0; !due && j < step.sources.length; j++)
          due = !!changed[step.sources[j]]
        changed[i] = 0
        if (!due || (step.when && !step.when())) continue
        runs[i]++
        if (step.run(step.simulation ? simDt : dt) === true) changed[i] = 1
      }
      frames++
    } finally {
      running = false
    }
  }
  return { run, snapshot, resetCounters }
}
