# ADR-0004 按镜头尺度加载细节，按帧预算调节绘制成本

已采纳 · 2026-12-26 · 当前实施范围为 GM-407 工坊和登艇段

**用屏幕覆盖决定何时需要细节，用门后视线决定能否隐藏，用资源归属决定能否释放。** 镜头拉近后才开始创建全部内装，会把加载成本推到玩家最关注的时刻。一直保留整套内装，又会增加远景开销。我们采用提前准备、按需显示和延时释放。

## 什么时候准备、显示和释放

| 场景 | 当前做法 | 防止重犯的错误 |
|---|---|---|
| 打开工坊 | 直接读取[八张缩略图](../../public/previews)，只为当前预览装配模型 | 为画侧栏先生成所有模型，抵消按需加载的收益 |
| 外景接近驾驶舱 | 先显示风挡后的简化轮廓。靠近或将鼠标移到特写入口时提前准备。明确选中特写时优先创建，挂接后恢复当前推力 | 来回缩放时反复创建，或切回特写看到操纵杆归零 |
| 从 01R 登艇 | 固定路线要用的内装，预热驾驶舱与货舱。内隔断开始让开就显示门后内容 | 角色进门、相机还在门外时看穿艇壳 |
| 退出或拉远 | 先隐藏或卸下，短时间折返可复用。缓存期满后，所有者释放独占资源 | 每次转身都重建，或一个实例销毁了另一个实例还在用的几何 |

[SceneSlot](../../src/scene/residency.ts)负责取消未开始的预取、复用已创建的对象和到期清理。[独占组清理](../../src/scene/resources.ts)处理自有几何及标记为自有的材质和贴图，克隆实例保留共享资源。白模骨骼、动作和事件监听器由对应模块清理。验证时覆盖取消预取、短时折返、等到释放后再进舱，参见[驻留测试](../../tests/residency.test.mjs)和 [Three.js 资源释放说明](https://threejs.org/manual/pages/how-to-dispose-of-objects.html)。

### GM-407 的参数示例

[驾驶舱](../../src/models/ferry/residence.ts)用 4.3 米特征尺寸、相机距离、垂直视场和逻辑视口高度估算投影尺寸。靠近时达到 104 个逻辑像素开始预取，达到 170 才显示精细件。拉远时低于 125 退回轮廓，低于 104 启动释放计时。资源槽默认保留 10 秒。主动特写和登艇优先于距离判断。

进入和退出阈值不同，避免临界位置反复切换。动态分辨率不参与投影尺寸计算，防止 GPU 紧张时同时改变模型。这里借鉴 [Three.js LOD 的滞回机制](https://threejs.org/docs/pages/LOD.html)和 [Cesium 的屏幕空间判断](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTileset.html)，本项目只估算特征投影尺寸。

## 两个可见性反例

- **地灯消失。** 旧版把地灯并进墙体批次，隐藏一面墙时会连带少掉一排 12 盏灯。现在灯座与发光面都归地面。[测试](../../tests/stage.test.mjs)覆盖四面墙全部 16 种显隐组合，48 个灯座和发光面必须留在对应位置。合批同时看材质、运动关系和可见区域。
- **门厅漏景。** 旧版用相机横向位置决定是否绘制货舱。肩后镜头尚在艇外时，玩家已经可以透过门洞看向货舱。现在以隔断行程为准，只有视锥完全朝向封闭货舱时才通过图层省去外壳和机库。[回归测试](../../tests/boarding-camera.test.mjs)特意检查相机仍在门外的一帧。参考 [Three.js 几何合并](https://threejs.org/manual/pages/optimize-lots-of-objects.html)和 [Unity 的分区遮挡取舍](https://docs.unity3d.com/cn/2018.3/Manual/OcclusionCulling.html)。

## 运行时怎样控制成本

**进入时准备资源，静止时停止绘制。** [渲染入口](../../src/render.ts)按需加载 GLTFLoader 和白模，调用 [compileAsync 和 initTexture](https://threejs.org/docs/pages/WebGLRenderer)，再向 48 × 32 的离屏目标提交两处内装。代价是进入时有准备时间。分别测量就绪时间与首次转弯的最长帧，才能判断是否值得。登艇时没有输入、开合、基准或实时测量，待机三秒后停止提交画面，保留浏览器回调以响应唤醒。参见 [Three.js 按需渲染](https://threejs.org/manual/pages/rendering-on-demand.html)。

**局部场景使用合适的深度范围。** 共享渲染器支持大尺度对数深度。在登艇的 0.052 至 185 米裁剪范围内，[局部材质](../../src/boardingDepth.ts)恢复常规深度，给 GPU 提前剔除被挡片元的机会。[接触遮蔽](../../src/models/ferry/camera.ts)同步采用相应深度还原，退出恢复原编译钩子。升级 Three.js 时复查 [r180 的深度说明](https://github.com/mrdoob/three.js/blob/r180/src/renderers/WebGLRenderer.js#L3217-L3218)、[着色器缓存键](https://threejs.org/docs/pages/Material.html#customProgramCacheKey)和进出场景后的接缝。

**按帧预算调节。** 登艇默认开启[自适应渲染](../../src/rendering/budget.ts)，目标 60 FPS。极致档保留完整倒影，其余四档的粗糙地面只反射灯光。主光在外门行程端点更新阴影，辉光用半尺寸。移动和停下沿用相同设置。

| 负载变化 | GM-407 的响应 |
|---|---|
| 短暂波动 | 约 800 毫秒评估一次。GPU 样本充足时，避免因明显的非 GPU 瓶颈降低分辨率 |
| 持续超预算 | 在 100%、87.5%、75%、62.5% 四个内部宽高比例间调节。连续六次严重超时可提前降两级 |
| 负载回落 | 调整后冷却 1.3 秒，有余量持续约 6 秒才尝试回升。回升后很快再次过载会限制上调 25 秒。采样与恢复规则见 [0018](0018-unified-renderer.md) |

用[预算测试](../../tests/render-budget.test.mjs)检查单次长帧、持续压力和恢复，再按 [ADR-0003](0003-rendering-and-performance.md)分开验收固定画质与自适应。调节策略参考 [Unreal 动态分辨率](https://dev.epicgames.com/documentation/unreal-engine/dynamic-resolution-in-unreal-engine?lang=en-US)、[React Three Fiber 性能监控](https://r3f.docs.pmnd.rs/advanced/scaling-performance)和 [MDN WebGL 建议](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)。

## 何时重新评估

本次保留 Three.js 原生管线。GM-407 的行走碰撞使用甲板边界与八个货位，逐三角检查留在离线测试。如果实际剖析显示空间查询或后处理成为主要开销，再在同一路线上比较 [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) 或 [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing)。

空间站的分区和加载策略留到后续。新场景先标出最近机位、透过开口可见的区域、剧情必须保留的内容和资源所有者，再测量自己的切换阈值。
