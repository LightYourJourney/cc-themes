import { expect, mock, test } from 'claude-code/testing'

const SITE = { plugin: 'cc-themes', surface: 'terminal', viewport: { columns: 120, rows: 30 } } as const
const row = (requestId: string, durationMs: number) =>
  ({ ...SITE, component: 'TurnDuration', requestId, props: { word: 'Baked', durationMs } }) as const
const done = (durationMs: number) =>
  ({ turnId: 't', reason: 'answer', answer: 'ok', durationMs, isAborted: false }) as const

test('欢迎区显示版本、模型、目录和套餐', async ($, on) => {
  mock.env(on, { HOME: '/Users/x' })
  const ui = await $.ui.mount({
    ...SITE,
    component: 'Welcome',
    requestId: 'site:welcome',
    props: { version: '2.1.358', model: 'Opus 5.6 with max effort', plan: 'Claude Max', cwd: '/Users/x/p', agent: null, isLive: true },
  })
  const drawn = JSON.stringify(await ui.drawn())
  for (const text of ['Claude Code v2.1.358', 'Opus 5.6 · max', '~/p', 'Claude Max']) expect(drawn).toContain(text)
})

for (const [mode, text] of [
  ['requesting', '发送'],
  ['thinking', '思考'],
  ['tool-input', '准备'],
  ['tool-use', '执行'],
  ['responding', '回复'],
] as const) {
  test(`加载行：${mode} 显示「${text}」，并保留原来的加载行`, async ($, on) => {
    on('ui.render', () => ({ type: 'Text', props: {}, children: ['原加载行'] }))
    const ui = await $.ui.mount({ ...SITE, component: 'Spinner', requestId: 's', props: { word: 'Baking', message: null, suffix: '…', mode } })
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain(text)
    expect(drawn).toContain('原加载行')
  })
}

test('耗时行先于 turn.complete 画出时，之后补上完成时刻', async ($, on) => {
  mock.clock(on, { now: 1767000000000 })
  on('turn.complete', () => ({ text: '' }))
  const ui = await $.ui.mount(row('a', 65000))
  expect(JSON.stringify(await ui.drawn())).toContain('用时 1m 5s')
  expect(JSON.stringify(await ui.drawn())).not.toContain('完成于')
  await $.turn.complete(done(65000))
  expect(JSON.stringify(await ui.drawn())).toContain('完成于')
})

test('旧回合的耗时行不会标上别的回合的完成时刻', async ($, on) => {
  mock.clock(on, { now: 1767000000000 })
  on('turn.complete', () => ({ text: '' }))
  await $.turn.complete(done(3000))
  const ui = await $.ui.mount(row('old', 900000))
  expect(JSON.stringify(await ui.drawn())).not.toContain('完成于')
})
