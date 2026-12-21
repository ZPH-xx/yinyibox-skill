#!/usr/bin/env node
/* 印懿刀模 Skill 命令行皮（文档 §9）：零依赖，只吃 Node 18+ 的全局 fetch，打 §7 的 REST。
 *
 * 豆包技能环境 / Codex Skill / 任何能跑 Node 的地方用的都是这一份；底下与托管 MCP
 * (`yinyibox.cn/mcp`) 是同一颗内核、同一套判钱逻辑 —— 皮里没有一句钱或权限的判断。
 *
 * 凭据：环境变量 YINYI_API_KEY 优先，其次 ~/.yinyi/config.json（{"api_key","base_url"}）。
 * 免登录就能逛：boxes / params / status 走站内公开目录口（口径同 box.ts 文件头 —— 收费只在
 * 递文件那一跳）；要 render 预览、export 出文件或查点数时才发起配对（exit 3 / PAIR_PENDING）。
 * 配对与手工签发的 * 域名：环境变量 YINYI_API_BASE 可指到自建；默认 https://yinyibox.cn。
 * 每个请求都带 x-yinyi-client: skill —— 服务端拿它记流水渠道，不参与任何裁决。
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

const DEFAULT_BASE = 'https://yinyibox.cn'
const KEY_HELP = '最省事：什么都不用做——任何命令首次跑都会自动吐配对链接，把链接交给用户点「同意」，重跑即通。要手工签发：' + DEFAULT_BASE + '/account.html → 个人中心「开放平台」签一把（明文只显示一次）。'

/* ───────────────────────────────────────────────── 配置与参数 */

function loadConfig() {
  const cfg = { key: '', base: '' }
  try {
    const raw = JSON.parse(readFileSync(path.join(homedir(), '.yinyi', 'config.json'), 'utf8'))
    cfg.key = String(raw.api_key || raw.key || '')
    cfg.base = String(raw.base_url || raw.base || '')
  } catch { /* 没有配置文件很正常：看环境变量 */ }
  if (process.env.YINYI_API_KEY) cfg.key = process.env.YINYI_API_KEY
  if (process.env.YINYI_API_BASE) cfg.base = process.env.YINYI_API_BASE
  cfg.base = (cfg.base || DEFAULT_BASE).replace(/\/+$/, '')
  return cfg
}

const CFG = loadConfig()

/** die 哨兵：话撂下、码记下，throw 到 dispatch 尾巴统一退 —— Node24/Windows 上
 *  https keep-alive 连接没落定就 process.exit() 会踩 libuv 断言（uv_async.c），把退出码打飞成
 *  -1073740791，agent 就认不出 exit 3 = PAIR_PENDING 了。所以这里绝不直接 exit。 */
const DIED = Symbol.for('yinyi.died')
function die(msg, code) {
  console.error(msg)
  process.exitCode = code ?? 1
  throw { [DIED]: true }
}
function parseArgs(argv) {
  const out = { _: [], flags: {}, extra: {} }
  for (let i = 0; i < argv.length; i++) {
    const a = String(argv[i])
    if (!a.startsWith('--')) { out._.push(a); continue }
    const name = a.slice(2)
    if (name === 'extra') {
      const kv = String(argv[++i] ?? '')
      const eq = kv.indexOf('=')
      const v = eq > 0 ? Number(kv.slice(eq + 1)) : NaN
      if (eq <= 0 || !Number.isFinite(v)) die('--extra 要 k=v 且 v 是数值，收到 "' + kv + '"（键见 params 那一款的参数表）')
      out.extra[kv.slice(0, eq)] = v
      continue
    }
    const nxt = argv[i + 1]
    if (nxt === undefined || String(nxt).startsWith('--')) out.flags[name] = true
    else { out.flags[name] = nxt; i++ }
  }
  return out
}

const A = parseArgs(process.argv.slice(2))
const CMD = String(A._[0] || 'help').toLowerCase()

function flagNum(...names) {
  for (const n of names) {
    const v = A.flags[n] ?? A.flags[n.toUpperCase()]
    if (v === undefined || v === true) continue
    const x = Number(v)
    if (!Number.isFinite(x)) die('参数 --' + n + ' 要是一个数字，收到 "' + String(v) + '"')
    return x
  }
  return null
}

