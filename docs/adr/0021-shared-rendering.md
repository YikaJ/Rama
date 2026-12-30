# 0021 · 让新场景复用引擎

已采纳 · 2026-12-30

[0018](0018-unified-renderer.md)统一了分辨率和帧预算。[0020](0020-park-frame-pacing.md)在中央公园验证了可见性、远景、倒影和镜头响应。现在从[渲染入口](../../src/rendering/index.ts)直接取用这些机制，场景负责提供内容和必要的空间信息。

## 新地点从哪里开始

在已连通的世界增加街区、车站或舱室时，把物件挂到现有场景，沿用它的引擎、相机、输入和仿真时钟。场景切换期间的资源准备不能推进剧情或触发 QTE。

创建独立世界时可以从[独立示例](../../examples/renderer/main.ts)开始。执行 `npm run dev -- --port 5186`，打开[示例页](http://127.0.0.1:5186/examples/renderer/)。它只导入 Three.js 和共享渲染入口。拖动可环顾，滚轮调整距离，按 P 查看性能。示例使用一批灯柱、一组转环和一块镜面，便于确认远景、反射和相机移动是否正常。它不在游戏主包里。

| 要解决的问题 | 可以直接用的能力 | 场景仍要决定的事情 |
|---|---|---|
| 分辨率、抗锯齿、帧预算 | `createSceneRenderer`、`engine.resizeView`、`engine.watch`、`engine.frame`、`post.draw` | 视口、相机、质量档和仿真时间。已有合成器可用 `createEngine` 与 `attach` |
| 大批物件和细节分级 | `Batch.buildTiles`、`SceneView`、`tierFor`、`visibleInstances`、`uploadInstances` | 空间分块、包围体、细节模型和阈值。高速移动或摆动的部件需要运动余量 |
| 地平线与极远几何 | `distantPass` 提供背景网格、独立深度、转向预留和四角检查 | 远景几何、可接受的移动误差、远景像素上限。动态事件或光照突变时调用 `invalidate()` |
| 镜面、光照与反弹光 | `planarCapture`、`captureScene`、`withTarget` | 哪些物件参与倒影、何时需要高频刷新、哪些变化要强制刷新 |
| 预热与驻留 | `prepareOnce`、`frameSlice`、`SceneSlot`、`post.prepare`、`warmupPass` | 分批建模的边界、要提前看见的机位、资源释放时机。延迟准备失败后允许重试 |
| 程序化表面 | `grainMap`、`windGLSL`、`plantShadowGLSL`、`alphaAtlas`、`shaderTextures` | 材质风格、字体与纹理。通过 `onBeforeCompile` 注入的贴图可用 `shaderTextures` 显式登记 |
| 慢帧和性能报告 | `toggleFrameMeter`、`engine.observe`、`FrameHistory` | 何时显示、是否需要按动作或分镜记录。关闭实时面板会停用对应的 CPU 样本和分位数计算 |

## 一帧怎样交接

1. 传给 `engine.frame` 的是浏览器实际帧间隔，单位为毫秒。暂停、慢动作和固定步长只作用于仿真。使用外部 HDR 合成时选择 `external`，WebGL 查询不包含外部合成器。统一预算仍以 60 Hz 为目标。
2. 更新角色、交通和摄像机。对同一局部坐标系保留一个 [SceneView](../../src/rendering/visibility.ts)。用 `view.update(camera, engine.layout!.viewport[1], root.matrixWorld)` 更新。先更新根物件的世界矩阵。视锥与相机位置现在处于该根物件的局部坐标系。距离和阈值使用统一度量，缩放过的模型需按实际尺寸提供边界。舷窗裁剪用 `narrow`，移动子坐标系用 `relativeTo`。
3. 对静态物件，视图没有变化时可以跳过重新筛选。其他物件还要检查各自的脏标记。画外物件仍可能遮光、反射、运动或参与碰撞。[批次工具](../../src/rendering/instances.ts)只提交本帧有效的实例前缀，切勿用主视锥直接删除投影物件。屏幕细节以逻辑视口为准，图像采样以实际渲染目标为准。
4. 先更新离屏目标，再绘制主画面。平面反射器在创建时接管一次，绘制前调用返回的更新函数。它按平面可见部分检查缓存，保留波纹扰动的边界。临时渲染目标绑定期间同步提交，异步等待放在目标恢复以后。独立深度的近远两次绘制可向 `post.draw` 传入 `DepthLayers`，裁剪距离由镜头决定。
5. 预热只在场景初建或出现新材质组合时执行。先设置最终的灯光和材质，调用 `await post.prepare(scene, camera)` 预编译及上传。如需额外视角，再传机位数组和同步绘制函数。只操作预热相机，保留玩家当前视图。首次初始化仍有成本，优先在目标即将被使用时准备。切换请求需要检查最后一次选择，例如[全城俯瞰](../../src/rama/index.ts)。
6. 独立世界销毁时停止输入和动画，释放该世界持有的模型、离屏目标和控件，再调用 `createSceneRenderer` 返回的 `dispose`。一段连续移动只需切换可见物件。其他世界仍在使用的共享纹理和几何保留。

## 哪些场景已接入

- [公园与城轨](../../src/rama/record.ts)、[全城俯瞰](../../src/rama/index.ts)、[剧情](../../src/story/index.ts)和[序章](../../src/opening/index.ts)使用标准电影渲染管线。[工坊、轨道城和 GM–407](../../src/render.ts)保留各自的合成效果，接入同一帧控制器、可见性、预热和计时。
- 公园、地铁、旋转居住环、港口、舱门和序章检修带复用相机投影。生活筒的反向天空、环线几何、车站层级和树冠分布仍由场景定义。湖面、喷泉和机库地坪共用平面反射。唤醒厅保留自己的反射相机和光照探针。
- [第三人称控制器](../../src/scene/thirdPerson.ts)与[跟随相机](../../src/scene/followCamera.ts)不加载运输艇。新场景可传自己的门状态、地面高度、净空查询和跟随约束。拖动和自动跟随分开处理，`directLook` 可单独控制。GM–407 的门楣、舱梯和半转方向由[登艇配置](../../src/boardingCamera.ts)提供。花坛的镜头净空留在公园配置。

## 回归方法

- `npm test` 独立打包渲染入口、第三人称控制器和示例，验证它们不加载公园、序章、剧情或现有模型。测试还覆盖移动坐标系、换层、视锥边界、空批次、预热失败、纹理去重、反射覆盖和清理。见 [引擎](../../tests/render-engine.test.mjs)、[视图](../../tests/render-view.test.mjs)与[离屏绘制](../../tests/render-passes.test.mjs)。
- 开发环境打开[公园连续转身](http://127.0.0.1:5186/?start=park&bench=sweep&quality=high&hour=16.7&cycle=1&n=320)、[花径左右扫视](http://127.0.0.1:5186/?start=flowers&bench=pan&quality=high&hour=16.7&cycle=1&n=360)和[序章第 61 秒开始的镜头](http://127.0.0.1:5186/opening?bench=shots&at=61&n=270&quality=high)。[共用回放器](../../src/rendering/benchmark.ts)以固定仿真步长运行，使用实测帧间隔。帧号只传给输入回放，不传给正式绘制。序章逐帧定位镜头，仅测绘制，QTE 操作和音频单独验收。
- 公园用相同输入、时刻、画质和分辨率比较，检查终点、平均绘制量、P95、P99 和图像。登艇在 P 面板运行全程，记录最低渲染比例。切换全景与地表时，应另记首次准备总时间和最长帧，热缓存成绩无法代表首次准备。
