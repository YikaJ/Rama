# 星际谜案 · 罗摩号

[公开漫游](https://galactic-mystery-cradle.y1ka.chatgpt.site/) · [本机首页](http://127.0.0.1:5186/) · [统一渲染](docs/adr/0018-unified-renderer.md) · [日照与连续世界](docs/adr/0019-rama-exploration.md)

首页直接进中央公园。按 Esc 打开「地点与操作」，可沿路走到花径、车站和湖边。菜单也保留模型工坊、登艇、全城俯瞰与已有剧情入口。

[建模精度](docs/adr/0001-script-driven-modeling.md) · [结构与质感](docs/adr/0002-materials-and-storytelling.md) · [画质与性能验收](docs/adr/0003-rendering-and-performance.md) · [加载与帧预算](docs/adr/0004-gm407-scene-detail-and-frame-budget.md) · [角色与镜头](docs/adr/0005-character-and-camera.md) · [货舱交互](docs/adr/0006-cargo-interaction.md) · [子弹时间](docs/adr/0007-focus-and-time.md) · [舱门与防夹](docs/adr/0008-manual-passage-doors.md) · [运动调度](docs/adr/0009-motion-scheduling.md) · [空间查询](docs/adr/0010-scene-queries.md)

执行 `npm ci`、`npm run dev -- --port 5186`，使用支持 WebGL 2 的浏览器。执行 `npm run build` 检查 TypeScript 并输出静态站点到 dist。静态部署时将 `/opening`、`/preview/*`、`/story` 与 `/rama` 回退到 index.html，保留这些目录下的静态资源。

## 新场景接入

[引擎入口](src/rendering/index.ts) · [接入指南](docs/adr/0021-shared-rendering.md) · [独立示例源码](examples/renderer/main.ts) · [本机运行示例](http://127.0.0.1:5186/examples/renderer/)

新地点复用所在世界的渲染器、相机和时钟。独立世界可以从示例开始，按需接入远景、批量绘制、镜面、预热和性能统计。示例与固定输入回放仅用于开发。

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

7 环 8 纵、56 座换乘站、3 座原有区间站、34 个新地标站和舰首舰尾各 12 个广场共 117 站。原图上的「中央公园与议政厅」由两个相邻站服务。地标与同名旧路口分开，地图两边相接。参见[城轨设计说明](docs/adr/0017-rama-rail.md)。

中央公园按 M → 观光环线，可选「高速环游」约 25 秒绕一周，也可逐站停靠，沿途按 E 加速当前区间。两种方式都能选方向并回到出发站。另有独立的[三维环线](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=city&line=R04)可观察线网和班次。

## 罗摩号 · 第三人称漫游

舰内一昼夜约 24 分钟。按 Y 或点击「日照」，可拖动时刻、选择晨曦到夜航的预设、恢复随航行或用两分钟预览一天。[黄昏花径](http://127.0.0.1:5186/?start=flowers&hour=18.3&cycle=1) 从 18 时 18 分开始，移除 cycle 参数可固定时刻。C 单独切换电影调色。

从「地点与操作」可步行到[喷泉后草坡](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk&start=lawn)、[西侧树林](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk&start=woodland)和[高架桥下](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk&start=viaduct)。低头能看到沿坡生长的草叶，脚边的草随步态压低、回弹。按 H 隐藏或恢复界面。

[中央公园](http://127.0.0.1:5186/rama?view=walk&start=park) · [全景运镜](http://127.0.0.1:5186/rama?view=walk&start=park&reveal=1) · [唤醒厅](http://127.0.0.1:5186/rama?view=walk)

WASD 移动，Shift 加速，鼠标拖动或方向键环顾，V 切换过肩远近，Q 聚焦。在入口草坪按 E 观看生活筒，空格暂停，左右方向键每次调 3 秒，Esc 返回原站位。沿喷泉东侧跨湖，走到玻璃门旁按 E 开门。Esc 打开地点与操作，1 至 9 启动步行引导，9 沿路回到中央公园。手动移动立即接管。F 开关手电，G 对照反弹光，R 切换室内倒影，P 显示性能，H 隐藏界面。

漫游时按 8 到喷泉广场，按 E 等候停泵。等水声消失后沿东侧跨湖桥走到检修格栅，或按 7 到桥面，按 E 听桥下的声音。这个可选片段与正篇存档相互独立。N 开关声音。场景尺度、两组照明和限制见 [ADR-0016](docs/adr/0016-rama-park-lighting.md)。

版本库已包括两处场景的光照缓存。更改遮挡几何、材质或灯光布局后，使用带 C++17 编译器和 Node.js 22.22 的环境执行 `npm run bake:light -- 768 park` 或 `npm run bake:light -- 768 hall`。运行 `npm run build:recorder` 可生成本地单文件试玩包。

## 本地正篇 · 新千年游牧

[从主线开始或继续](http://127.0.0.1:5186/story) · [从第三章独立试演](http://127.0.0.1:5186/story?chapter=3) · [第四章内磁层](http://127.0.0.1:5186/story?chapter=4) · [罗摩号生活筒](http://127.0.0.1:5186/rama)

正篇是第一至四章与第五章开头的可玩改编。WASD 移动，Shift 加速，拖动观察，V 切换过肩，Q 聚焦，靠近目标按 E。CG 中按提示操作，方向键选择、E 确认，回车跳到下一句。Esc 暂停后可回溯、分章试演或切换画质。P 查看性能。存档和分支规则见 [ADR-0015](docs/adr/0015-story-path.md)。

[分镜试演](http://127.0.0.1:5186/story?review=arrival)可直接打开，也能在正篇暂停菜单中进入当前段落。选中时间线上的一句，修改台词、机位或时长，拖动时间条或点播放。可切换到[罗摩号唤醒前夕](http://127.0.0.1:5186/story?review=briefing)或[次日清晨](http://127.0.0.1:5186/story?review=dawn)。草稿单独存在当前浏览器，可还原此句、导出本段 JSON。不会自动写入游戏正篇。

罗摩号模型用 1 至 8 切换机位，拖动观察，滚轮变焦，M 展开地图，点击地名切换到该地点，R 复位，H 隐藏界面，P 查看帧率。[中央公园](http://127.0.0.1:5186/rama?view=park)与[步道近景](http://127.0.0.1:5186/rama?view=verge)共用剧情中的地形和[地面材质](public/rama/CREDITS.md)。墓园原址和湖心白色别墅按正篇布置。备选剖面单独预览。[政务双塔近景](http://127.0.0.1:5186/rama?view=tower)可用滚轮放大。部署静态站时还需要让 `/story` 和 `/rama` 回退到 index.html。

## 在线试玩

[中央公园漫游](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk&start=park) · [唤醒厅](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/rama?view=walk) · [正篇](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/story) · [独立试演第三章](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/story?chapter=3)。请在电脑上打开。主线和分镜草稿只保存在当前浏览器。

[首页](https://galactic-mystery-cradle.y1ka.chatgpt.site/)进入中央公园。打开[互动序章《摇篮》](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/opening)后按 E 开始，按 B 直接进入 GM-407 登艇体验，也可点击「自动连看」。[分镜审阅](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/opening?review) 和 [GM-407 登艇](https://galactic-mystery-cradle.y1ka.chatgpt.site/#/preview/shuttle?view=walk) 也可以直接打开。可访问范围由 Sites 的站点权限决定。

`npm run build:sites` 生成 `sites/cradle/dist`。用 `npm run preview -- --outDir sites/cradle/dist` 在本地检查实际发布包。构建只更新本地文件，发布时复用现有 Sites 项目。场景路径保存在网址的 `#` 之后，刷新不需要服务端路由回退。

加载页按当前场景下载资源并统计实际接收的字节数。资源不完整或请求失败时自动重试一次。模型、材质和首帧准备完成后进入游戏。异常时可重新加载，或复制链接到支持 WebGL 2 的电脑浏览器。

## 分享单个 HTML

运行 `npm run build:html` 生成 `release/Cradle.html`。接收方将文件完整下载到电脑后，用支持 WebGL 2 的桌面浏览器打开，无需安装项目依赖。聊天应用的附件预览可能无法运行脚本。首页默认进入中央公园，也可以从「地点与操作」打开序章、登艇体验或模型工坊。

单文件版保留项目原始 GLB、贴图、缩略图和 WAV，构建时逐一解码比对。路径使用文件名后面的 `#` 保存场景与视角，改名和移动文件不影响资源定位。普通网页部署仍用 `npm run build`。

## 第一章 · 工业一号舰

从[互动序章《摇篮》](http://127.0.0.1:5186/opening)开始。20 个镜头共约 110 秒，等待玩家的时间另计。Q 聚焦，E 测试压差并压紧卡箍，W 或 ↑ 连续爬梯。出事后按 E 托住搭档，A / D 转肩对准红绳，再按 E 抓住。逐次按 E 换手，搭档最后会来接你。空格或 Esc 暂停，M 静音，F 全屏。

[分镜审阅](http://127.0.0.1:5186/opening?review)可以拖动时码、从该处游玩、自动连看和保存无界面画幅。按 P 查看并导出逐镜性能。画面与交互验收见 [ADR-0014](docs/adr/0014-opening-cinematic.md) 和[实测记录](docs/opening/README.md)。角色使用[独立列出的资源与授权](public/opening/CREDITS.md)。目前祝影有普通话语音，搭档使用字幕和通讯提示声。

## 体验路线

- [从 07 号泊位登艇](http://127.0.0.1:5186/preview/shuttle?view=walk) 或在运输艇页点“登艇体验”。按住 W 沿舷梯接近右舷 01R。走近后按 E 打开[右舷 01R](http://127.0.0.1:5186/preview/shuttle?view=walk&door=outer)。进气闸，再按 E 开[内门](http://127.0.0.1:5186/preview/shuttle?view=walk&door=inner)。到门厅松开 W，按 A 向左去货舱，或按 D 向右上楼，按 E 开[驾驶舱门](http://127.0.0.1:5186/preview/shuttle?view=walk&door=cockpit)。每次只操作提示的门。门开到底再通行，走出门槛后转身按 E 可关门。
- WASD 移动，Shift 加速。按住 W 和 Shift 拖动镜头，角色跟随画面方向持续跑动，碰到障碍物时受阻。左键拖动或方向键观察，V 切换远、近过肩，两档都保留第三人称。Esc 先关闭步速或聚焦，再返回工坊。驾驶舱可走到两座之间观察仪表。右上角“步速”可调楼梯步频，从梯下直接试走或试跑，设置保存在本机。
- 货舱有八个货位，可开启的保鲜航空箱依次是 [B1](http://127.0.0.1:5186/preview/shuttle?view=walk&case=B1)、[A2](http://127.0.0.1:5186/preview/shuttle?view=walk&case=A2)、[B3](http://127.0.0.1:5186/preview/shuttle?view=walk&case=B3)。链接以第三人称直达箱旁。普通模式用小菱形提示附近航空箱。靠近后按 E 原地开合，不切视角，不中断移动。走开后机构继续运行，再次进入登艇场景会重置三箱。
- [从货舱入口看三只交互箱](http://127.0.0.1:5186/preview/shuttle?view=walk&focus=cargo)。Q 开关聚焦，角色移动和步态降到 0.3 倍速，环境变冷、变暗。金色轮廓和带箱号的图标标出可交互物。转动视角、手动开关门、开箱和气动音效保持正常节奏。Esc 优先关闭步速设置或退出聚焦。
- P 打开登艇性能面板。“测试登艇路线”会从泊位重置出发，经过驾驶舱和货舱后回到泊位。“测试开箱”从货舱入口出发，逐个开箱，折返合上 B1。两条测试路线均可用移动键、切换视角或点停止中断。详见[逐段验收和报告](docs/gm407/performance/boarding/README.md)。

- [第三人称廊桥](http://127.0.0.1:5186/preview/station?view=walk) 与登艇共用 [第三人称和演出输入](docs/adr/0012-character-input.md)。按 Q 观察金色轮廓，靠近 07 号舱门按 E 打开。过门后沿走廊往前，靠近左墙的航班终端按 E 查看记录。方向键选择，E 确认，Esc 返回。G 单独触发全站运镜，飞行中可按 G 倒放返回。
- [仰视](http://127.0.0.1:5186/preview/station?view=below) 看环壁与悬臂泊位。[近轨](http://127.0.0.1:5186/preview/station?view=orbit) 对照承压舱、设备带、轨道与中央结构。[入港](http://127.0.0.1:5186/preview/station?view=approach) 查看运输艇和廊桥。
- [整站](http://127.0.0.1:5186/preview/station) 左键拖动旋转，滚轮缩放，空格加左键拖动平移。相机图标保存无界面 PNG。外景运镜从整站接近泊位再返回。
- 目前是空间尺度和第三人称镜头样段。07 廊桥和停泊状态的 GM-407 各有独立步行入口，其他建筑主要用于外景。

## 轨道城运行

[查看轮辐式轨道城的四个机位与性能验收](docs/orbital-city/README.md)。

- [六辐俯视图](http://127.0.0.1:5186/preview/station?view=top)看 10 公里直径的整体布局。[轮辐居住环](http://127.0.0.1:5186/preview/ring)单独检查环体、辐臂与承压舱，跳过港区船队。
- [居住带](http://127.0.0.1:5186/preview/station?view=habitat)看街道弧度与双向通勤车。[转接舱](http://127.0.0.1:5186/preview/station?view=transfer&at=76)跟拍加速、同步接驳和返港。两者均为工坊机位。可直接定位[港侧](http://127.0.0.1:5186/preview/station?view=transfer&at=1&paused=1)或[居住侧](http://127.0.0.1:5186/preview/station?view=transfer&at=83.447&paused=1)查看接驳位置。见[重力、转接与锚固](docs/adr/0013-rotating-habitat.md)。
- [双泊位俯视](http://127.0.0.1:5186/preview/station?view=apron)、[港区全景](http://127.0.0.1:5186/preview/station?view=harbor) 和[主推进器](http://127.0.0.1:5186/preview/station?view=drive)可在同一座旋转的轨道城中切换。每次装配有 96 座双泊位港。07 号艇走专用作业周期，08 号接受进出港航班。
- [机库转运](http://127.0.0.1:5186/preview/station?view=service&at=14) 跟随 07 号，经撤梯、解锁、托举、横移后倒入机库。[冷链交接定格](http://127.0.0.1:5186/preview/station?view=service&at=46&paused=1) 便于检查舱口和升降车。拖动接管镜头，重新选“机库作业”恢复跟拍。单独的[停泊港](http://127.0.0.1:5186/preview/dock)保留 1∶1 静态审阅。
- [性能面板](http://127.0.0.1:5186/preview/station?view=harbor&stats=1) 也可按 P 调出，支持五档画质、自动调节、分层帧率、超过 16.67 ms 的帧数和 JSON 导出。复测时使用单个前台窗口，记录画质、分辨率、机位与完整帧间隔。见[轨道城调度与渲染](docs/adr/0011-orbital-operations.md)。

## 查看运动调度

打开[登艇性能面板](http://127.0.0.1:5186/preview/shuttle?view=walk&stats=1)，展开“运动调度”。运行中的动作、当前目标、人物时间倍率和执行顺序随场景更新。箭头右侧列出前置系统，数字表示累计执行次数。悬停查看优先级和时间域。导出 JSON 后，查看 `resources.motion`。

用 `npm run --silent bench:motion` 对照活动集合与全表扫描，使用 `node scripts/check-boarding.mjs docs/gm407/performance/motion/*.json` 复核五档登艇和高档开箱的原始记录。详见[测量条件、结果和限制](docs/gm407/performance/motion/README.md)。

## 白模与预览资产

主角使用 [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) 的 CC0 人形。游戏随包提供[白模](public/characters/mannequin.glb)及[来源和修改说明](public/characters/CREDITS.txt)。保留 65 根骨骼和待机、行走、跑步三段原地循环。实际位移由碰撞后的运动决定。外梯 24 级，踏面 0.375 米。两段楼梯均一步一级，默认行走每秒 2.5 步，按住 Shift 每秒 3.5 步。调整只改变步频，平地速度保持原值。脚底按真实踏面落脚，镜头跟随连续坡度。

工坊加载 [public/previews](public/previews) 下的默认缩略图。调整模型需要更新图片时，开发服务器打开[缩略图导出页](http://127.0.0.1:5186/preview/station?bake=thumbnails)，点“导出八张模型缩略图”，再用 `node scripts/import-previews.mjs 导出文件路径` 写入项目。普通访问不会为生成缩略图而创建其他模型。

## 建模规则

- 一个场景单位等于一米。Y 轴沿主轴，港区甲板朝 +Y，居住带头顶朝轮心。最外侧检修轨道半径 5,000 米，居住层地面半径 4,560 米，港区半径 4,210 米，两条设备带中心半径分别为 3,690 和 2,900 米。检查直径时遍历装配后的世界坐标，取最大水平半径的两倍，包含实例变换。允许浮点误差。
- 07 号廊桥的原点位于 (0, 138, 4210)。局部 X 朝主轴，局部 Z 沿圆周切线，局部地面为零。走廊长 40 米、净宽约 6 米、舱门净高约 2.5 米，角色高约 1.8 米。运输艇全长 42 米，停泊平台宽 184 米。主体外径已锁定，其余尺寸为当前样段的设计选择。
- src/station.json 保存默认参数和装配关系。src/models/index.ts 定义装配锚点、模型目录和滑块范围。单件和整站共用代码。模型由 TypeScript 构建，表面细节、发光窗带和星球背景在本地生成。
- /preview/ring、/preview/hub、/preview/solar、/preview/dock、/preview/antenna、/preview/shuttle、/preview/gallery 分别检查居住环、中央塔、太阳翼、停泊港、天线、运输艇和出发廊桥。
- 用“调整参数”修改，复制链接可复现，例如 /preview/station?sectors=56&view=orbit 。用“复制配置”取得 JSON 后更新 src/station.json 才会更改工程默认值。缩略图为默认配置。
- 各模块按材质合并或实例化，环带按角度分区供视锥裁剪。视角共用一套建筑和泊位，室内外切换有短暂淡场。独立预览的实例共享源几何体，新增模块时在目录中列全参数以保证缓存正确失效。

## GM–407 运输艇样板

[性能面板](http://127.0.0.1:5186/preview/shuttle?stats=1) 可按画质测试。播放和暂停使用同一套模型、纹理、阴影、反射、接触遮蔽、景深、辉光和抗锯齿。切换画质立即调整采样与分辨率上限，选项存于本机。预览地址的 quality 参数优先。默认选高档。画面静止且没有连续变化时停止提交新帧。下表列出工坊参数。登艇模式另有可选的帧预算调节，关闭自适应可固定像素数。

| 画质 | URL 值 | 像素预算 | 最大像素比 | 阴影边长 | 倒影宽度 | 遮蔽 / 景深采样 |
|---|---|---:|---:|---:|---:|---:|
| 极致 | ultra | 1678 万 | 4 | 4096 | 1280 | 24 / 16 |
| 超高 | veryHigh | 1475 万 | 3.5 | 3072 | 960 | 16 / 10 |
| 高 | high | 829 万 | 3 | 2048 | 704 | 10 / 6 |
| 中 | medium | 369 万 | 2.5 | 1536 | 512 | 7 / 4 |
| 低 | low | 207 万 | 1.5 | 1024 | 320 | 4 / 2 |

表中是三维场景的上限。输出画布独立匹配显示像素，内部根据画质和帧预算调节。P 面板显示场景与输出两组数值。五档不改变剧情或机构状态。靠近时使用 GM–407 的完整外壳。远景从同一份几何生成，按物体在画面上的大小切换。

[整段曲面涂装](http://127.0.0.1:5186/preview/shuttle?view=livery&at=0)、[右舷特写](http://127.0.0.1:5186/preview/shuttle?view=starboardMark&at=0) 与 [左舷特写](http://127.0.0.1:5186/preview/shuttle?view=portMark&at=0) 用于检查艇身弧度、喷涂区留白和管路接口。调整标识或零件位置后运行 `npm test` 做字面遮挡检查。

### GM–407 的两侧舱门

在工坊外观模式下，面向艇头（局部 −Z），左手是 [左舷 01L](http://127.0.0.1:5186/preview/shuttle?view=portHatch&state=boarding&side=port&at=3.4)，右手是 [右舷 01R](http://127.0.0.1:5186/preview/shuttle?view=hatch&state=boarding&side=starboard&at=3.4)。两侧有各自的内收式外门、壳内滑车和通道。中间隔舱门保持关闭。步行模式停靠在已加压的 07 号泊位。01R、气闸内门和驾驶舱门均由玩家手动控制，01L 和货舱尾门保持锁闭。

在船外查看时，点击开舱或关舱会选取相机所在的一侧。正对中线或在驾驶舱内时沿用上一次动作侧，初始为右舷。开始动作后，转动相机和切换机位都不会改变哪扇门在动。可以半途反向，也可以在一侧开启后单独操作另一侧。进度条上方固定按左、右排列两扇门的状态。

剧本的 boarding 和 closing 支持 side 字段，port 为左舷，starboard 为右舷。省略时默认使用接登船梯的右舷。连续舱门动作保留另一侧的开度，进入其他独立动作时两门恢复关闭。预览链接的 view 只选机位，side 决定动作侧，other 记录对侧在完整解锁及滑移行程中的归一化进度。

### 剧本编排

用 src/models/ferry/sequence.ts 的 timeline(cues) 定义航程，以秒调用 sample(t) 得到动作序号、姿态与累计视觉行程。示例是常规推进的中段。

```ts
import { timeline } from './models/ferry/sequence'
const route = timeline([
  { action: 'maneuver' },
  { action: 'boost' },
  { action: 'cruise', hold: 2 },
  { action: 'approach' },
])
const { pose, distance } = route.sample(9.5)
```

常规航程使用 voyage。单个动作可设 duration 重定时、hold 保持末帧。自定义时长会改变动画播放速率，动力学验证以默认时长为准。预览通过 runScript(cues) 播放，ferrycue 事件提供 action 和 index。URL 的 view 可取 cockpit、seats、instruments、throttle、portHatch、hatch、engines、plume，state 指定动作或 voyage，at 指定暂停秒数。独立动作可跳转到自己的起始姿态，连续编排需保证前后姿态相接。

| 动作 | 场景 |
|---|---|
| parked / boarding / closing | 停泊、解锁后内收再滑开、逆序关舱 |
| ignition | 约束状态下进行短时低推力试车，艇身不平移 |
| takeoff / landing | 假设船坞内有效重力为 6 m/s²，四个底部喷口控制 11 米垂直升降，起落架跟随行程收放 |
| maneuver | 前向速度 0 到 7.2 m/s，5 秒，峰值 20% 主推 |
| boost | 前向速度 7.2 到 72 m/s，9 秒，峰值 100% 主推 |
| cruise | 局部匀速滑行，主推和反推都关闭 |
| approach | 从 72 m/s 用 12 秒减至静止，前向喷口反推 |
| charge / warp / exit | 单列的科幻跃迁演示，暂未并入常规航程 |

速度相对站点局部坐标系。常规推进采用五次平滑轨迹，速度一阶导数对应净加速度。画面以运输艇为参照，空间粒子和船坞相对运动用于提示速度。蓝紫色稀薄羽流到蓝白亮芯是视觉设计，未计算推进剂化学反应或光谱。两侧舱门先沿局部 X 轴向艇内收 0.56 米，再沿 −Z 方向向艇头滑动 2.01 米，收进舱壁夹层。导向机构位于通道顶板以上、艇壳以内。这个设计用于动画与空间关系验证，不包含碰撞耐受或气密性仿真。

### 性能验收

1. 运行 `npm test` 验证推进、门机构、标识遮挡、角色通行与跟随、灯光、资源驻留和指标统计。需要支持 TypeScript 类型擦除的 Node 22.18 或更新版本。
2. 在运输艇页选档后点击“性能”与“测试常规航程”。基准固定透视机位，常规航程包含 10 种动作，包含停靠段并强制连续绘制。请保持测试页在前台，避免调整窗口、相机或进度。测试结束可导出 JSON。
3. 可在已安装 Python Playwright 和 Chromium 的环境用 python3 scripts/benchmark.py --out /tmp/gm407-runs 批量测试五档。macOS 可用 --angle metal。脚本从高到低顺序执行，使用同一个浏览器上下文。首次运行的着色器准备可能使第一档出现额外慢帧。
4. 帧间隔取连续绘制开始时间的差值，P95 / P99 越小越好，慢帧为超过 33.34 ms 的间隔。CPU 提交计时覆盖动作更新和渲染指令提交，无法代替 GPU 执行计时。绘制调用和三角面数计入阴影、反射和后期。纹理与几何计数表示资源对象数，无法代表实际显存字节数。
