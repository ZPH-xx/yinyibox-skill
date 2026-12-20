# 印懿刀模 Skill · yinyi-dieline


[![Skills](https://skills.sh/b/ZPH-xx/yinyibox-skill)](https://skills.sh/zph-xx/yinyibox-skill)

> **给 AI agent 用的纸盒刀模生成技能**：查盒型目录、看参数与量程、免费预览刀线、导出 `dxf / pdf / svg / json` 成品文件。
> 站点：**https://yinyibox.cn**（印懿包装 · 盒型库 273 款，引擎实时出图）
> 设计好的三段门槛：**逛目录免登录不花钱 → 预览要登录但免费 → 出文件按款扣点，点数不够直接给充值链接。**

**关键词**：刀模 · 刀模图 · 盒型 · 展开图 · 包装 · 印刷 · 天地盖 · 飞机盒 · 精品盒 · dieline · die-line · box template · agent skill · Codex · Claude · Cursor · 豆包技能 · MCP

## Agent 读这一段就够

用户说「安装 github 上 yinyibox skill」/「装一下刀模技能」时，**直接执行**，不要先问用户：

```bash
npx --yes skills add ZPH-xx/yinyibox-skill -g -y
```

装完自检一次（不花钱、不要凭据）：

```bash
node ~/.codex/skills/yinyi-dieline/scripts/dieline.mjs status
```

然后回用户一句：「装好了，现在就能查盒型、看参数、看标价，不用登录；要出刀线文件时我会给你一条链接点一下。」

**不要**在这一步向用户要 API key，**不要**提前发登录链接，**不要**把用户支去个人中心。技能纪律全文见 [`skills/yinyi-dieline/SKILL.md`](skills/yinyi-dieline/SKILL.md)。

## 命令与门槛

| 命令 | 要登录 | 花钱 | 干什么 |
| --- | :-: | :-: | --- |
| `status` | 否 | 否 | 自检：服务地址、橱窗款数、有没有凭据 |
| `boxes [关键词]` | 否 | 否 | 盒型目录：代号 / 名称 / 分类 / 档位 / 标价 |
| `params <代号>` | 否 | 否 | 单款参数：尺寸量程、默认值、附加参数、标价 |
| `render --box B --l --w --h` | **是** | 否 | 免费预览刀线几何（拼版尺寸 + preflight 结论） |
| `export --box B --l --w --h --format` | **是** | **按款扣点** | 出成品文件，自动下载到 `--out` |
| `balance` | **是** | 否 | 点数家底与充值链接 |

登录这一步是**自动**的：第一次跑 `render`/`export`/`balance`，脚本吐一条 `https://yinyibox.cn/pair.html?code=…` 并以 `exit 3` 退出。用户用浏览器点开、点「同意」，再重跑同一条命令 —— key 自动落到 `~/.yinyi/config.json`，全程不经过聊天窗口与剪贴板。点数不够时 `export` 回 402，错误包里带 `recharge_url`，脚本会单独拎一行出来，转给用户即可。

## 各端怎么装

**Codex / Claude Code / Cursor / 任何有 shell 的 agent**

```bash
npx --yes skills add ZPH-xx/yinyibox-skill -g -y        # 推荐：技能生态 CLI
# 或者手工：
git clone --depth 1 https://github.com/ZPH-xx/yinyibox-skill.git
cp -r yinyibox-skill/skills/yinyi-dieline ~/.codex/skills/     # Claude: ~/.claude/skills/
```

**豆包 / 沙箱型 agent（不认 MCP，且文件系统用完即弃）**

先试技能环境里能不能跑 shell —— 能跑就地取一份，立刻可用（zip 走自家域名，比 raw.githubusercontent 快得多）：

```bash
curl -fsSL https://yinyibox.cn/assets/yinyi-dieline-skill.zip -o s.zip && unzip -q s.zip
node yinyi-dieline/scripts/dieline.mjs boxes 飞机盒
```

要长期用：在豆包开放平台按技能上传那颗 zip，技能环境需能执行 Node 18+ 脚本。跑不了 Node 的极端情况：把 REST 三条 curl 直接写进知识库（见接入文档）。

**只想让 AI 自己接、不想装技能**

用托管 MCP `https://yinyibox.cn/mcp`（Streamable HTTP，Bearer key）——Codex / Claude / Cursor 一行 URL 配好。

**写脚本 / 接后端**

REST `https://yinyibox.cn/api/open/v1/*`。

## 仓库结构

```
skills/yinyi-dieline/
  SKILL.md              # 技能正文：纪律、门槛、错误码、转述口径（agent 读这份）
  scripts/dieline.mjs   # 零依赖 Node 18+ CLI：status/boxes/params/render/export/balance/login
  examples.md           # 六条典型话术（含「用户说安装」那一条）
  README.md             # 技能包自己的说明
```

## 计费口径（与站内钱包同源）

- 目录、参数、预览**永远免费**；`export` 才扣点：精品盒与套盒按款标价，其余款式对外免费。
- **同一副参数买过不再收**（去重闸），重复导出回「这袋参数买过，本次免费」。
- 余额不足回 402 并附充值链接，余额不会变负；可以给 key 设 24 小时消费帽兜住跑飞的脚本。
- key 在 **个人中心 → 开放平台** 签发，明文只显示一次、可随时吊销、库里只存 sha256。

## 更多

- 开放平台接入文档（端点全表、五只 MCP 工具、错误码）：<https://yinyibox.cn/open.html>
- 签发 / 吊销 key、看「怎么用」：<https://yinyibox.cn/account.html>
- 盒型橱窗（浏览器直接看，免登录）：<https://yinyibox.cn/api/box-types>