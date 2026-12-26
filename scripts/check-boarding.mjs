// Usage: node scripts/check-boarding.mjs <GM407-boarding-*.json> [...]
import { readFile } from 'node:fs/promises'
const files = process.argv.slice(2)
if (!files.length) throw new Error('请指定从登艇性能面板导出的 JSON 文件')
for (const file of files) {
  const run = JSON.parse(await readFile(file, 'utf8'))
  if (!['boarding', 'cargo'].includes(run.route) || !run.finished)
    throw new Error('需要完整的登艇或开箱测试报告')
  const areas =
    run.route === 'cargo'
      ? ['聚焦移动', '开箱 B1', '开箱 A2', '开箱 B3', '三箱全开', '合箱复压']
      : ['07 号泊位', '登船梯', '登艇门厅', '驾驶舱舷梯', '驾驶舱', '货舱']
  if (areas.some((a) => !run.byAction?.[a]?.frames))
    throw new Error('缺少路线分段 ' + run.route)
  // Older reports predate the scheduler. New ones must end without
  // jobs in flight and retain the same ordering and clock guarantees.
  const motion = run.resources?.motion
  if (motion) {
    const order = new Map(motion.order.map((s, i) => [s.id, i]))
    if (
      order.size !== motion.order.length ||
      motion.source !== 'benchmark' ||
      motion.active !== 0 ||
      motion.frames < run.overall.frames
    )
      throw new Error('调度快照不完整 ' + file)
    for (const s of motion.order) {
      if (!Number.isSafeInteger(s.runs) || s.runs < 0 || s.runs > motion.frames)
        throw new Error('系统更新次数异常 ' + s.id)
      for (const id of s.after.concat(s.changedBy)) {
        if (!order.has(id) || order.get(id) >= order.get(s.id))
          throw new Error('前置顺序错误 ' + id + ' -> ' + s.id)
      }
    }
    const system = (id) => motion.order[order.get(id)]
    if (
      ![
        'input',
        'doors',
        'passage',
        'cases',
        'movement',
        'skeleton',
        'camera',
        'lights',
        'visibility',
        'interaction',
      ].every((id) => order.has(id))
    )
      throw new Error('缺少登艇系统 ' + file)
    if (
      system('movement').clock !== 'simulation' ||
      system('camera').clock !== 'real' ||
      system('doors').clock !== 'real'
    )
      throw new Error('登艇时间域错误')
    if (run.route === 'cargo') {
      if (
        !motion.cases.visits ||
        motion.doors.visits !== 0 ||
        system('passage').runs !== 1
      )
        throw new Error('开箱更新泄漏到舱门')
    } else if (
      motion.cases.visits ||
      !motion.doors.visits ||
      system('cases').runs !== 0 ||
      !Object.values(motion.clear).every(Boolean)
    )
      throw new Error('登艇机构更新异常')
  }
  const warnings = []
  console.log(
    file,
    run.quality,
    run.resolution.join(' × '),
    '最低渲染比例',
    run.minScale,
  )
  for (const [name, m] of [
    ['全程', run.overall],
    ...areas.map((a) => [a, run.byAction[a]]),
  ]) {
    if (
      ![m.fps, m.p95, m.p99, m.max, m.slow, m.frames, m.cpuP95].every(
        Number.isFinite,
      )
    )
      throw new Error('无效的帧统计')
    console.log(
      name,
      m.fps.toFixed(1) + ' FPS',
      'P95 / P99',
      m.p95.toFixed(1),
      m.p99.toFixed(1),
      'ms',
      '慢帧',
      m.slow + '/' + m.frames,
    )
    if (
      m.fps < 58 ||
      m.p95 > 20 ||
      m.p99 > 33.34 ||
      m.slow / Math.max(1, m.frames - 1) > 0.01 ||
      m.max > 50
    )
      warnings.push(name)
  }
  console.table(run.slowest)
  if (warnings.length) {
    console.error('需复查', warnings.join('、'))
    process.exitCode = 1
  }
}
