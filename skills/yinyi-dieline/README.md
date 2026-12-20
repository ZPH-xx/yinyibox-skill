# yinyi-dieline Skill 包

给 AI 客户端（豆包技能 / Codex Skill / Claude / 任何能跑 Node 的环境）用的刀模生成技能包。
底下打的是 `https://yinyibox.cn/api/open/v1/*` REST——与托管 MCP（`https://yinyibox.cn/mcp`）同一颗内核、同一套扣点判据；**豆包不支持 MCP，走的就是这条路**。
逛目录这一段走站内本来就公开的读口（`/api/box-types`、`/api/engine/:id`），所以**没 key 也能装完就用**。

## 目录

```
yinyi-dieline/
  SKILL.md              # 技能说明书（门槛、纪律、错误码、转述口径）
  scripts/dieline.mjs   # 零依赖 Node CLI：status/boxes/params/render/export/balance/login
  examples.md           # 六条典型话术
```

## 装

- **有 shell 的 agent（推荐）**：`npx --yes skills add ZPH-xx/yinyibox-skill -g -y`，或 `git clone` 后把本目录放进 `~/.codex/skills/`、`~/.claude/skills/`。
- **豆包**：把本目录压成 zip（现成的：<https://yinyibox.cn/assets/yinyi-dieline-skill.zip>），在「豆包开放平台 / 技能创建」里上传，技能环境需允许执行 Node 18+ 脚本（2026-11 P2 门口实测）。跑不了脚本就退回扣子 OpenAPI 插件通道（curl 示例见 <https://yinyibox.cn/open.html>，不需要这份代码）。
- **GitHub 仓库**：<https://github.com/ZPH-xx/yinyibox-skill>（本目录就是它 `skills/yinyi-dieline/` 那一份；真源在印懿主仓 `tools/skills/yinyi-dieline/`，发布脚本同步两边并重打 zip）。

## 装完先跑这一条

```
node scripts/dieline.mjs status
```

报得出「免登录橱窗 N 款」就算通 —— 它不花钱、也不要凭据。接着可以直接 `boxes 飞机盒`、`params <代号>`。

## 什么时候才要登录

`render`（免费预览）、`export`（扣点出文件）、`balance`（查点数）这三条要 key。缺凭据时 CLI **自动发起配对**：吐一条 `pair.html?code=…` 链接并以 `exit 3` 退出，用户用浏览器点开点「同意」，重跑原命令就自动收 key 落 `~/.yinyi/config.json`（不设消费帽、30 天过期），全程不用把 key 粘进任何聊天窗口。显式入口是 `node scripts/dieline.mjs login`，行为相同。要自己管：`YINYI_API_KEY` 环境变量（优先）或手写配置文件；自建实例再设 `YINYI_API_BASE`。也可以手工签发：**yinyibox.cn → 个人中心 → 开放平台**，明文只显示一次。

## 口径提醒

- 预览免费、出文件按款扣点；精品盒与套盒收费，其余款式对外 export 也免费。
- 同一副参数买过不再收；余额不足 402 指路充值；每笔花钱的流水渠道记 `skill`。
- 免登录橱窗是站内上架的 169 款；有 key 走契约能看到引擎全目录 273 款。

## 维护（改这份代码的人看）

真源只有这一颗：印懿主仓 `tools/skills/yinyi-dieline/`。GitHub 仓库与站内 zip 都是它的产物，别在产物上直接改。

```
node tools/skills/publish-skill.mjs --push
```

它按文件逐字比对做增删改（无变化就不产生提交），重打 `home/assets/yinyi-dieline-skill.zip`（时间戳取自源文件，源没动字节就不动），再在 `yinyibox-skill/` 里提交打 tag 推远端。**改完内容必须同时把 `SKILL.md` 里的 `metadata.version` 升一位** —— 脚本会拦：内容有变却沿用旧版本号，远端 tag 就会指向旧字节，装的人拿到的是上一版。
发布完 `home/` 那几份得走一次站点部署（`deploy/pack-site.py` 整棵 `home/` 全量拷）才会在线上生效。
