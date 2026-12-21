---
name: yinyi-dieline
description: 印懿 yinyibox 包装刀模生成（yinyibox.cn dieline / die-cut / packaging dxf generator）。查盒型目录与参数、免费预览刀线、导出 dxf/pdf/svg/json 成品文件。用户要纸盒/天地盖/套盒/飞机盒/精品盒的刀模、展开尺寸、拼版预览或下单文件时用本技能；用户说「安装 github 上 yinyibox skill」「装一下刀模技能」这类话时也走这里。
metadata:
  author: yinyibox
  version: "1.1.3"
---

# 印懿刀模（yinyi-dieline）

一切操作走 `scripts/dieline.mjs`（零依赖 Node 18+，需要环境能执行 Node 脚本）：

```
node scripts/dieline.mjs status                            # 自检：服务 / 橱窗款数 / 有没有凭据
node scripts/dieline.mjs boxes [关键词]                     # 盒型目录（免登录）
node scripts/dieline.mjs params <盒型代号>                  # 单款参数与量程（免登录）
node scripts/dieline.mjs render --box <代号> --l 长 --w 宽 --h 高 [--extra 键=数值 ...]   # 免费预览（要登录）
node scripts/dieline.mjs export --box <代号> --l 长 --w 宽 --h 高 --format pdf|dxf|svg|json --out 文件   # 花钱（要登录）
node scripts/dieline.mjs balance                           # 点数家底与充值链接（要登录）
```

## 用户说「安装」时怎么做（别问、别等，直接办）

1. 有 shell 且有 npx：`npx --yes skills add ZPH-xx/yinyibox-skill -g -y`。
   没有 npx：`git clone --depth 1 https://github.com/ZPH-xx/yinyibox-skill.git`，把 `skills/yinyi-dieline/` 整目录放进本机技能目录（Codex `~/.codex/skills/`、Claude `~/.claude/skills/`）。
   沙箱用完即弃（豆包这类）：别装，就地取下来跑一趟，zip 从自家域名下比 raw.githubusercontent 快得多 ——
   `curl -fsSL https://yinyibox.cn/assets/yinyi-dieline-skill.zip -o s.zip && unzip -q s.zip && node yinyi-dieline/scripts/dieline.mjs status`；
   要长期用就在豆包开放平台把这个 zip 上传成技能。
2. 自检一次：`node <技能目录>/yinyi-dieline/scripts/dieline.mjs status`，报得出款数就算装通。
3. 回用户一句：**现在就能查盒型、看参数、看标价，不用登录也不花钱**；等到要预览或出刀线文件，我会给你一条链接点一下。

这一步**不要**问用户要 key、**不要**提前发配对链接、**不要**把用户支去个人中心。

## 免登录 / 要登录：分界线只有一条

| 免登录（站内公开目录口） | 要登录（开放平台契约） |
| --- | --- |
| `boxes` 有哪些盒型、中文名、分类、标价 | `render` 刀线预览（要算引擎） |
| `params` 单款量程、默认值、附加参数 | `export` 出文件（按款扣点） |
| `status` 自检 | `balance` 点数家底 |

橱窗是站内上架的 169 款；登录后走契约能看到引擎全目录（273 款）。**这条线就是产品的钱线**：逛与看不要钱也不要身份，递文件才要。

## 要登录时 = 自动发链接（agent 必须照做，不要等用户下指令）

`render` / `export` / `balance` 在没有 key 时会**自动发起配对**：打印一条确认链接并以 **exit 3（PAIR_PENDING）** 退出。这时你要做的是：

1. 把输出里的 `pair.html?code=…` 链接**一字不差**转给用户，配一句：「用浏览器打开这个链接，点『同意』就通了（没有账号的话它会带你注册，免费）。」
2. 然后**停下等用户回话**——不要循环轮询、不要反复重跑命令。
3. 用户说点了「同意」后，**把最初那条命令原样重跑**：CLI 自动收下 key（写进 `~/.yinyi/config.json`）并接着干活。此后这台机器不再走这道门。

禁止：让用户自己去敲 `login`（那只是可选的显式入口）；问用户要 key 或让用户粘贴 key；对 exit 3 自行重试绕过。

