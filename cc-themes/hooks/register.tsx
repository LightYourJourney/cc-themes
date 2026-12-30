import type { Elements, EngineInterface, Register } from 'claude-code'

// 颜色一律用主题里的名字，不写死色值，这样深浅色切换时跟着变。
// 图标与箭头来自 Nerd Font。
const CAP_LEFT = '\ue0b6'
const CAP_RIGHT = '\ue0b4'
const ARROW = '\ue0b0'

type Segment = { icon: string; text: string; color: string; ink?: string }

const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/

const width = (text: string) => [...text].reduce((n, ch) => n + (WIDE.test(ch) ? 2 : 1), 0)

// 图标在终端里约占两格，所以后面留两个空格
const label = ({ icon, text }: Segment) => ` ${icon}  ${text} `

/** 整条的宽度：每段文字加它右边的箭头或圆头，再加左边的圆头。 */
export const barWidth = (segments: readonly Segment[]) =>
  segments.reduce((n, s) => n + width(label(s)) + 1, 1)

/** 放不下时从最后一段开始去掉，至少留第一段。 */
export function fit(segments: readonly Segment[], columns: number): readonly Segment[] {
  let kept = segments
  while (kept.length > 1 && barWidth(kept) > columns) kept = kept.slice(0, -1)

  return kept
}

/** 一条 Powerline：圆头开始，段与段之间用箭头衔接，圆头结束。 */
function bar(Text: Elements['terminal']['Text'], segments: readonly Segment[]) {
  return (
    <Text wrap="truncate-end">
      <Text color={segments[0]?.color}>{CAP_LEFT}</Text>
      {segments.map((s, i) => {
        const following = segments[i + 1]

        return (
          <Text>
            <Text backgroundColor={s.color} color={s.ink ?? 'inverseText'} bold>{label(s)}</Text>
            {following
              ? <Text color={s.color} backgroundColor={following.color}>{ARROW}</Text>
              : <Text color={s.color}>{CAP_RIGHT}</Text>}
          </Text>
        )
      })}
    </Text>
  )
}

export const formatDuration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`

  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

const MODES = {
  requesting: { icon: '\u{f048a}', text: '发送', color: 'warning' },
  thinking: { icon: '\u{f09d1}', text: '思考', color: 'claude' },
  'tool-input': { icon: '\u{f03eb}', text: '准备', color: 'permission' },
  'tool-use': { icon: '\u{f1064}', text: '执行', color: 'permission' },
  responding: { icon: '\u{f0369}', text: '回复', color: 'success' },
} as const

const APPEARANCE_CHECK_MS = 30_000
const FOLLOW_SYSTEM = 'cc-themes-catppuccin'

/**
 * 「跟随系统」是用户主题目录里的一个文件，内容是与系统外观对应的那套配色：
 * Claude Code 监视那个目录，文件一变，开着的会话就跟着换色；插件自带的主题文件改了则要重启才生效。
 */
async function followSystem($: EngineInterface) {
  const config = (await $.env.get('CLAUDE_CONFIG_DIR')) ?? `${await $.env.get('HOME')}/.claude`
  const target = `${config}/themes/${FOLLOW_SYSTEM}.json`
  const current = await $.fs.read(target).catch(() => undefined)
  // 文件还没有时先写一份，/theme 里才选得到；有了之后，只在选中它时才往下查
  if (current !== undefined && (await $.settings.read({ key: 'theme' })) !== `custom:${FOLLOW_SYSTEM}`) return
  // 浅色模式下没有这个键，stdout 是空的
  const { stdout } = await $.process.run(['/usr/bin/defaults', 'read', '-g', 'AppleInterfaceStyle'])
  const flavor = stdout.trim() === 'Dark' ? 'mocha' : 'latte'
  const colors = JSON.parse(await $.fs.read(`${$.plugin.root}/themes/catppuccin-${flavor}.json`))
  const wanted = `${JSON.stringify({ ...colors, name: 'Catppuccin（跟随系统）' }, null, 2)}\n`
  if (current !== wanted) await $.fs.write(target, wanted)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    if (e.surface === 'terminal') {
      const check = () => followSystem($).catch(error => $.ui.log(`没能跟随系统外观：${error}`, { to: 'debug' }))
      await check()
      $.clock.every(APPEARANCE_CHECK_MS, check)
    }

    return next(e)
  })

  on('ui.render', { component: 'Welcome' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const { version, model, plan, cwd, agent } = e.props
    const home = await $.env.get('HOME')
    const folder = home && (cwd === home || cwd.startsWith(`${home}/`)) ? `~${cwd.slice(home.length)}` : cwd
    const segments: Segment[] = [{ icon: '\u{f0674}', text: `Claude Code v${version}`, color: 'claude' }]
    // “Opus 5.6 with max effort” 缩成 “Opus 5.6 · max”
    if (model) segments.push({ icon: '\u{f06a9}', text: model.replace(/ with (\S+) effort$/, ' · $1'), color: 'success' })
    if (folder) segments.push({ icon: '\uf07c', text: folder, color: 'warning' })
    if (agent) segments.push({ icon: '\u{f0004}', text: agent, color: 'bashBorder' })
    if (plan) segments.push({ icon: '\u{f0849}', text: plan, color: 'planMode' })

    return <Box paddingX={1}>{bar(Text, fit(segments, (e.viewport?.columns ?? 80) - 2))}</Box>
  })

  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box gap={1}>
        {/* 引擎的加载行自带一行上边距，这里对齐它 */}
        <Box marginTop={1} flexShrink={0}>{bar(Text, [MODES[e.props.mode]])}</Box>
        {await next(e)}
      </Box>
    )
  })

  // 引擎原来那行带结束时刻，但没有放进属性里，所以自己在回合结束时记下
  let ended: { at: number; durationMs: number } | null = null
  const endedAtOf = new Map<string, number>()

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      ended = { at: await $.clock.now(), durationMs: e.durationMs }
      $.ui.invalidate('ui.render')
    }

    return next(e)
  })

  on('ui.render', { component: 'TurnDuration' }, ($, e, next) => {
    const { Box, Text } = $.ui.resolve(e)
    const { durationMs, isExpanded, waitingFor } = e.props
    if (isExpanded || waitingFor) return next(e)
    // 这一行可能先于 turn.complete 画出，所以每次重画都再对一次；时长相同才是同一回合
    if (ended?.durationMs === durationMs) endedAtOf.set(e.requestId, ended.at)
    const at = endedAtOf.get(e.requestId)
    const segments: Segment[] = [{ icon: '\u{f051b}', text: `用时 ${formatDuration(durationMs)}`, color: 'claude' }]
    if (at) {
      const time = new Date(at)
      const clock = [time.getHours(), time.getMinutes()].map(n => String(n).padStart(2, '0')).join(':')
      segments.push({ icon: '\u{f0150}', text: `完成于 ${clock}`, color: 'userMessageBackground', ink: 'text' })
    }

    return <Box marginTop={1}>{bar(Text, segments)}</Box>
  })
}
