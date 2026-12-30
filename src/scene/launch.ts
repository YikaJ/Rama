import { desktopLink } from './phone'
import { asset, hosted, portable, rememberAsset } from './paths'

export interface BootFile {
  path: string
  bytes: number
  revision: string
  group: 'opening' | 'preview'
  mime: string
}

// The poster, progress and retry controls are in the tiny first HTML response.
// Nothing here imports the renderer. It can still explain a failed module load.
const node = (id: string) => document.getElementById(id)!
const panel = node('launch')
const retry = node('launchRetry')
const copy = node('launchCopy')
const actions = node('launchActions')
const bar = node('launchBar')
const fill = bar.firstElementChild as HTMLElement
const description = node('launchDetail')
const status = node('launchStatus')
const value = node('launchValue')
let done = false
let current = 0
let watchdog = 0
retry.onclick = () => location.reload()
copy.hidden = location.protocol === 'file:'
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(desktopLink(location.href))
    copy.textContent = '链接已复制'
  } catch {
    let manual = document.querySelector<HTMLInputElement>('#manualLink')
    if (!manual) {
      manual = document.createElement('input')
      manual.id = 'manualLink'
      manual.readOnly = true
      manual.setAttribute('aria-label', '电脑端链接')
      actions.append(manual)
    }
    manual.value = desktopLink(location.href)
    manual.select()
    copy.textContent = '请长按下方链接复制'
  }
}
function onSlow() {
  if (!done) {
    actions.hidden = false
    description.textContent = '加载用时较长，可以继续等待或重新加载。'
  }
}
const mb = (n: number) => (n/1_000_000).toFixed(1)
const paint = () => new Promise<void>(resolve=>{
  if (document.hidden) { resolve(); return }
  requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))
})
function progress(percent:number,label:string,detail:string) {
  if (done) return
  window.clearTimeout(watchdog)
  watchdog = window.setTimeout(onSlow, 15000)
  actions.hidden = true
  current = Math.max(current, Math.min(100, Math.floor(percent)))
  const next=current+'%'
  if(value.textContent!==next){
    fill.style.transform = 'scaleX(' + current/100 + ')'
    bar.setAttribute('aria-valuenow',String(current))
    value.textContent = next
  }
  if(status.textContent!==label)status.textContent=label
  if(description.textContent!==detail)description.textContent=detail
}

export const launch = {
  paint,progress,
  desktop() {
    done = true
    panel.classList.add('desktopOnly')
    panel.setAttribute('role', 'main')
    bar.hidden = value.hidden = retry.hidden = true
    status.textContent = '请在电脑上体验'
    description.textContent = copy.hidden
      ? '请将完整的 HTML 文件传到电脑，用浏览器打开。'
      : '复制链接，发送到电脑，用浏览器打开即可进入游戏。'
    actions.hidden = copy.hidden
    copy.textContent = '复制游戏链接'
    copy.setAttribute('aria-live', 'polite')
    window.addEventListener('hashchange', () => {
      node('manualLink')?.remove()
      copy.textContent = '复制游戏链接'
    })
  },
  finish(destination='工业一号舰'){
    progress(100,'准备就绪',destination)
    done=true
    window.clearTimeout(watchdog)
    document.body.classList.remove('booting')
    requestAnimationFrame(()=>{
      if (panel.classList.contains('failed')) return
      panel.classList.add('ending')
      window.setTimeout(()=>{ if (panel.classList.contains('ending')) panel.remove() },450)
    })
  },
  fail(error:unknown){
    console.error(error)
    // Lazy scene transitions can fail after the initial loader has left.
    panel.classList.remove('ending')
    if (!panel.isConnected) document.body.append(panel)
    done=true
    window.clearTimeout(watchdog)
    const graphics=/WebGL|graphics context/i.test(String(error))
    panel.classList.add('failed')
    status.textContent=graphics?'未能启动 3D 画面':'加载中断'
    description.textContent=graphics
      ? '请在电脑上的 Chrome、Edge 或 Safari 中打开，确认浏览器已启用硬件加速和 WebGL 2。'
      : portable ? '请下载完整文件后，用电脑浏览器打开。聊天应用的文件预览可能无法运行游戏。'
      : '请检查网络后重试。若正在使用聊天应用的内置浏览器，请复制链接到电脑浏览器打开。'
    bar.hidden=value.hidden=true
    actions.hidden=false
  }
}

