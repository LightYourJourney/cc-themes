import { expect, mock, test, type TestBody } from 'claude-code/testing'

const TARGET = '/Users/x/.claude/themes/cc-themes-catppuccin.json'
const LATTE = { name: 'Catppuccin Latte', base: 'light', overrides: { claude: '#8839ef' } }
const MOCHA = { name: 'Catppuccin Mocha', base: 'dark', overrides: { claude: '#cba6f7' } }
const following = (theme: typeof LATTE) => `${JSON.stringify({ ...theme, name: 'Catppuccin（跟随系统）' }, null, 2)}\n`

/** 假的 macOS：外观、所选主题和主题文件都由测试控制，并记下查了几次外观、写了哪些内容。 */
function fakeMac(on: Parameters<TestBody>[1], mac: { isDark: boolean; theme: string; file?: string; hasDefaults?: boolean }) {
  const seen = { checks: 0, writes: [] as string[], logs: [] as string[] }
  mock.env(on, { HOME: '/Users/x' })
  on('session.start', () => ({ cwd: '/work' }))
  on('ui.log', ($, e) => {
    seen.logs.push(e.text)
    return { value: undefined }
  })
  on('settings.read', () => ({ value: { theme: mac.theme } }))
  on('process.run', () => {
    seen.checks += 1
    if (mac.hasDefaults === false) return { deny: 'ENOENT: /usr/bin/defaults' }
    // 浅色模式下没有 AppleInterfaceStyle 这个键，defaults 以 1 退出
    const answer = mac.isDark ? { exitCode: 0, stdout: 'Dark\n', stderr: '' } : { exitCode: 1, stdout: '', stderr: 'does not exist' }
    return { value: { ...answer, isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('fs.read', ($, e) => {
    if (e.path.endsWith('/themes/catppuccin-latte.json')) return { value: JSON.stringify(LATTE) }
    if (e.path.endsWith('/themes/catppuccin-mocha.json')) return { value: JSON.stringify(MOCHA) }
    if (e.path === TARGET && mac.file !== undefined) return { value: mac.file }
    return { deny: `ENOENT: ${e.path}` }
  })
  on('fs.write', ($, e) => {
    expect(e.path).toBe(TARGET)
    mac.file = e.text
    seen.writes.push(mac.file)
    return { value: undefined }
  })
  return seen
}

const START = { surface: 'terminal', isInteractive: true, cwd: '/work' } as const
const SELECTED = 'custom:cc-themes-catppuccin'

test('第一次启动就写好「跟随系统」，这样 /theme 里才选得到', async ($, on) => {
  mock.clock(on)
  const seen = fakeMac(on, { isDark: true, theme: 'custom:orca' })
  await $.session.start(START)
  expect(seen.writes).toEqual([following(MOCHA)])
})

test('选了「跟随系统」，系统换成浅色后 30 秒内换成 Latte，换回深色再换回 Mocha', async ($, on) => {
  const clock = mock.clock(on)
  const mac = { isDark: true, theme: SELECTED, file: following(MOCHA) }
  const seen = fakeMac(on, mac)
  await $.session.start(START)
  mac.isDark = false
  await clock.advance(30_000)
  expect(seen.writes).toEqual([following(LATTE)])
  mac.isDark = true
  await clock.advance(30_000)
  expect(seen.writes).toEqual([following(LATTE), following(MOCHA)])
})

test('系统外观没变时不重写文件', async ($, on) => {
  const clock = mock.clock(on)
  const seen = fakeMac(on, { isDark: true, theme: SELECTED, file: following(MOCHA) })
  await $.session.start(START)
  await clock.advance(60_000)
  expect(seen.checks).toBe(3)
  expect(seen.writes).toEqual([])
})

test('用其他主题时不查系统外观，会话中途选了「跟随系统」才开始', async ($, on) => {
  const clock = mock.clock(on)
  const mac = { isDark: false, theme: 'custom:orca', file: following(MOCHA) }
  const seen = fakeMac(on, mac)
  await $.session.start(START)
  await clock.advance(60_000)
  expect(seen.checks).toBe(0)
  mac.theme = SELECTED
  await clock.advance(30_000)
  expect(seen.writes).toEqual([following(LATTE)])
})

test('不在终端里的会话不查也不写', async ($, on) => {
  const clock = mock.clock(on)
  const seen = fakeMac(on, { isDark: true, theme: SELECTED })
  await $.session.start({ surface: null, isInteractive: false, cwd: '/work' })
  await clock.advance(60_000)
  expect(seen).toEqual({ checks: 0, writes: [], logs: [] })
})

test('没有 defaults 命令的系统上，会话照常启动，只在调试日志里记一行', async ($, on) => {
  mock.clock(on)
  const seen = fakeMac(on, { isDark: true, theme: 'dark', hasDefaults: false })
  expect(await $.session.start(START)).toEqual({ cwd: '/work' })
  expect(seen.writes).toEqual([])
  expect(seen.logs).toHaveLength(1)
})
