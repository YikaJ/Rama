import { defaultCadence, gangway, type Cadence } from './models/ferry/layout'

const key = 'gm407-stair-cadence'
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(v * 10) / 10))
function read() {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (Number.isFinite(data?.walk) && Number.isFinite(data?.run)) {
      const walk = clamp(data.walk, 1.2, 5)
      return { walk, run: clamp(data.run, Math.max(walk, 1.5), 7) }
    }
  } catch {}
  return { ...defaultCadence }
}

export function stepControls(trial: (running: boolean) => void) {
  const rates: Cadence = read()
  const item = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T
  const panel = item('cadencePanel'),
    button = item('cadenceButton')
  const walk = item<HTMLInputElement>('walkPace'),
    run = item<HTMLInputElement>('runPace')
  function display(save = false) {
    for (const k of ['walk', 'run'] as const) {
      const value = rates[k]
      item<HTMLInputElement>(k + 'Pace').value = String(value)
      item(k + 'Frequency').textContent = value.toFixed(1) + ' 步/秒'
      item(k + 'Duration').textContent =
        '约 ' + (gangway.steps / value).toFixed(1) + ' 秒'
    }
    if (save)
      try {
        localStorage.setItem(key, JSON.stringify(rates))
      } catch {}
  }
  walk.oninput = () => {
    rates.walk = clamp(walk.valueAsNumber, 1.2, 5)
    rates.run = Math.max(rates.run, rates.walk)
    display(true)
  }
  run.oninput = () => {
    rates.run = clamp(run.valueAsNumber, 1.5, 7)
    rates.walk = Math.min(rates.walk, rates.run)
    display(true)
  }
  item('paceDefault').onclick = () => {
    Object.assign(rates, defaultCadence)
    display(true)
  }
  item('walkTrial').onclick = () => trial(false)
  item('runTrial').onclick = () => trial(true)
  function setOpen(open: boolean) {
    panel.hidden = !open
    button.setAttribute('aria-expanded', String(open))
    if (open) display()
    button.blur()
  }
  button.onclick = () => setOpen(panel.hidden)
  item('paceClose').onclick = () => setOpen(false)
  function enable(on: boolean) {
    button.hidden = !on
    setOpen(false)
  }
  function dispose() {
    button.onclick = walk.oninput = run.oninput = null
    for (const name of ['paceClose', 'walkTrial', 'runTrial', 'paceDefault'])
      item(name).onclick = null
  }
  return { rates, enable, setOpen, opened: () => !panel.hidden, dispose }
}