// Always count decoded HTTP response bytes. Content-Length may describe
// a compressed representation and can be absent on the edge.
export async function readPayload(file:BootFile,report:(amount:number)=>void,signal:AbortSignal){
  const response = await fetch(file.path+'?v='+file.revision,{signal})
  if(!response.ok)throw Error('HTTP '+response.status+' '+file.path)
  const blobParts:BlobPart[]=[]
  const reader=response.body?.getReader()
  let bytes=0
  if(reader){
    while(true){
      const part=await reader.read()
      if(part.done)break
      bytes+=part.value.byteLength
      blobParts.push(part.value)
      report(bytes)
    }
  }else{
    const buffer=await response.arrayBuffer()
    blobParts.push(buffer)
    bytes=buffer.byteLength
    report(bytes)
  }
  if(bytes!==file.bytes)throw Error('Incomplete asset '+file.path)
  return new Blob(blobParts,{type:file.mime})
}

async function loadFiles(files:BootFile[]){
  const total=files.reduce((n,item)=>n+item.bytes,0)
  const received=Array<number>(files.length).fill(0)
  let next=0,complete=0
  const controller=new AbortController()
  function update() {
    const bytes=received.reduce((n,b)=>n+b,0)
    progress(4+74*bytes/total,'正在载入资源',mb(bytes)+' / '+mb(total)+' MB　·　'+complete+' / '+files.length+' 项')
  }
  async function lane(){
    while(next<files.length){
      const index=next++,file=files[index]
      for(let attempt=0;attempt<2;attempt++){
        const request=new AbortController()
        const stop=()=>request.abort()
        controller.signal.addEventListener('abort',stop,{once:true})
        let timer=window.setTimeout(stop,35000)
        try{
          const data=await readPayload(file,(size)=>{
            clearTimeout(timer)
            timer=window.setTimeout(stop,35000)
            received[index]=size
            update()
          },request.signal)
          rememberAsset(file.path,data)
          complete++
          update()
          break
        }catch(error){
          if(controller.signal.aborted||attempt===1) throw error
          received[index]=0
          update()
        }finally{
          clearTimeout(timer)
          controller.signal.removeEventListener('abort',stop)
        }
      }
    }
  }
  update()
  try{await Promise.all(Array.from({length:Math.min(files.length,5)},lane))}
  catch(error){controller.abort();throw error}
}

export async function prepareGame(opening:boolean){
  progress(1,'正在启动','检查图形支持')
  await paint()
  if(typeof WebGL2RenderingContext==='undefined')throw Error('WebGL 2 unavailable')
  if(hosted){
    const manifest=JSON.parse(node('cradleFiles').textContent!) as BootFile[]
    const group=opening?'opening':'preview'
    const files=manifest.filter(item=>item.group===group)
    if(!files.length)throw Error('Missing game manifest')
    await loadFiles(files)
  } else if(portable){
    const files=Array.from(document.querySelectorAll('script[data-mime]'))
      .map(n=>n.id).filter(path=>opening?path.startsWith('/opening/')||path.endsWith('/maintenance-eva.glb'):path.startsWith('/previews/'))
    for(const [i,path] of files.entries()){
      asset(path)
      progress(4+74*(i+1)/files.length,'读取内嵌资源',(i+1)+' / '+files.length+' 项')
      if(i%4===3)await paint()
    }
  }
  progress(hosted||portable?80:10,'正在启动三维场景',opening?'准备舱外检修':'准备模型工坊')
  await paint()
}