function flagStr(...names) {
  for (const n of names) {
    const v = A.flags[n]
    if (v !== undefined && v !== true) return String(v)
  }
  return ''
}

/** 尺寸三件套 → 请求体。不知道量程就先 params，别猜 —— SKILL.md 纪律①。 */
function sizeBody(box) {
  const L = flagNum('l', 'L'); const W = flagNum('w', 'W'); const H = flagNum('h', 'H')
  if (L === null || W === null || H === null) {
    die('缺尺寸：--l/--w/--h 三个都要给（毫米）。各量程用 ' + (box ? 'node dieline.mjs params ' + box : 'params <box>') + ' 查。')
  }
  const body = { box, L, W, H }
  const unit = flagStr('unit'); if (unit) body.unit = unit
  const th = flagNum('thickness', 'board_thickness'); if (th !== null) body.board_thickness = th
  const mat = flagStr('material', 'material_id'); if (mat) body.material_id = mat
  const sm = flagStr('size-mode', 'size_mode'); if (sm) body.size_mode = sm
  if (Object.keys(A.extra).length) body.extras = A.extra
  return body
}

function needBox() {
  const box = flagStr('box') || String(A._[1] || '')
  if (!box) die('缺 --box <盒型代号>。不知道代号先：node dieline.mjs boxes [关键词]')
  return box
}
/* ───────────────────────────────────────────────── 请求与错误透传 */

