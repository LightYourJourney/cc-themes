# cc-themes

[Claude Code](https://claude.com/claude-code) 的终端主题合集，目前收录 Catppuccin。

> 非 Anthropic 官方项目，也不是 Catppuccin 官方移植。

![Catppuccin Mocha：深色底上的欢迎区、代码改动、每轮用时和状态标签](docs/mocha.png)

![Catppuccin Latte：同一段对话在浅色底上的样子](docs/latte.png)

图中是示例对话。终端的背景色不归 Claude Code 管，图里用的是 Catppuccin 的底色 `#1e1e2e` 和 `#eff1f5`，需要在终端里自己设置。

## 包含什么

**配色**

| 主题 | 底色 |
|---|---|
| Catppuccin Mocha | 深色 |
| Catppuccin Latte | 浅色，部分颜色调深以便在浅底上看清 |
| Catppuccin（跟随系统） | 随 macOS 外观在上面两套之间切换 |

**界面**（中文，颜色取自当前主题，换主题时跟着变）

- 欢迎区：一条 Powerline，显示版本、模型、目录和套餐
- 加载行：前面加一个状态标签（发送、思考、准备、执行、回复）
- 每轮结束：显示用时和完成时刻

## 安装

需要：

- 支持 Mod 的较新版 Claude Code（在 2.1.358 上测试）
- 终端使用 [Nerd Font](https://www.nerdfonts.com/)，否则图标会显示成方块

在 Claude Code 里运行：

```
/plugin install cc-themes --marketplace LightYourJourney/cc-themes
```

重启 Claude Code，再运行 `/theme` 选择配色。不选也可以，界面部分会使用你现有的主题颜色。

选了「跟随系统」后，每 30 秒检查一次 macOS 的外观，开着的会话会直接换色，不用重启。这一项是插件启动时写进 `~/.claude/themes/cc-themes-catppuccin.json` 的，其他系统上不会出现。

## 卸载

先在 `/theme` 里换回别的主题，再运行：

```
/plugin uninstall cc-themes@cc-themes
```

最后删除 `~/.claude/themes/cc-themes-catppuccin.json`。

## 添加新主题

在 `cc-themes/themes/` 下新建 `<主题名>.json`，格式见[官方文档](https://code.claude.com/docs/en/terminal-config#create-a-custom-theme)，可以从现有文件复制。

界面部分用到这些颜色，新主题最好都定义，并让 `claude`、`success`、`warning` 彼此不同，否则欢迎区相邻的色块会连成一片：

`claude` `success` `warning` `permission` `planMode` `bashBorder` `userMessageBackground` `text` `inverseText`

「跟随系统」目前只支持 Catppuccin，切换逻辑在 `cc-themes/hooks/register.tsx` 的 `followSystem`。

提交前检查：

```bash
claude plugin validate cc-themes
claude plugin test cc-themes
```

## 许可证

[MIT](LICENSE)。配色基于 [Catppuccin](https://github.com/catppuccin/catppuccin)（MIT）。
