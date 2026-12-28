# 摇篮 · 资源记录

## 舱外服

[Grab3D · Astronaut in Spacesuit](https://grab3d.com/models/characters/astronaut-in-spacesuit/) 提供了带 24 个关节和 PBR 贴图的原始宇航服。原作者披露使用 Meshy 辅助生成并在 Blender 中整理。[原始声明](https://grab3d.com/dl/astronaut-in-spacesuit/LICENSE.txt) 随资产保存在 [maintenance-eva-LICENSE.txt](../characters/maintenance-eva-LICENSE.txt)，采用 CC0 1.0。

运行资源 [maintenance-eva.glb](../characters/maintenance-eva.glb) 保留骨骼和纹理，提供两套索引。重新构建时运行 `node scripts/prepare-opening-suit.mjs /path/to/original.glb`，输入为未处理的原始 GLB。运行时在肩部接入连续服装网格，指节、腕环、灯具、背包救援带、动作和摄影机由本项目制作。

## 表面

以下 [Poly Haven CC0](https://polyhaven.com/license) 资源均保留 1K 原图的颜色、OpenGL 法线和 ARM 三张纹理。ARM 的三个通道分别记录环境遮蔽、粗糙度和金属度。

- [Denim Fabric 02](https://polyhaven.com/a/denmin_fabric_02) 用于压力服和编织系绳，文件名前缀保留源站拼写 `denmin_fabric_02`。
- [Metal Plate 02](https://polyhaven.com/a/metal_plate_02) 用于散热管、支座和检修面板。
- [Rusty Metal 03](https://polyhaven.com/a/rusty_metal_03) 用于扶手的涂层和磨损。

## 声音

开场配乐、工具拟音和祝影的中文台词通过 Sound 为本项目生成。对白与拟音分段存储，素材本身不包含游戏的触发时序。搭档当前保留字幕和通讯接通声。没有把音色标识、创作工具的续作文件或工作区凭据打入游戏。