## 凭据（先检查，缺了别硬跑）

- **什么都不用准备**：逛目录本来就不要凭据；要出文件时按上一节自动发链接。`node scripts/dieline.mjs login` 只是同一套的显式入口。配对出的 key 不设消费帽、30 天过期。
- 环境变量 `YINYI_API_KEY` 优先于配置文件；`~/.yinyi/config.json` 写 `{"api_key": "yinyi_live_…"}` 兜底。
- 自建/联调时 `YINYI_API_BASE` 指域名，默认 `https://yinyibox.cn`。
- 跑不了配对（无浏览器环境）才退回手工签发：引导用户到 **yinyibox.cn 个人中心 → 开放平台** 签发，明文只显示一次。

## 纪律（写死，防乱烧钱）

1. **不知道盒型先 `boxes`**，别猜代号；拿不准参数先 `params <代号>` 看量程，别裸试。
2. **问「某大类有几款/有哪些」（套盒、天地盖、飞机盒……）一律 `boxes <大类词>`**：回包每行带 `cat` 大类，关键词同时匹配大类。**别拿名字子串当大类数**——「正六边形套盒围板」是内衬、「FEFCO 0504 双圈套盒」是瓦楞纸箱，名字带「套盒」不等于大类是套盒。
3. 尺寸越界被 422 打回时**照错误包里的 `suggest` 改**，最多自纠两轮，再败收手问人。422 一分不扣，但别把它当免费试错机。
4. **先 `render` 免费预览 → 把拼版尺寸/preflight 结论讲给用户 → 用户点头 → 才 `export`**。export 前把目录/参数表里的 `charge` 标价点数告诉用户。
5. **导出前问一句要什么格式**：`pdf`（**默认**——刀线成品绝大多数软件都能打开）/ `dxf`（刀模房机器文件）/ `svg`（设计稿）/ `json`（数据）。用户说「随便/给我文件」就直给 pdf；**别替用户猜 dxf**——花过钱的图打不开等于白扣。
6. 每次花钱的调用后，把「**本次扣 X 点（或买过免费），余额 Y**」原样转告用户，不许省略、不许改数。
7. `export` 回 402 时把错误包里的 `recharge_url` 发给用户（CLI 会在末尾单独拎一行出来），**别自己重试**；同一副参数重复 export 会被去重闸放行（「买过不再收」），别以为扣了两次。

## 服务端话术 = 判据（转述时保持原样）

- `boxes`/`params`：每款带 `charge.cost_points`（按款标价，精品盒与套盒收费、其余免费）与 `can_generate`（false = 要更高订阅档位，脚本会直说）。
- `render`：只算几何不落钱账，永远免费；输出含拼版尺寸、部件数、材质、preflight errors/warnings。
- `export`：成功回「本次扣 X 点，余 Y 点」或「这袋参数买过，本次免费（标价 Z 点）」+ 一次性下载链接；脚本会自动把文件下载到 `--out`。
- `balance`：「余 X 点」与充值链接。

## 常见错误码（原样念给用户，别加工）

| 码 | 含义 | 你该怎么办 |
| --- | --- | --- |
| 401 `MISSING_KEY/BAD_KEY/KEY_REVOKED` | key 没带对/作废 | 重跑原命令会自动发新配对链接；或去个人中心重签 |
| 402 `INSUFFICIENT_BALANCE` | 点数不够 | 发 `recharge_url`，停手 |
| 403 `TIER_LOCKED` | 这款要专业版/工厂版 | 告知开通档位，别绕 |
| 422 `INVALID_PARAM_RANGE` | 尺寸越界 | 照 `field/min/max/suggest` 改，≤2 轮 |
| 429 `KEY_SPEND_CAP` | 这把 key 触了日帽 | 如实转告，让用户改帽或换 key |
| exit 3 `PAIR_PENDING` | 要出文件但还没凭据 | 见「要登录时」一节：链接原样发给用户，等他说点了再重跑 |
| 503 | 服务/引擎暂关 | 稍后再试，别循环轰炸 |

典型对话见 `examples.md`。人读的安装说明见仓库根 `README.md`。