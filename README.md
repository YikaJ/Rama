# 星际谜案 · 罗摩号

[公开漫游](https://galactic-mystery-cradle.y1ka.chatgpt.site/) · [本机首页](http://127.0.0.1:5186/) · [当前制作范围](CONTEXT.md) · [制作决策与接入顺序](docs/adr/README.md)

首页直接进中央公园。按 Esc 打开「地点与操作」，可沿路走到花径、车站和湖边。菜单也保留模型工坊、登艇、全城俯瞰与已有剧情入口。

使用 Node.js 22.13+，执行 `npm ci`、`npm run dev -- --port 5186`，使用支持 WebGL 2 的浏览器。执行 `npm run build` 检查 TypeScript 并输出静态站点到 dist。静态部署时将 `/opening`、`/preview/*`、`/story` 与 `/rama` 回退到 index.html，保留这些目录下的静态资源。

## 新场景接入

[引擎入口](src/rendering/index.ts) · [接入指南](docs/adr/0021-shared-rendering.md) · [独立示例源码](examples/renderer/main.ts) · [本机运行示例](http://127.0.0.1:5186/examples/renderer/)

以罗摩号的大型连续世界为基准。扩建街区可先看[从施工站开放到街区的例子](docs/adr/README.md#开放新街区的例子)。独立示例和固定输入回放仅用于开发。

## 性能验收

运行 `npm test` 和 `npm run build`。打开公园，冲刺时左右拖动视角，从 A 口上站，乘车到湖边再步行折返。按 P 分段检查帧时间和实际画幅，同时观察角色、草木、站台标牌和远景。首访与折返分别记录。

[指标含义](docs/adr/0003-rendering-and-performance.md) · [公园固定输入复测](docs/adr/0020-park-frame-pacing.md) · [统一渲染与分辨率](docs/adr/0018-unified-renderer.md)

## 电脑体验

电脑浏览器打开后进入游戏。手机和移动平板横竖屏都只展示公园封面与「请在电脑上体验」。点「复制游戏链接」可把当前站点或章节发到电脑。浏览器不允许写剪贴板时可长按链接手动复制。离线版直接把完整 HTML 文件传到电脑。

所有入口都先判断设备，再动态载入场景。触屏笔记本和窄窗口保留电脑入口。在电脑上用 `?touch=1` 可预览提示页，复制时会移除这项模拟参数。

## Codex Cloud

仓库目录名为 `Rama`。安装脚本从工作区或仓库根目录运行。

```sh
set -e
if [ -f Rama/scripts/cloud-install.sh ]; then cd Rama; fi
bash scripts/cloud-install.sh
```

在仓库根目录运行 `npm run dev -- --port 3000 --strictPort`，用同一环境里的浏览器访问[公园漫游](http://127.0.0.1:3000/rama?view=walk&start=park)。若 3000 已被其他项目占用，可另选端口。启动后检查 `/rama/park.rgi`、`/rama/hall.rgi`、`/characters/mannequin.glb` 都返回非空文件。可通过 `npm test` 运行自动化测试。默认只监听本机，运行时无需访问外部服务。

## 罗摩号 · 城内轨道

[公开试乘 R04](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=rail) · [本机中央公园站](http://127.0.0.1:5186/rama?view=rail) · [蓝星海洋馆站](http://127.0.0.1:5186/rama?view=rail&stop=D20) · [工程学院站](http://127.0.0.1:5186/rama?view=rail&stop=D35)

首页按 **M** 打开全城站点，点地名或搜索站号。选择「步行搭乘直达车」，角色会走进较近的电梯、上站台、进车厢。到站自动下车。选站时显示的是发车后预计行驶时间。中央公园到调蓄湖约 9 秒，到蓝星海洋馆约 18 秒，到对岸艺术中心约 21 秒。跨线由舱体自动换轨，途中可以拖动视角、走动，按 G 切换车外跟拍。

也可手动前往站台。到电梯前按 E 进站，到站台按 E 搭乘提示中的直达车。也可自己走进车厢，再按 M 选择目的地，选好前舱门保持开启。公园和调蓄湖的 A 口电梯通向可步行地面。其他站点开放站台，站外为「建设中」，按 G 查看工地预留体量。按 M 继续选站。

[全城线路与站点](docs/adr/0017-rama-rail.md)对应生活筒展开图。地图的左右两边相接。

中央公园按 M → 观光环线，可选「高速环游」约 25 秒绕一周，也可逐站停靠，沿途按 E 加速当前区间。两种方式都能选方向并回到出发站。另有独立的[三维环线](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=city&line=R04)可观察线网和班次。

## 罗摩号 · 第三人称漫游

默认速度下，舰内一昼夜约 24 分钟。聚焦时日照随模拟时间放慢。按 Y 或点击「日照」，可拖动时刻、选择晨曦到夜航的预设、恢复随航行或用两分钟预览一天。[黄昏花径](http://127.0.0.1:5186/?start=flowers&hour=18.3&cycle=1) 从 18 时 18 分开始，移除 cycle 参数可固定时刻。C 单独切换电影调色。

从「地点与操作」可步行到[喷泉后草坡](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk&start=lawn)、[西侧树林](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk&start=woodland)和[高架桥下](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk&start=viaduct)。低头能看到沿坡生长的草叶，脚边的草随步态压低、回弹。按 H 隐藏或恢复界面。

[中央公园](http://127.0.0.1:5186/rama?view=walk&start=park) · [全景运镜](http://127.0.0.1:5186/rama?view=walk&start=park&reveal=1) · [唤醒厅](http://127.0.0.1:5186/rama?view=walk)

WASD 移动，Shift 加速，鼠标拖动或方向键环顾，V 切换过肩远近，Q 聚焦。在入口草坪按 E 观看生活筒，空格暂停，左右方向键每次调 3 秒，Esc 返回原站位。沿喷泉东侧跨湖，走到玻璃门旁按 E 开门。Esc 打开地点与操作，1 至 9 启动步行引导，9 沿路回到中央公园。手动移动立即接管。F 开关手电，地面按 G 对照反弹光，R 切换室内倒影，P 显示性能，H 隐藏界面。

漫游时按 8 到喷泉广场，按 E 等候停泵。等水声消失后沿东侧跨湖桥走到检修格栅，或按 7 到桥面，按 E 听桥下的声音。这个可选片段与正篇存档相互独立。N 开关声音。场景尺度、两组照明和限制见 [ADR-0016](docs/adr/0016-rama-park-lighting.md)。

版本库已包括两处场景的光照缓存。需要重烘时按 [ADR-0016](docs/adr/0016-rama-park-lighting.md) 操作。运行 `npm run build:recorder` 可生成本地单文件试玩包。

## 本地正篇 · 新千年游牧

[从主线开始或继续](http://127.0.0.1:5186/story) · [从第三章独立试演](http://127.0.0.1:5186/story?chapter=3) · [第四章内磁层](http://127.0.0.1:5186/story?chapter=4) · [罗摩号生活筒](http://127.0.0.1:5186/rama)

正篇是第一至四章与第五章开头的可玩改编。WASD 移动，Shift 加速，拖动观察，V 切换过肩，Q 聚焦，靠近目标按 E。CG 中按提示操作，方向键选择、E 确认，回车跳到下一句。Esc 暂停后可回溯、分章试演或切换画质。P 查看性能。存档和分支规则见 [ADR-0015](docs/adr/0015-story-path.md)。

[分镜试演](http://127.0.0.1:5186/story?review=arrival)可直接打开，也能在正篇暂停菜单中进入当前段落。选中时间线上的一句，修改台词、机位或时长，拖动时间条或点播放。可切换到[罗摩号唤醒前夕](http://127.0.0.1:5186/story?review=briefing)或[次日清晨](http://127.0.0.1:5186/story?review=dawn)。草稿单独存在当前浏览器，可还原此句、导出本段 JSON。不会自动写入游戏正篇。

罗摩号模型用 1 至 8 切换机位，拖动观察，滚轮变焦，M 展开地图，点击地名切换到该地点，R 复位，H 隐藏界面，P 查看帧率。[中央公园](http://127.0.0.1:5186/rama?view=park)与[步道近景](http://127.0.0.1:5186/rama?view=verge)共用剧情中的地形和[地面材质](public/rama/CREDITS.md)。墓园原址和湖心白色别墅按正篇布置。备选剖面单独预览。[政务双塔近景](http://127.0.0.1:5186/rama?view=tower)可用滚轮放大。

## 在线试玩

[中央公园漫游](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk&start=park) · [唤醒厅](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk) · [正篇](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/story) · [独立试演第三章](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/story?chapter=3)。请在电脑上打开。主线和分镜草稿只保存在当前浏览器。

[首页](https://galactic-mystery-cradle.y1ka.chatgpt.site/)进入中央公园。打开[互动序章《摇篮》](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/opening)后按 E 开始，按 B 直接进入 GM-407 登艇体验，也可点击「自动连看」。[分镜审阅](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/opening?review) 和 [GM-407 登艇](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/preview/shuttle?view=walk) 也可以直接打开。可访问范围由 Sites 的站点权限决定。

`npm run build:sites` 生成 `sites/cradle/dist`。用 `npm run preview -- --outDir sites/cradle/dist` 在本地检查实际发布包。构建只更新本地文件，发布时复用现有 Sites 项目。场景路径保存在网址的 `#` 之后，刷新不需要服务端路由回退。

加载页按当前场景下载资源并统计实际接收的字节数。资源不完整或请求失败时自动重试一次。模型、材质和首帧准备完成后进入游戏。异常时可重新加载，或复制链接到支持 WebGL 2 的电脑浏览器。

## 分享单个 HTML

运行 `npm run build:html` 生成 `release/Cradle.html`。接收方将文件完整下载到电脑后，用支持 WebGL 2 的桌面浏览器打开，无需安装项目依赖。聊天应用的附件预览可能无法运行脚本。首页默认进入中央公园，也可以从「地点与操作」打开序章、登艇体验或模型工坊。

单文件版保留项目原始 GLB、贴图、缩略图和 WAV，构建时逐一解码比对。路径使用文件名后面的 `#` 保存场景与视角，改名和移动文件不影响资源定位。普通网页部署仍用 `npm run build`。

## 独立互动序章 · 摇篮

从[互动序章《摇篮》](http://127.0.0.1:5186/opening)开始。20 个镜头共约 110 秒，等待玩家的时间另计。Q 聚焦，E 测试压差并压紧卡箍，W 或 ↑ 连续爬梯。出事后按 E 托住搭档，A / D 转肩对准红绳，再按 E 抓住。逐次按 E 换手，搭档最后会来接你。空格或 Esc 暂停，M 静音，F 全屏。

[分镜审阅](http://127.0.0.1:5186/opening?review)可以拖动时码、从该处游玩、自动连看和保存无界面画幅。按 P 查看并导出逐镜性能。画面与交互验收见 [ADR-0014](docs/adr/0014-opening-cinematic.md) 和[实测记录](docs/opening/README.md)。角色使用[独立列出的资源与授权](public/opening/CREDITS.md)。目前祝影有普通话语音，搭档使用字幕和通讯提示声。

## 轨道城与模型工坊

- [第三人称廊桥](http://127.0.0.1:5186/preview/station?view=walk) 与登艇共用 [第三人称和演出输入](docs/adr/0012-character-input.md)。按 Q 观察金色轮廓，靠近 07 号舱门按 E 打开。过门后沿走廊往前，靠近左墙的航班终端按 E 查看记录。方向键选择，E 确认，Esc 返回。G 单独触发全站运镜，飞行中可按 G 倒放返回。
- [仰视](http://127.0.0.1:5186/preview/station?view=below) 看环壁与悬臂泊位。[近轨](http://127.0.0.1:5186/preview/station?view=orbit) 对照承压舱、设备带、轨道与中央结构。[入港](http://127.0.0.1:5186/preview/station?view=approach) 查看运输艇和廊桥。
- [整站](http://127.0.0.1:5186/preview/station) 左键拖动旋转，滚轮缩放，空格加左键拖动平移。相机图标保存无界面 PNG。外景运镜从整站接近泊位再返回。
- 目前是空间尺度和第三人称镜头样段。07 廊桥和停泊状态的 GM-407 各有独立步行入口，其他建筑主要用于外景。

### 轨道城运行

[查看轮辐式轨道城的四个机位与性能验收](docs/orbital-city/README.md)。

- [六辐俯视图](http://127.0.0.1:5186/preview/station?view=top)看 10 公里直径的整体布局。[轮辐居住环](http://127.0.0.1:5186/preview/ring)单独检查环体、辐臂与承压舱，跳过港区船队。
- [居住带](http://127.0.0.1:5186/preview/station?view=habitat)看街道弧度与双向通勤车。[转接舱](http://127.0.0.1:5186/preview/station?view=transfer&at=76)跟拍加速、同步接驳和返港。两者均为工坊机位。可直接定位[港侧](http://127.0.0.1:5186/preview/station?view=transfer&at=1&paused=1)或[居住侧](http://127.0.0.1:5186/preview/station?view=transfer&at=83.447&paused=1)查看接驳位置。见[重力、转接与锚固](docs/adr/0013-rotating-habitat.md)。
- [双泊位俯视](http://127.0.0.1:5186/preview/station?view=apron)、[港区全景](http://127.0.0.1:5186/preview/station?view=harbor) 和[主推进器](http://127.0.0.1:5186/preview/station?view=drive)可在同一座旋转的轨道城中切换。每次装配有 96 座双泊位港。07 号艇走专用作业周期，08 号接受进出港航班。
- [机库转运](http://127.0.0.1:5186/preview/station?view=service&at=14) 跟随 07 号，经撤梯、解锁、托举、横移后倒入机库。[冷链交接定格](http://127.0.0.1:5186/preview/station?view=service&at=46&paused=1) 便于检查舱口和升降车。拖动接管镜头，重新选“机库作业”恢复跟拍。单独的[停泊港](http://127.0.0.1:5186/preview/dock)保留 1∶1 静态审阅。
- [性能面板](http://127.0.0.1:5186/preview/station?view=harbor&stats=1) 也可按 P 调出，支持五档画质、自动调节、分层帧率、超预算帧数和 JSON 导出。复测时使用单个前台窗口，记录画质、分辨率、机位与完整帧间隔。见[轨道城调度与渲染](docs/adr/0011-orbital-operations.md)。

### 白模与预览资产

主角使用 [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) 的 CC0 人形。游戏随包提供[白模](public/characters/mannequin.glb)及[来源和修改说明](public/characters/CREDITS.txt)。保留 65 根骨骼和待机、行走、跑步三段原地循环。位移、落脚与镜头见 [ADR-0005](docs/adr/0005-character-and-camera.md)。

工坊加载 [public/previews](public/previews) 下的默认缩略图。调整模型需要更新图片时，开发服务器打开[缩略图导出页](http://127.0.0.1:5186/preview/station?bake=thumbnails)，点“导出八张模型缩略图”，再用 `node scripts/import-previews.mjs 导出文件路径` 写入项目。普通访问不会为生成缩略图而创建其他模型。

### 轨道城装配与独立预览

- 轨道城尺度、港口与居住带见 [ADR-0013](docs/adr/0013-rotating-habitat.md)。两条设备带中心半径分别为 3,690 和 2,900 米。检查直径时遍历装配后的世界坐标，取最大水平半径的两倍，包含实例变换。
- 07 号廊桥的原点位于 (0, 138, 4210)。局部 X 朝主轴，局部 Z 沿圆周切线，局部地面为零。走廊长 40 米、净宽约 6 米、舱门净高约 2.5 米，角色高约 1.8 米。运输艇全长 42 米，停泊平台宽 184 米。主体外径已锁定，其余尺寸为当前样段的设计选择。
- src/station.json 保存默认参数和装配关系。src/models/index.ts 定义装配锚点、模型目录和滑块范围。单件和整站共用代码。模型由 TypeScript 构建，表面细节、发光窗带和星球背景在本地生成。
- /preview/ring、/preview/hub、/preview/solar、/preview/dock、/preview/antenna、/preview/shuttle、/preview/gallery 分别检查居住环、中央塔、太阳翼、停泊港、天线、运输艇和出发廊桥。
- 用“调整参数”修改，复制链接可复现，例如 /preview/station?sectors=56&view=orbit 。用“复制配置”取得 JSON 后更新 src/station.json 才会更改工程默认值。缩略图为默认配置。
- 各模块按材质合并或实例化，环带按角度分区供视锥裁剪。视角共用一套建筑和泊位，室内外切换有短暂淡场。独立预览的实例共享源几何体，新增模块时在目录中列全参数以保证缓存正确失效。

## 前期探索 · GM-407

[直接登艇](http://127.0.0.1:5186/preview/shuttle?view=walk) · [运输艇工坊](http://127.0.0.1:5186/preview/shuttle) · [操作、机构编排与历史基准](docs/gm407/README.md)
