import type { Elements, Register } from 'claude-code'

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

export const register: Register = on => {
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
