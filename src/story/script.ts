// A path of scene IDs is the save. Conditions read that path, so replaying
// from a checkpoint also rolls back every later clue, reaction and outcome.
export type Room = 'window' | 'lift' | 'magnet' | 'home' | 'fault' | 'coil' | 'office'
export type Shot = [string, string, string, number?]
export type Link = [string, string, string?] // action, destination, world anchor
export type Beat = {
  room: Room
  lines?: Shot[]
  task?: string
  exits?: Link[]
  timed?: number
  qte?: [string, string, number, string, string] // key, verb, seconds, hit, miss
  next?: string
}
export const chapters = [
  ['新千年游牧', 'arrival'],
  ['异乡人', 'outsider'],
  ['循环', 'orders'],
  ['内磁层', 'suits'],
  ['苏醒', 'dawn'],
]
export const labels: Record<Room, string> = {
  window: '观景台',
  lift: 'F2 连接柱',
  magnet: '外磁区 · 第一检查点',
  home: '7 区 · 付子琦家',
  fault: '6—7 区连廊',
  coil: '内磁层 · 缓冲舱',
  office: '罗摩号 · 议政厅',
}
export const milestones: Record<string, string> = {
  memory: '伊萨卡的蓝光',
  farewell: '想起初遇薛源',
  steady: '抓牢扶手',
  drift: '失重脱手',
  listen: '给他一点时间',
  question: '追问缘由',
  confession: '重工业区的意外',
  pack: '认出运输岗背包',
  concerned: '关心布朗的手',
  career: '打听调岗',
  napkin: '餐巾纸上的航班',
  logs: '三条旧工单',
  cut: '及时断电',
  trip: '保险跳闸',
  pending: '保留工单',
  closed: '按系统建议结单',
  manual: '等到人工复核',
  scan: '留存温度记录',
  override: '复检平台展开',
  comfort: '陪他调整呼吸',
  suppress: '开启反馈抑制',
  silence: '未干预',
  quick: '抢在交叉组前返回',
  late: '错过折返窗口',
  proof: '出示实测曲线',
  cover: '解释通风异常',
  admit: '主动申请复核',
  passed: '通过交叉复检',
  reported: '本田决定上报',
  held: '防护服暂存柜内',
  list: '第四航程负责人',
  departure: '前往 13 区',
}
export const endings = ['passed', 'reported', 'held']
export function chapterOf(path: string[]) {
  for (let i = path.length - 1; i >= 0; i--) {
    const n = chapters.findIndex((c) => c[1] === path[i])
    if (n >= 0) return n
  }
  return 0
}
export function script(path: string[]): Beat {
  const has = (name: string) => path.includes(name)
  const id = path[path.length - 1]
  const scene = (room: Room, next: string, ...lines: Shot[]): Beat => ({ room, next, lines })
  const walk = (room: Room, task: string, ...exits: Link[]): Beat => ({
    room,
    task,
    exits: exits.filter(([, dest]) => !has(dest)),
  })
  switch (id) {
    case 'arrival':
      return scene(
        'window',
        'gallery',
        ['arch', '', '', 4.1],
        ['ticket', '祝影', '我七岁那年，母亲带我来过这里。', 3.65],
        ['ration', '祝影', '那天，每个人手里都有一支冰淇淋。', 4.25],
        ['echo', '广播', '请不要在平台上奔跑打闹，有序观览。', 3.35],
        ['echo', '', '', 1.45],
        ['view', '终端', 'F2 连接柱已到站。工程部 B 组，请准时参加轮值。', 4],
      )
    case 'gallery':
      return walk(
        'window',
        '赶往 F2 连接柱',
        ['回望伊萨卡', 'memory', 'glass'],
        ['乘梯至 35 层', 'lift', 'call'],
      )
    case 'memory':
      return scene(
        'window',
        'gallery',
        ['echo', '祝影', '那点蓝光，和图册里的地球一模一样。'],
        ['probe', '探测器 03', '昼夜温差 120 度，氧含量不足 2%。', 4.7],
        ['leaving', '祝影', '下一站，三百光年。我们这一代人，谁也看不到了。', 5],
        ['view', '祝影', '可那一年对我来说，就是过了两次年。'],
      )
    case 'lift':
      return {
        room: 'lift',
        lines: [
          ['cabin', '终端', '35 层。虹膜验证通过。连接桥前往 M0。', 3.7],
          ['rise', '祝影', '我从小就觉得，踏进这间电梯，像一脚踩空。', 5.8],
          ['bar', '终端', '正在接近中轴。人工重力衰减。', 2.6],
        ],
        qte: ['E', '抓住扶手', 3.8, 'steady', 'drift'],
      }
    case 'steady':
      return scene('lift', 'shift', ['grip', '祝影', '抓住了。', 2.3])
    case 'drift':
      return scene('lift', 'shift', ['tumble', '祝影', '……慢点，别撞到头。', 3.6])
    case 'shift':
      return scene(
        'magnet',
        'inspect',
        [
          'track',
          '薛源',
          has('drift') ? '又撞舱顶了？每次都要到这里才换鞋是吗？' : '你每次都要到这里才换鞋是吗？',
        ],
        ['friend', '祝影', '您每次都要浪费资源到这里看书是吗？'],
        ['track', '系统', '工程部 B 组，祝影、薛源。今日 M0 至 M6 区磁控校准。工作愉快！', 5],
      )
    case 'inspect':
      return walk('magnet', '读取第一检查点的热像', ['核对外壳温度', 'news', 'thermal'])
    case 'news':
      return {
        room: 'magnet',
        lines: [
          ['heat', '系统', '冷却壳层外温 23.6 摄氏度，无复查建议。'],
          ['friend', '祝影', '下周就走了，想想主舰的生活，原谅一切吧。'],
          ['friend', '', '', 2.2],
          ['friend', '薛源', '忘了跟你说了，我没通过。', 3.5],
        ],
        task: '薛源停下了检修梯',
        exits: [
          ['等他开口', 'listen'],
          ['为什么没告诉我？', 'question'],
        ],
      }
    case 'listen':
      return scene(
        'magnet',
        'confession',
        ['track', '', '', 3],
        ['friend', '薛源', '其实我想让你帮个忙。'],
      )
    case 'question':
      return scene(
        'magnet',
        'confession',
        ['friend', '薛源', '别这反应，这就是我不想跟你说的原因。'],
        ['track', '薛源', '我得去主舰。不论如何。'],
      )
    case 'confession':
      return scene(
        'magnet',
        'outsider',
        ['friend', '薛源', '上个月我去高密度舱取那套书。萨拉说特别难搞到的……'],
        ['heat', '祝影', '《航行日志》。', 1.9],
        ['friend', '薛源', '对。凡新建又来堵我，我开始发晕……', 4.2],
        ['friend', '薛源', '我其实只轻轻推了他一下。', 3.7],
        ['track', '祝影', '可是，那个地方的重力有 2.5 g。', 3.8],
        ['track', '祝影', '那他死了吗？', 3],
      )
    case 'outsider':
      return scene(
        'magnet',
        has('memory') ? 'farewell' : 'supper',
        ['friend', '薛源', '当然没有！有外骨骼缓冲。可他撞到了头……'],
        ['track', '薛源', '他快醒了。他爸是生产管理部副部长。他不会放过我的。', 4.8],
        ['friend', '祝影', '所以，你想我怎么帮你？'],
      )
    case 'farewell':
      return scene(
        'window',
        'supper',
        ['child', '祝影', '我跟薛源认识，就是在和伊萨卡说再见的那天。'],
        ['book', '祝影', '他抱着一本《地球百科指南》，哭得像是被丢下的那个人。', 4.7],
        ['child', '祝影', '母亲松开我的手，走过去抱住了他。', 4.5],
      )
    case 'supper':
      return scene(
        'home',
        'visit',
        ['table', '付子琦', '听见没，恭喜你呢！', 2.5],
        ['bag', '祝影', '生育申请通过了。姐夫也在啊？'],
        ['table', '付子琦', '难得今天下班早。坐会儿，十分钟后开饭！'],
      )
    case 'visit':
      return walk(
        'home',
        '留下来吃顿晚饭',
        ['看看蓝绿色肩带', 'pack', 'bag'],
        ['坐到桌边', 'water', 'meal'],
      )
    case 'pack':
      return scene('home', 'visit', ['bag', '祝影', '和我的一样。只是肩带换成了运输管理部的蓝绿色。'])
    case 'water':
      return {
        room: 'home',
        lines: [
          ['drink', '布朗', '补充维生素。'],
          ['drink', '布朗', '禾木舰什么时候把这玩意儿改造得好喝一点……'],
          ['table', '付子琦', '不要太做作了，绅士们。怎么今天想留下来吃饭？'],
        ],
        task: '问问布朗',
        exits: [
          ['你的手还在抖', 'concerned'],
          ['我想调去运输岗', 'career'],
        ],
      }
    case 'concerned':
      return scene(
        'home',
        'cargo',
        ['drink', '布朗', '恢复？至少两年吧。以前在 1.3 g 里，连喘气都难。'],
        ['table', '祝影', '姐夫，你工作时会接触到运输舰吗？'],
      )
    case 'career':
      return scene(
        'home',
        'cargo',
        [
          'bag',
          '祝影',
          has('pack')
            ? '我也想背蓝绿色肩带，去别的舰上看看。'
            : '我想调到运输管理部。你平时能接触到运输舰吗？',
        ],
        ['table', '布朗', '你小子算是问对了！'],
      )
    case 'cargo':
      return scene(
        'home',
        'napkin',
        ['table', '布朗', '我上个月就给运送舰装了货。脑袋里坐着舰长，两边一排排仓房。'],
        ['drink', '布朗', '一出港货舱就关温控和供氧了。不进驾驶舱，八个小时，冻也冻硬了。'],
        ['table', '布朗', '你不会……', 2.1],
        ['candies', '付子琦', '拿着！限量的草莓软糖。你姐夫跟舰长换的！', 3.6],
      )
    case 'napkin':
      return scene(
        'home',
        'orders',
        [
          'paper',
          '祝影',
          has('concerned')
            ? '姐夫的手一直在抖。可这十八间仓房，他一间都没画漏。'
            : '糖袋底下，还有一张餐巾纸。',
        ],
        ['paper', '祝影', '三天后，下午三点十五分。A017，主舰一号港。', 5],
      )
    case 'orders':
      return scene(
        'fault',
        'corridor',
        ['door', '终端', '今日工单。揽绳检测，气压平衡装置维修，生活区气闸故障。', 4.5],
        ['gear', '祝影', '先挑个最麻烦的。'],
      )
    case 'corridor':
      return walk(
        'fault',
        '找到气闸旁的检修插口',
        ['调阅同类工单', 'logs', 'archive'],
        ['接入检修板', 'connect', 'socket'],
      )
    case 'logs':
      return scene(
        'fault',
        'corridor',
        ['log', '祝影', '三条旧工单。最早的一条，已经过去一百一十三年。'],
        ['log', '祝影', '三十年前刚换过传感器。为什么又是同一个死循环？'],
      )
    case 'connect':
      return {
        room: 'fault',
        lines: [
          ['socket', '终端', '虹膜验证通过。工单授权已生效。'],
          ['gear', '祝影', '视觉校验在循环。得趁两扇门分开的时候断电。'],
        ],
        qte: ['E', '切断电源', 3.1, 'cut', 'trip'],
      }
    case 'cut':
      return scene(
        'fault',
        'repair',
        ['door', '祝影', '终于安静了。', 2.4],
        ['socket', '检修板', '已模拟三万组输入，未复现异常。'],
      )
    case 'trip':
      return scene(
        'fault',
        'repair',
        ['door', '系统', '过载保护已触发。现场缓存丢失。'],
        ['socket', '祝影', '连日志都没来得及抓。只能重启了。'],
      )
    case 'repair':
      return {
        room: 'fault',
        lines: [['door', '系统', '重启成功。开合测试正常。建议结单。', 4]],
        task: '如何处理这张工单？',
        exits: [
          ['仍需检测，待完成', 'pending'],
          ['接受系统判定', 'closed'],
        ],
      }
    case 'pending':
      return scene('fault', 'again', [
        'socket',
        '祝影',
        has('logs') ? '第四次了。这张单，我先留着。' : '找不到原因，先别关掉。',
      ])
    case 'closed':
      return scene('fault', 'manual', ['socket', '终端', '工单已结束。临时检修权限已回收。'])
    case 'manual':
      return scene(
        'magnet',
        'again',
        ['heat', '薛源', '权限关了。等交叉组批准复测，还来得及吗？'],
        ['track', '终端', '复测申请通过。交叉组已收到通知。', 4],
      )
    case 'again':
      return scene(
        'magnet',
        'access',
        [
          'track',
          '薛源',
          has('listen')
            ? '那天谢谢你，没追着问。可凡新建一醒，我就得进回收炉。'
            : '不管怎么判，凡新建都能把我丢进回收炉。',
        ],
        ['friend', '薛源', '听说主舰上能看到地球的影子。能看一眼，我就不枉此生了。'],
        ['heat', '祝影', '我有个设想。接下来操作得当的话，就有八成把握。'],
      )
    case 'access':
      return walk(
        'magnet',
        '打开复检平台',
        ['保留原始热像', 'scan', 'thermal'],
        ['发起异常复检', 'override', 'slot'],
      )
    case 'scan':
      return scene('magnet', 'access', ['heat', '检修板', '热像已留存。外壳温度稳定，未见异常热斑。'])
    case 'override':
      return scene(
        'magnet',
        'suits',
        ['heat', '祝影', '你说，地球人设计它的时候，会把它叫做什么？'],
        ['track', '薛源', '海格力斯之柱？'],
        ['heat', '祝影', '我觉得是巴别塔。'],
        ['extend', '系统', '外磁区第一检查点温度异常，请尽快复查。', 5],
        ['coil', '祝影', '快点，还得往里进一层。'],
      )
    case 'suits':
      return scene(
        'coil',
        'distress',
        ['rings', '薛源', '现在是要干嘛？到底什么计划？'],
        ['lock', '祝影', '货舱全程真空。你需要真空防护服。'],
        ['rings', '薛源', '我们跑这里偷东西来了？！万一巡检升级，这里不能没有防护服！'],
        ['lock', '祝影', '我知道。我会报遗失。上一次进来的是凡新建，他爸会替他收拾烂摊子。', 5.3],
        ['rings', '防护服', '外部磁场 4.2 特斯拉。零下 17.3 摄氏度。动力系统启动。', 4.7],
      )
    case 'distress':
      return {
        room: 'coil',
        task: '同行人员神经活动异常',
        lines: [['pulse', '薛源', '等一下……我喘不上气。']],
        timed: 10,
        exits: [
          ['陪他调整呼吸', 'comfort'],
          ['启动反馈抑制', 'suppress'],
        ],
        next: 'silence',
      }
    case 'comfort':
      return scene(
        'coil',
        'descend',
        ['pulse', '祝影', '看着我，薛源。跟着我吸气……呼气。', 4],
        ['pulse', '薛源', '好了。走吧。'],
      )
    case 'suppress':
      return scene(
        'coil',
        'descend',
        ['pulse', '防护服', '意识反馈抑制已启动。干预记录已同步。'],
        ['pulse', '薛源', '我自己能缓过来……走吧。'],
      )
    case 'silence':
      return scene('coil', 'descend', ['pulse', '防护服', '心率已恢复。交叉组正在接近。'])
    case 'descend':
      return walk('coil', '沿旋梯下到缓冲舱', ['打开备用装备柜', 'locker', 'locker'])
    case 'locker':
      return {
        room: 'coil',
        lines: [
          ['locker', '薛源', '你不想跟我一起走吗？'],
          ['locker', '祝影', '不了。感觉在那边活不下去。'],
          ['take', '系统', '缓冲舱已解锁。交叉组接近第一检查点。', 3.6],
        ],
        qte: [
          'E',
          '取出两套防护服',
          has('manual') || has('silence') ? 2.3 : has('listen') && has('comfort') ? 5 : 4,
          'quick',
          'late',
        ],
      }
    case 'quick':
      return scene(
        'coil',
        'meeting',
        ['take', '薛源', '其实我没有必要下来，是不是！'],
        ['rings', '祝影', '是。只是我不想一个人下来！'],
        ['rings', '薛源', '操这楼梯！我就要到主舰上去了！'],
      )
    case 'late':
      return scene(
        'coil',
        'meeting',
        ['take', '薛源', '给我一套。快！他们已经到平台了！'],
        ['rings', '系统', '交叉组请求确认位置。'],
      )
    case 'meeting':
      return {
        room: 'magnet',
        lines: [
          ['patrol', '克里斯', '你们在干什么？！'],
          ['heat', '祝影', '异常警告。你们没收到通知吗？'],
          [
            'patrol',
            '本田',
            has('late')
              ? '你们怎么刚从里面出来？'
              : has('manual')
                ? '刚批的复测。现在什么情况？'
                : '现在什么情况？',
          ],
        ],
        task: '回应交叉组',
        timed: 12,
        exits: [
          ...(has('scan') ? [['出示原始热像', 'proof'] as Link] : []),
          ['解释通风升温', 'cover'],
          ['请他们再复检一次', 'admit'],
        ],
        next: 'held',
      }
    case 'proof':
      return scene('magnet', has('late') || has('suppress') ? 'reported' : 'passed', [
        'heat',
        '祝影',
        '复检前的热像在这儿，刚才也手动测过了。温度正常。',
      ])
    case 'cover':
      return scene(
        'magnet',
        has('late') || has('manual')
          ? 'held'
          : has('logs') && has('cut') && has('comfort')
            ? 'passed'
            : 'reported',
        ['patrol', '祝影', '可能是通风导致的短暂升温。你们有什么头绪吗？'],
        ['patrol', '本田', '想不出来。'],
      )
    case 'admit':
      return scene(
        'magnet',
        'held',
        ['track', '祝影', '你们要再检查一遍吗？'],
        ['patrol', '克里斯', '行，先别收平台。'],
      )
    case 'passed':
      return scene(
        'magnet',
        'briefing',
        ['patrol', '本田', '读数对得上。收梯吧。'],
        ['track', '薛源', '两套都放包底了。走。'],
      )
    case 'reported':
      return scene(
        'magnet',
        'briefing',
        [
          'patrol',
          '本田',
          has('suppress')
            ? '那反馈抑制的记录怎么解释？这事我要上报给组长。'
            : '我们不去了。不过这事我要上报给组长。',
        ],
        ['track', '祝影', '可以，我也会提交一份正式报告。'],
        ['heat', '系统', '外层温度 26 摄氏度。无异常，无复查建议。工作愉快！'],
      )
    case 'held':
      return scene(
        'magnet',
        'briefing',
        ['patrol', '本田', '等组长来。谁都别动。'],
        ['track', '薛源', '衣服还在柜子里。我们得另找机会了。'],
      )
    case 'briefing':
      return scene(
        'office',
        'dawn',
        ['express', '', '', 3.4],
        ['dial', '李群青', '唤醒是什么时候？', 2.65],
        ['villa', '蔡凛', '明天下午三点。', 3.4],
        ['roses', '李群青', '我有点儿紧张。明天，我就要在那座别墅前主持第三次唤醒了。'],
        ['office', '蔡凛', '半小时后有个临时会议。安全部的，有些异常要报告。'],
      )
    case 'dawn':
      return scene(
        'office',
        'list',
        ['crown', '', '', 3.7],
        ['morning', '李群青', '春夏的绝景，每一百年只能看见一回。', 4.5],
        ['office', '李群青', '致辞可以跳过。名字，一个也不能念错。'],
      )
    case 'list':
      return scene(
        'office',
        'departure',
        ['name', '李群青', '第四航程总负责人，季熔。', 4],
        ['morning', '李群青', '这可真是……太年轻了。', 4],
      )
    case 'departure':
      return {
        room: 'window',
        lines: [
          ['arch', '晨间广播', '地球时，七点三十分。'],
          [
            'view',
            '祝影',
            has('held')
              ? '衣服还没拿到。可去港口的电梯权限，今天必须弄到。'
              : has('reported')
                ? '本田已经上报了。得赶在组长找我之前，弄到工业电梯权限。'
                : '防护服有了。可没有工业电梯权限，我们还是到不了港口。',
          ],
          ['view', '祝影', '薛源说，13 区有个小鬼，能办到。', 4],
        ],
      }
    default:
      throw Error('Unknown story node ' + id)
  }
}
export function destinations(b: Beat) {
  return [
    ...(b.exits ?? []).map((x) => x[1]),
    ...(b.qte ? (b.qte.slice(3) as string[]) : []),
    ...(b.next ? [b.next] : []),
  ]
}
export function validPath(data: unknown): data is string[] {
  if (
    !Array.isArray(data) ||
    !data.length ||
    data.length > 128 ||
    !chapters.some((c) => c[1] === data[0])
  )
    return false
  const seen = [data[0]]
  for (const id of data.slice(1)) {
    if (!destinations(script(seen)).includes(id)) return false
    seen.push(id)
  }
  return true
}
