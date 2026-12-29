# 0018 · 统一实时渲染与分辨率

已采纳 · 2026-12-29

适用于罗摩号漫游与城轨、生活筒全景、序章、剧情、模型工坊、GM–407 登艇和轨道城。接续 [0003 画质验收](0003-rendering-and-performance.md)、[0004 帧预算](0004-gm407-scene-detail-and-frame-budget.md) 和 [0016 公园光照](0016-rama-park-lighting.md)。

## 现场

R04 站台在高分屏上能跑到 120 FPS，面板仍显示 100%，但车顶斜线有大台阶，站牌的细笔画挤在一起。旧版高档先把目标限制在 184 万像素，再把这个目标当作百分比的分母。模拟 1712 × 982 的窗口、设备像素比 2 时，显示区域是 3424 × 1964，原先只生成 1791 × 1027，约占实际显示像素的 27.4%。低密度画面再铺满整个窗口，字体和几何覆盖一起丢失。单独关闭镜头滤镜没有恢复这些信息。

还有一种外观相近的故障。电梯井、加强筋和灯条的 18 个端面与站台地砖共面，镜头轻转约 0.11° 就能使黑白条纹换位置。提高分辨率也能复现。承重构件的顶面现在接入梁内，地砖缝在地面材质内按像素覆盖率计算。新站台的检查直接读取装配后的网格，见[车站测试](../../tests/rail.test.mjs)。

## 决策

一个可玩世界持有一套 [RenderEngine](../../src/rendering/engine.ts)、一台主相机和一条交互时间线。引擎拥有 WebGL 上下文、显示密度、可用采样数、计时、帧预算和呈现尺寸。场景负责资产、可见性、相机、仿真和需要的光学效果。镜子、阴影、探针和生活筒远景可以持有独立离屏目标，但只能在同一帧内向主画面提供输入。

| 空间 | 单位与用途 |
|---|---|
| viewport | CSS 像素，用于画幅、输入和物体投影大小。植被细节按逻辑尺寸选择，改变显示密度不会让远处的叶片数量翻四倍 |
| screen | 当前渲染区域的 CSS 宽高乘设备像素比并取整。序章取实际电影画幅，其他全屏入口取游戏窗口 |
| output | 呈现画布，尽量匹配 screen。受显卡边长和内存保护限制。设备旋转、移到另一台显示器、浏览器变焦时重新测量 |
| scene | 投影世界、场景深度和重后期使用的内部尺寸。先受[画质预算](../../src/quality.ts)约束，再乘动态比例。调节时保持 output、UI、碰撞、演员身高和动画时钟不变 |

P 面板展示场景尺寸、相对 screen 的宽度百分比和输出尺寸。仅当输出与屏幕相符才标为原生。固定导出和预热通过 `engine.fixed` 指定精确尺寸，结束后恢复运行时视口。

## 一帧的执行顺序

1. 使用真实帧间隔读取上一批异步 GPU 样本。只把仿真时间交给暂停或子弹时间处理。用于帧预算的间隔保持原速。
2. 对持续压力调整内部目标。画质具备多重采样时，先释放额外覆盖样本，再依次尝试 87.5%、75%、62.5%。连续六个严重长帧可以直接降两级。单次资源上传仍计入报告，控制器计算均值时排除最慢一帧，按超时比例降档还要看到跨越 320 毫秒的慢帧。短期回升失败后冷却，之后仍可恢复。
3. 在场景颜色和深度目标上使用显卡同时支持的 2× 或 4× MSAA。按总样本数和设备内存预算选择。没有合适的组合时走单采样边缘处理。GM–407 的后期处理会交换两个全分辨率目标，保留原来的接触阴影、辉光与 FXAA，在最终采样位置做重建。
4. [电影管线](../../src/rendering/film.ts)和[显示重建](../../src/rendering/resolve.ts)按输出分辨率合成。原生时直接读取，缩放时使用归一化的五次采样 Catmull–Rom 重建，限制明暗过冲。深度和交互遮罩保留自己的采样规则。重建不使用前帧历史，转身、遮挡和剪辑切镜不会引入历史残影。
5. 支持扩展动态范围的漫游画面用 WebGPU 接收实际使用的矩形，最后在原生画布上解码。适配器未就绪或失效时照常呈现 SDR。WebGL 的时间查询不含跨接口拷贝和最终呈现，因此外部合成模式由实测帧间隔控制，单列的 GPU 数字只代表 WebGL 阶段。调色只执行一次。

设计参考 [Unreal Engine 的屏幕百分比与空间重建](https://dev.epicgames.com/documentation/en-us/unreal-engine/screen-percentage-with-temporal-upscale-in-unreal-engine) 和 [动态分辨率](https://dev.epicgames.com/documentation/en-us/unreal-engine/dynamic-resolution-in-unreal-engine)。具体实现基于项目已有的 Three.js WebGL 2 和 [RenderTarget](https://threejs.org/docs/pages/RenderTarget.html)。当前没有使用时域超分辨率。

## 接入新内容

在已有连续世界里新增地点时，把几何挂到现有场景，随世界更新可见性和灯光。例如站台、电梯、车厢与公园共用同一个漫游入口。只有独立加载的世界才创建渲染器。

```ts
const {engine, renderer, post} = createSceneRenderer(canvas)
function resize() {
  engine.resize(innerWidth, innerHeight, readQuality())
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
engine.watch(resize)
resize()
let last = 0
renderer.setAnimationLoop(now => {
  const ms = last ? now - last : 0
  last = now
  engine.frame(ms, 'district', () => {
    update(Math.min(ms / 1000, 0.08))
    post.draw(scene, camera, now / 1000)
  })
})
```

特殊效果通过 `post.output` 接入。已有后期合成器可由 `createEngine` 建立同一帧控制器并用 `engine.attach` 接收尺寸。场景代码不再直接设置主画布尺寸、另建 WebGL 上下文或另算帧预算。[入口约束和回归用例](../../tests/render-engine.test.mjs)在 npm test 中执行。

## 验收

- 固定机位比较同一物理像素范围的站牌、黄线和角色肩线。另测 1×、2×、非整数像素比及横竖屏变化。不能只用缩小后的整屏截图验收。
- 从草坪跑到站口、乘梯、乘车并回到湖边，分别检查遮挡、反射、阴影和字幕。检查切换画质、隐藏标签页再返回、HDR 设备未响应与丢失时的行为。
- 以 60 FPS、每帧 16.67 毫秒为预算，单独记录帧间隔 P95、P99、最长帧、样本数和低于目标的段落。全程均值不替代慢帧检查。改变目标设备时需重新测量。
