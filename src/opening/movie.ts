// Imported only by the review-room export. The game and normal review
// playback do not download an encoder, run a recorder or create a second GL context.
import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny'
import { dialogue, duration, ease, openingSequence, rehearse, type OpeningClock } from './sequence'

const width = 1920,
  height = 1080,
  pictureHeight = 876,
  top = (height - pictureHeight) / 2
const fps = 24,
  samples = 3
export type PrintFrame = (clock: OpeningClock) => HTMLCanvasElement
function letter(ctx: CanvasRenderingContext2D, clock: OpeningClock) {
  const t = clock.time,
    s = clock.timecode
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f1eee7'
  if (t >= 33.5 && t < 36) {
    ctx.globalAlpha = ease(t, 33.5, 33.79) * (1 - ease(t, 35.63, 35.97))
    ctx.font = '400 27px "Helvetica Neue",Arial,sans-serif'
    ctx.letterSpacing = '13px'
    ctx.fillText('CHAPTER 1', width / 2 + 6, 477)
    ctx.font = '600 65px "Songti SC","Noto Serif SC",serif'
    ctx.letterSpacing = '20px'
    ctx.fillText('工业一号舰', width / 2 + 10, 584)
    ctx.letterSpacing = '0px'
    ctx.globalAlpha = 1
  }
  const line = dialogue.find(([a, b]) => s >= a && s < b)
  if (!line) return
  const [, , who, text] = line
  ctx.save()
  ctx.textAlign = 'left'
  ctx.letterSpacing = '1.5px'
  ctx.textBaseline = 'alphabetic'
  const font = '500 32px "PingFang SC","Noto Sans SC",sans-serif'
  ctx.font = font
  const w = ctx.measureText(text).width
  ctx.font = '500 23px "PingFang SC","Noto Sans SC",sans-serif'
  const tag = ctx.measureText(who).width + 22,
    x = (width - w - tag) * 0.5,
    y = height - top - 40
  ctx.fillStyle = who === '祝影' ? '#c4e7f7' : '#ffcd96'
  ctx.shadowBlur = 7
  ctx.shadowColor = 'black'
  ctx.shadowOffsetY = 2
  ctx.fillText(who, x, y)
  ctx.fillStyle = '#f7f7f4'
  ctx.font = font
  ctx.lineWidth = 3.3
  ctx.lineJoin = 'round'
  ctx.strokeStyle = 'rgba(2,7,11,.71)'
  ctx.strokeText(text, x + tag, y)
  ctx.fillText(text, x + tag, y)
  ctx.restore()
}

export async function printMovie(
  render: PrintFrame,
  mix: () => Promise<AudioBuffer>,
  signal: AbortSignal,
  progress: (info: string) => void,
) {
  const videoRate = 13500000,
    audioRate = 192000
  const supported = async (video: 'avc' | 'vp9', audio: 'aac' | 'opus') =>
    (await canEncodeVideo(video, { width, height, frameRate: fps, bitrate: videoRate })) &&
    (await canEncodeAudio(audio, { sampleRate: 48000, numberOfChannels: 2, bitrate: audioRate }))
  const mp4 = await supported('avc', 'aac')
  if (!mp4 && !(await supported('vp9', 'opus')))
    throw Error('当前浏览器无法编码 MP4 或 WebM，请使用支持 WebCodecs 的桌面浏览器。')
  const target = new BufferTarget()
  const output = new Output({ target, format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat() })
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })!
  const video = new CanvasSource(canvas, {
    codec: mp4 ? 'avc' : 'vp9',
    bitrate: videoRate,
    keyFrameInterval: 2,
  })
  const audio = new AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', bitrate: audioRate })
  output.addVideoTrack(video, { frameRate: fps })
  output.addAudioTrack(audio)
  const ext = mp4 ? 'mp4' : 'webm'
  progress('正在混音 · ' + ext.toUpperCase())
  const track = await mix()
  const clock = openingSequence()
  clock.pause(false)
  await document.fonts.ready
  signal.throwIfAborted()
  await output.start()
  try {
    const frames = duration * fps
    const block = 48000
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, width, height)
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted()
      if (i % fps === 0) {
        const chunk = new AudioBuffer({ length: block, numberOfChannels: 2, sampleRate: block })
        const start = (i / fps) * block
        for (const c of [0, 1])
          chunk.getChannelData(c).set(track.getChannelData(c).subarray(start, start + block))
        await audio.add(chunk)
      }
      // Each exposure samples three independently solved 3D poses over a
      // half-frame shutter. No frame duplication when the GPU runs slowly.
      let exposure = 0
      for (let j = 0; j < samples; j++) {
        const time = (i + ((j + 0.5) / samples) * 0.5) / fps
        const previous = clock.timecode
        rehearse(clock)
        clock.tick(time - clock.real)
        if (
          [
            2.68, 9.6, 14.4, 17.36, 24, 26.28, 29.07, 37, 46, 52, 54.8, 57, 61.92, 68.92, 77, 87, 105,
          ].some((c) => previous < c && clock.timecode >= c)
        )
          exposure = 0
        ctx.globalAlpha = 1 / ++exposure
        const canvas = render(clock)
        ctx.drawImage(canvas, 0, top, width, pictureHeight)
      }
      ctx.globalAlpha = 1
      if (i >= frames - 3) {
        ctx.fillStyle = '#000'
        ctx.fillRect(0, 0, width, height)
      } else letter(ctx, clock)
      await video.add(i / fps, 1 / fps)
      if (!(i % 12))
        progress(
          '正在渲染 · ' + String(clock.shot).padStart(2, '0') + ' 镜　' + i + ' / ' + frames + ' 帧',
        )
    }
    if (clock.progress + clock.serviceStage !== 12 || clock.timecode < duration - 0.08)
      throw Error('演出没有完整通过全部互动节点。')
    video.close()
    audio.close()
    await output.finalize()
    if (!target.buffer) throw Error('没有生成影片数据。')
    return { name: 'Cradle-Opening.' + ext, data: new Blob([target.buffer], { type: 'video/' + ext }) }
  } catch (error) {
    await output.cancel()
    throw error
  }
}