async function req(p, method, body, headers) {
  if (!CFG.key) {
    die('凭据没走 ensureKey 就撞上门了（不该发生）：重跑本条命令会再吐配对链接；也可设环境变量 YINYI_API_KEY 或写 ~/.yinyi/config.json。\n' + KEY_HELP)
  }
  let res
  try {
    res = await fetch(CFG.base + p, {
      method,
      headers: {
        authorization: 'Bearer ' + CFG.key,
        'x-yinyi-client': 'skill',
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(headers || {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (e) {
    die('请求 ' + CFG.base + p + ' 发不出去：' + (e && e.message ? e.message : String(e)), 2)
  }
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* 不透明回包照样原样念 */ }
  return { status: res.status, ok: res.ok, text, json }
}

/* ───────────────────────────────────────────────── 免登录橱窗（站内公开读口） */

/**
 * 没 key 也能逛：这三条是站内页面本来就在用的公开口（box.ts 里写明「收费在递文件那一跳，
 * 不在预览这一跳」）。皮里不判钱、不判权限，只挑字段；有 key 时一律改走 /api/open/v1/*
 * —— 那是稳定契约，字段更全，目录也比橱窗宽（273 vs 169 款）。
 */
async function pubReq(p) {
  let res
  try {
    res = await fetch(CFG.base + p, { headers: { 'x-yinyi-client': 'skill' } })
  } catch (e) {
    die('请求 ' + CFG.base + p + ' 发不出去：' + (e && e.message ? e.message : String(e)), 2)
  }
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* 非 JSON 照样原样念 */ }
  return { status: res.status, ok: res.ok, text, json }
}

let PUB_ROWS = null
/** 整份橱窗一次取回（约 90KB，够用一趟进程）：橱窗只认 id，代号要对 boxCode，得自己找。 */
async function pubCatalog() {
  if (PUB_ROWS) return PUB_ROWS
  const r = await pubReq('/api/box-types')
  if (!r.ok) bail(r)
  PUB_ROWS = Array.isArray(r.json) ? r.json.filter((x) => x && (x.boxCode || x.id)) : []
  return PUB_ROWS
}

const PUB_NOTE = '（免登录橱窗：站内上架的这批。有 key 走开放平台契约，目录更全，也才允许出文件）'

/**
 * 非 200 一律把回包**逐字**念出来再退 —— 引擎的 INVALID_PARAM_RANGE 里
 * field / min / max / suggest 是模型自纠的唯一依据（服务端纪律：不许改写），
 * 402 里带 recharge_url，皮自己不许重试、不许加工（SKILL.md 纪律②⑤）。
 */
function bail(r) {
  console.error('HTTP ' + r.status)
  console.error(r.text)
  const e = r.json && r.json.error ? r.json.error : null
  if (r.status === 402 && e && e.recharge_url) {
    console.error('')
    console.error('点数不够：把这条充值链接原样发给用户，然后停手，别自己重试 → ' + e.recharge_url)
  }
  process.exitCode = 1
  throw { [DIED]: true }
}

/* login 用的免凭据请求与落盘：配对那一路还没 key，走不了上面那个 req()。 */
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

async function reqOpen(p, method, body) {
  let res
  try {
    res = await fetch(CFG.base + p, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (e) {
    die('请求 ' + CFG.base + p + ' 发不出去：' + (e && e.message ? e.message : String(e)), 2)
  }
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* 同上：不透明回包原样交给调用方 */ }
  return { status: res.status, ok: res.ok, text, json }
}

function saveKey(key) {
  const dir = path.join(homedir(), '.yinyi')
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'config.json')
  let cfg = {}
  try { cfg = JSON.parse(readFileSync(file, 'utf8')) } catch { /* 第一次配对没有旧档 */ }
  cfg.api_key = key
  if (!cfg.base_url && CFG.base !== DEFAULT_BASE) cfg.base_url = CFG.base
  writeFileSync(file, JSON.stringify(cfg, null, 2), { mode: 0o600 })
}

/* 配对状态落盘：链接发了、用户还没点 —— 下一趟任何命令进门先把它收了（granted 就领 key 续跑）。 */
function pendingFile() { return path.join(homedir(), '.yinyi', 'pair_pending.json') }
function savePending(p) {
  const dir = path.join(homedir(), '.yinyi')
  mkdirSync(dir, { recursive: true })
  writeFileSync(pendingFile(), JSON.stringify(p, null, 2), { mode: 0o600 })
}
function readPending() {
  try {
    const raw = JSON.parse(readFileSync(pendingFile(), 'utf8'))
    if (!raw || !raw.code || !raw.secret || !raw.base) return null
    if (Date.now() - Number(raw.started_at || 0) > 4 * 60 * 1000) return null
    return raw
  } catch { return null }
}
function clearPending() { try { rmSync(pendingFile(), { force: true }) } catch { /* 没了更好 */ } }

async function startPair() {
  const st = await reqOpen('/api/open/v1/pair/start', 'POST', { hint: flagStr('hint') || 'Skill 脚本' })
  if (!st.ok) bail(st)
  const s = st.json
  savePending({ code: s.code, secret: s.poll_secret, base: CFG.base, started_at: Date.now() })
  return s
}

/** 把链接递出去就退场（exit 3 = PAIR_PENDING）：SKILL.md 规定 agent 把链接原样转给用户、点完重跑。 */
function handLink(pairUrl) {
  console.log('逛目录不要登录；这一步（预览 / 出文件 / 查点数）要认一下身份。把这个链接原样发给用户，用浏览器打开点「同意」——key 不经聊天窗口与剪贴板：')
  console.log('  ' + pairUrl)
  console.log('用户点了「同意」之后，把刚才这条命令原样重跑：key 自动收下（写进 ~/.yinyi/config.json），这活接着干，以后不再走这道门。')
  die('PAIR_PENDING（还没凭据：等用户点链接里的「同意」，然后重跑本命令）', 3)
}

/** 要 key 的命令进门先过这道：有 key 放行；有没点的配对就顺手领；都没有就当场发起。 */
async function ensureKey() {
  if (CFG.key) return
  const pend = readPending()
  if (pend) {
    const q = await reqOpen('/api/open/v1/pair/status?code=' + pend.code + '&secret=' + encodeURIComponent(pend.secret), 'GET')
    if (q.status === 200 && q.json && q.json.status === 'granted') {
      saveKey(q.json.key); clearPending(); CFG.key = q.json.key
      console.log('配对完成，key 已写进 ~/.yinyi/config.json —— 继续刚才的活。')
      return
    }
    if (q.status === 200 && q.json && q.json.status === 'pending') handLink(pend.base + '/pair.html?code=' + pend.code)
    clearPending()
  }
  const s = await startPair()
  handLink(s.pair_url)
}

/* ───────────────────────────────────────────────── 话术（与 MCP 面同一口径） */

function issueLine(kind, i) {
  const x = i && typeof i === 'object' ? i : {}
  const bits = ['[' + (x.code || kind) + ']', String(x.message ?? '')]
  for (const k of ['field', 'min', 'max', 'suggest']) {
    if (x[k] !== undefined) bits.push(k + '=' + (typeof x[k] === 'string' ? x[k] : JSON.stringify(x[k])))
  }
  return '  ' + bits.filter(Boolean).join(' ')
}

/** 中日韩与全角标点占两格：按显示宽度补位，否则表头与数据对不齐（橱窗里全是中文名）。 */
const WIDE = /[ᄀ-ᅟ⺀-〾ぁ-㏿一-鿿ꥠ-꥿가-힣豈-﫿︰-﹯＀-｠￠-￦]/
function wcols(v) { let n = 0; for (const ch of String(v)) n += WIDE.test(ch) ? 2 : 1; return n }
function pad(s, n) { s = String(s); const d = n - wcols(s); return d > 0 ? s + ' '.repeat(d) : s + ' ' }
/** 按显示宽度截断（超长补省略号），表格列才不会被长中文名顶歪。 */
function clip(v, n) {
  let out = '', used = 0
  for (const ch of String(v)) {
    const cw = WIDE.test(ch) ? 2 : 1
    if (used + cw > n - 1) { out += '…'; break }
    out += ch; used += cw
  }
  return out
}

/* ───────────────────────────────────────────────── 子命令 */

/** 要 key 的命令：render 花引擎算力、export 花钱、balance 是账号家底。其余一律免登录。 */
const NEEDS_KEY = { render: 1, export: 1, balance: 1 }

const commands = {
  /** boxes [关键词]：目录。选款只看这一份，别猜代号。没 key 走橱窗，有 key 走契约。 */
  async boxes() {
    const q = String(A._[1] || '').toLowerCase()
    if (!CFG.key) {
      let rows = await pubCatalog()
      if (q) rows = rows.filter((b) => (b.boxCode + ' ' + b.name + ' ' + (b.categoryName || '') + ' ' + (b.subcategoryName || '')).toLowerCase().includes(q))
      console.log(pad('代号', 24) + pad('名称', 18) + pad('分类', 18) + pad('档位', 8) + '标价')
      for (const b of rows) {
        const price = Number(b.costPoints) > 0 ? (b.costPoints + ' 点') : '免费'
        const cat = [b.categoryName, b.subcategoryName].filter(Boolean).join(' / ')
        console.log(pad(clip(b.boxCode || b.id, 22), 24) + pad(clip(b.name, 16), 18) + pad(clip(cat, 16), 18)
          + pad(b.tier === 'free' ? '通用' : b.tier, 8) + price)
      }
      console.log('共 ' + rows.length + ' 款。' + PUB_NOTE)
      console.log('看参数：node dieline.mjs params <代号>；要预览或出文件时才需要登录，脚本会自己发链接。')
      return
    }
    const r = await req('/api/open/v1/boxes', 'GET')
    if (!r.ok) bail(r)
    if (A.flags.json) { console.log(r.text); return }
    let boxes = r.json.boxes || []
    if (q) boxes = boxes.filter((b) => (b.box_code + ' ' + b.zh + ' ' + (b.cat || '') + ' ' + (b.group || '')).toLowerCase().includes(q))
    console.log(pad('代号', 24) + pad('名称', 18) + pad('大类', 12) + pad('状态', 12) + pad('标价', 10) + '能生成')
    for (const b of boxes) {
      const price = b.charge ? (b.charge.cost_points + ' 点') : '免费(无价卡)'
      console.log(pad(clip(b.box_code, 22), 24) + pad(clip(b.zh, 16), 18) + pad(clip(b.cat || b.group || '-', 10), 12) + pad(b.status, 12) + pad(price, 10) + (b.can_generate ? '是' : '否（档位锁，见 params 话术）'))
    }
    console.log('共 ' + boxes.length + ' 款。数某大类有几款：boxes <大类词>（如 boxes 套盒，大类也进过滤）。看某一款的完整参数：node dieline.mjs params <代号>')
  },
  /** params <代号>：单款参数表 + 量程 + 预设 + 标价。没 key 时用橱窗 + 引擎公开口拼。 */
  async params() {
    const box = flagStr('box') || String(A._[1] || '')
    if (!box) die('用法：node dieline.mjs params <盒型代号>')
    if (!CFG.key) {
      const row = (await pubCatalog()).find((x) => x.boxCode === box || x.id === box)
      if (!row) {
        console.log('免登录橱窗里没有这一款：' + box + '。' + PUB_NOTE)
        console.log('先 node dieline.mjs boxes [关键词] 看橱窗里有什么；橱窗之外还有引擎目录，那一段与出文件都要登录（跑 render 会自动发链接）。')
        return
      }
      const en = await pubReq('/api/engine/' + encodeURIComponent(row.engineStyleId || row.id))
      if (A.flags.json) { console.log(JSON.stringify({ boxType: row, engine: en.ok ? en.json : null })); return }
      const e = en.ok && en.json ? en.json : {}
      console.log((row.boxCode || row.id) + ' · ' + (row.name || e.label || box) + ' · ' + [row.categoryName, row.subcategoryName].filter(Boolean).join(' / '))
      console.log('标价：' + (Number(row.costPoints) > 0 ? row.costPoints + ' 点/副参数（render 预览始终免费）' : '免费'))
      if (row.tier && row.tier !== 'free') console.log('档位：' + row.tier + ' —— 这一款要开通对应档位才能出文件。')
      const lim = e.limits || {}
      if (Object.keys(lim).length) console.log('尺寸量程：' + Object.keys(lim).map((k) => k + ' ' + lim[k][0] + ' ~ ' + lim[k][1] + ' mm').join(' ｜ '))
      if (e.defaults) console.log('默认：' + Object.keys(e.defaults).map((k) => k + '=' + e.defaults[k]).join(' '))
      if (Array.isArray(e.extraFields) && e.extraFields.length) {
        console.log('附加参数：' + e.extraFields.map((x) => x.key || x.id || x.name || JSON.stringify(x)).join(' / ') + '（用 --extra 键=数值 传，可多次）')
      }
      if (Array.isArray(row.materialIds) && row.materialIds.length) console.log('可用材质 ' + row.materialIds.length + ' 档（默认 ' + (e.defaultMaterialId || '?') + '）')
      if (e.description) {
        const d = String(e.description).replace(/\s+/g, ' ')
        console.log('说明：' + d.slice(0, 220) + (d.length > 220 ? '…' : ''))
      }
      console.log('要出文件：先 render 免费预览 → 用户点头 → export（按标价扣点，同一副参数买过不再收）。' + PUB_NOTE)
      return
    }
    const r = await req('/api/open/v1/boxes/' + encodeURIComponent(box), 'GET')
    if (!r.ok) bail(r)
    if (A.flags.json) { console.log(r.text); return }
    const b = r.json.box
    console.log(b.box_code + ' · ' + b.zh + ' · 状态 ' + b.status)
    console.log('标价：' + (b.charge ? b.charge.cost_points + ' 点/副参数（render 预览始终免费）' : '无价款卡：对外 export 免费'))
    if (b.axes && b.axes.length) console.log('尺寸量程：' + b.axes.map((x) => x.axis + ' ' + x.min + ' ~ ' + x.max + ' mm').join(' ｜ '))
    if (b.presets && b.presets.length) console.log('预设：' + b.presets.map((x) => x.name).join(' / '))
    if (b.params && b.params.length) {
      console.log('参数表：')
      for (const x of b.params) {
        console.log('  ' + pad(x.key, 18) + pad(x.label, 14) + pad(x.group || '', 10) +
          '范围 ' + (x.min ?? '?') + '~' + (x.max ?? '?') + (x.unit || '') +
          ' 默认 ' + (x.default ?? '–') + (x.required ? ' 必填' : ''))
      }
      console.log('附加参数用 --extra 键=数值 传（可多次）。')
    }
    if (b.tier_locked) console.log('注意：can_generate=false —— 这一款要更高档位，先回个人中心开通。')
  },
  /** render：免费预览，回摘要；--out 存整包 JSON。 */
  async render() {
    const box = needBox()
    const body = sizeBody(box)
    const r = await req('/api/open/v1/render', 'POST', body)
    if (!r.ok) bail(r)
    if (A.flags.json) console.log(r.text)
    const d = r.json
    const sheet = d.sheet || {}
    const pre = d.preflight || {}
    const mat = d.material || {}
    const errors = Array.isArray(pre.errors) ? pre.errors : []
    const warnings = Array.isArray(pre.warnings) ? pre.warnings : []
    const lines = [
      '预览（免费）· 盒型 ' + box + ' · 引擎 style ' + (d.engine_style_id || '?'),
      '输入 ' + body.L + 'x' + body.W + 'x' + body.H + ' ' + (body.unit || 'mm') + '；本款判界按 ' + (d.limits_axis || d.size_mode || '?') + ' 口径',
      '拼版 ' + (sheet.width ?? '?') + 'x' + (sheet.height ?? '?') + ' mm · 部件 ' + (Array.isArray(d.parts) ? d.parts.length : '?') + ' 个 · 材质 ' + (mat.label || '?') + ' ' + (mat.thickness ?? '?') + 'mm（出血 ' + (mat.bleed_mm ?? 0) + 'mm）',
      'preflight ' + (pre.ok === true ? '通过' : '有问题') + '：errors ' + errors.length + ' 条 / warnings ' + warnings.length + ' 条',
    ]
    for (const i of errors) lines.push(issueLine('error', i))
    for (const i of warnings) lines.push(issueLine('warning', i))
    lines.push('params_hash ' + (d.params_hash || '（引擎未回）'))
    lines.push(errors.length
      ? '这一版有硬伤：照上面 field / min / max / suggest 改数再 render 一次（重画不花钱）。'
      : '看着对就要文件的话，下一步 export（按标价扣点，同一副参数买过不再收）：要 svg/pdf/dxf 文件走 export，render 只有 JSON 预览。')
    console.log(lines.join('\n'))
    if (A.flags.out && A.flags.out !== true) {
      const out = String(A.flags.out)
      mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
      writeFileSync(out, r.text)
      console.log('整包 JSON 已存：' + out)
    }
  },
  /** export：花钱出文件。成功后顺手把一次性票下载到 --out。 */
  async export() {
    const box = needBox()
    const body = sizeBody(box)
    body.format = (flagStr('format') || 'pdf').toLowerCase()
    if (!['svg', 'pdf', 'dxf', 'json'].includes(body.format)) die('format 只能是 svg / pdf / dxf / json，收到 ' + body.format)
    const headers = {}
    const idem = flagStr('idem')
    if (idem) headers['idempotency-key'] = idem
    const r = await req('/api/open/v1/export', 'POST', body, headers)
    if (!r.ok) bail(r)
    const o = r.json
    const b = o.billing || {}
    const word = b.paid === true ? '这袋参数买过，本次免费'
      : b.deduped === true ? '同一笔撞在去重窗里，本次不重收'
        : b.free === true ? '这一款当前免费'
          : '本次扣 ' + b.charged + ' 点'
    const price = (b.paid || b.deduped || b.free) ? '（标价 ' + (b.cost_points ?? 0) + ' 点）' : ''
    console.log([
      (o.filename || '刀模文件') + '（' + o.size_bytes + ' 字节）已生成',
      word + price + '，余 ' + b.balance_after + ' 点',
      '下载链接（一次性，' + o.expires_at + ' 前有效，本身就是凭证，别往群里贴）：' + o.download_url,
      '参数指纹 ' + (o.params_sig || '?') + ' · params_hash ' + (o.params_hash || '?'),
    ].join('\n'))
    const out = String(A.flags.out && A.flags.out !== true ? A.flags.out : (o.filename || (box + '.' + body.format)))
    let res
    try { res = await fetch(o.download_url) } catch (e) { die('票下载失败（链接还有效，手动重试即可）：' + e.message, 2) }
    if (!res.ok) die('票下载回 HTTP ' + res.status + '（链接过期或被用过？重新 export 前先想想是不是同一笔）。', 1)
    mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
    writeFileSync(out, Buffer.from(await res.arrayBuffer()))
    console.log('文件已存：' + out)
  },

  /** login：显式配对入口（其实不必特意跑——任何缺凭据的命令进门都会自动走同一套）。立即吐链接，不傻等。 */
  async login() {
    if (CFG.key) console.log('这台已经有 key 了；重新配对没问题，点「同意」后领到的新 key 会覆盖配置文件里那颗。')
    const s = await startPair()
    console.log('用浏览器打开这个链接（要已登录的印懿账号），点「同意」——key 不经过聊天窗口或剪贴板：')
    console.log('  ' + s.pair_url)
    console.log('点了「同意」之后随便重跑一条命令（比如 boxes），key 自动收下（' + s.expires_in_sec + ' 秒内有效）。')
  },
  /** status：装好之后的自检 —— 不花钱、不要凭据，agent 拿它确认「这条腿通了」。 */
  async status() {
    const rows = await pubCatalog()
    const priced = rows.filter((x) => Number(x.costPoints) > 0).length
    const cfgFile = path.join(homedir(), '.yinyi', 'config.json')
    console.log('服务：' + CFG.base)
    console.log('免登录橱窗：' + rows.length + ' 款可逛，其中 ' + priced + ' 款出文件要扣点（其余免费）')
    console.log('凭据：' + (CFG.key
      ? '已有（' + String(CFG.key).slice(0, 11) + '… 共 ' + String(CFG.key).length + ' 位，来源 ' + (process.env.YINYI_API_KEY ? '环境变量 YINYI_API_KEY' : cfgFile) + '）'
      : '还没有 —— 逛目录不需要；要预览或出文件时，脚本会自动发一条登录链接给用户点'))
    console.log('试一条：node dieline.mjs boxes 飞机盒')
  },

  /** balance：家底 + 计价开关 + 充值去路。 */
  async balance() {
    const r = await req('/api/open/v1/balance', 'GET')
    if (!r.ok) bail(r)
    if (A.flags.json) { console.log(r.text); return }
    const b = r.json
    console.log([
      '余 ' + b.balance + ' 点（赠送 ' + b.gift + ' + 充值 ' + b.paid + '）',
      '按款计价 ' + (b.box_charge_on === true ? '开着' : '关着（此时 export 一律免费）'),
      b.recharge_url ? '充值：' + b.recharge_url : '',
    ].filter(Boolean).join('\n'))
  },

  help() {
    console.log('印懿刀模 CLI（零依赖，Node 18+）  https://yinyibox.cn\n' +
      '\n' +
      '  免登录就能跑：\n' +
      '  boxes [关键词]                     盒型目录：代号 / 名称 / 分类 / 档位 / 标价（选款先看这份，别猜）\n' +
      '  params <代号>                      单款参数：量程 / 默认 / 附加参数 / 标价\n' +
      '  status                             自检：服务、橱窗款数、有没有凭据\n' +
      '\n' +
      '  要登录才跑（缺凭据会自动发链接，exit 3 = PAIR_PENDING）：\n' +
      '  render --box B --l L --w W --h H   免费预览（JSON 几何，不落钱账）；--out x.json 存整包\n' +
      '    [--unit mm] [--thickness 2] [--material 瓦楞E坑] [--size-mode outer] [--extra 键=数值 ...] [--json]\n' +
      '  export --box B --l L --w W --h H   出文件（花钱）：先问用户格式，默认 pdf；自动把票下载到 --out\n' +
      '    [--format pdf|dxf|svg|json] [--out a.pdf] [--idem 本次唯一串]\n' +
      '  balance                            点数家底与充值链接\n' +
      '  login                              显式配对入口（其实不必特意跑：上面任何要 key 的命令都会自己发链接）\n' +
      '\n' +
      '凭据：YINYI_API_KEY（或 ~/.yinyi/config.json）；域名 YINYI_API_BASE（默认 ' + DEFAULT_BASE + '）。\n' +
      '纪律：不知道盒型先 boxes；422 照 suggest 改最多两轮；先 render 点头再 export；\n' +
      '扣点话术原样转告；402 把 recharge_url 发给用户，别自己重试。')
  },
}

const isDied = (e) => !!e && typeof e === 'object' && e[DIED] === true
const bootstrap = async () => {
  // 橱窗档（boxes/params/status）与 login/help 不进门配对；预览、出文件、查点数才要 key。
  if (NEEDS_KEY[CMD]) await ensureKey()
  const run = commands[CMD]
  if (!run) die('不认得的命令：' + CMD + '（help 看用法）')
  await run()
}
Promise.resolve().then(bootstrap).catch((e) => {
  if (isDied(e)) return
  console.error('跑崩了：' + (e && e.stack ? e.stack : String(e)))
  process.exitCode = 2
}).then(() => { setTimeout(() => process.exit(process.exitCode ?? 0), 100) })
