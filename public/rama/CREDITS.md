# 罗摩号 · 中央公园与唤醒厅

| 原始材质 | 作者 | 授权 | 随项目交付 |
| --- | --- | --- | --- |
| [Grass 004](https://ambientcg.com/view?id=Grass004) | Lennart Demes / ambientCG | [CC0](https://docs.ambientcg.com/license/) | lawn、lawn-normal、lawn-ao |
| [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02) | Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | pavers、pavers-normal、pavers-arm |
| [Marble 01](https://polyhaven.com/a/marble_01) | Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | hall/marble_01 |
| [Floor Tiles 02](https://polyhaven.com/a/floor_tiles_02) | Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | hall/floor_tiles_02 |
| [Fine Grained Wood](https://polyhaven.com/a/fine_grained_wood) | Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | hall/fine_grained_wood |
| [Square Floor](https://polyhaven.com/a/square_floor) | Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | hall/square_floor |
| [Plaster Stone Wall 01](https://polyhaven.com/a/plaster_stone_wall_01) | Charlotte Baglioni / Poly Haven | [CC0](https://polyhaven.com/license) | hall/plaster_stone_wall_01 |
| [Natural Earth，1:110m 陆地轮廓](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/) | Natural Earth | [公有领域](https://github.com/nvkelso/natural-earth-vector/blob/master/LICENSE.md) | 星历钟球面，坐标取整至 0.1 度 |
| [Marble Rock 01](https://polyhaven.com/a/marble_rock_01) | Amal Kumar / Poly Haven | [CC0](https://polyhaven.com/license) | 碑材、池沿纹理与法线 |
| [Rough Concrete](https://polyhaven.com/a/rough_concrete) | Dimitrios Savva / Poly Haven | [CC0](https://polyhaven.com/license) | 石面细孔法线 |
| [Japanese Zelkova Bark](https://polyhaven.com/a/japanese_zelkova_bark) | Charlotte Baglioni / Poly Haven | [CC0](https://polyhaven.com/license) | 榉树皮纹理与法线 |
| [Leafy Grass](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni / Poly Haven | [CC0](https://polyhaven.com/license) | 草坪、腐殖层纹理与法线 |
| [Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree) | Rico Cilliers、Rob Tuytel / Poly Haven | [CC0](https://polyhaven.com/license) | 蓝花楹树干、枝、叶簇位置，树皮颜色与法线，枝叶颜色与透明度 |
| [Tree Small 02](https://polyhaven.com/a/tree_small_02) | Rico Cilliers / Poly Haven | [CC0](https://polyhaven.com/license) | 小乔木枝干、叶簇位置与枝叶贴图 |
| [Island Tree 02](https://polyhaven.com/a/island_tree_02) | Rob Tuytel、Rico Cilliers / Poly Haven | [CC0](https://polyhaven.com/license) | 岛生树枝干、叶簇位置，花丛复叶的颜色和轮廓 |
| [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel、Rico Cilliers / Poly Haven | [CC0](https://polyhaven.com/license) | 蕨类网格、颜色与透明度 |
| [Shrub 03](https://polyhaven.com/a/shrub_03) | Rico Cilliers / Poly Haven | [CC0](https://polyhaven.com/license) | 林下灌木网格、颜色与透明度 |
| [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) | Rico Cilliers / Poly Haven | [CC0](https://polyhaven.com/license) | 草丛网格、颜色与透明度 |

颜色使用 sRGB，OpenGL 法线、遮蔽、透明度和 ARM 使用线性数据。贴图以 WebP 分发。植物网格经简化、采样后用 meshoptimizer 压缩到 park/grove.glb，随公园或关联剧情载入。离线处理程序见 scripts/prepare-grove.mjs。

## 漫游环境声

喷泉、林下和桥下循环泵使用 Sound 为罗摩号生成的独立音轨。每条音轨单独做了首尾交叉淡化和响度匹配，游戏内按位置、朝向、聚焦和水压动态混音。
