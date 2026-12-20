# 给读这份仓库的 agent

这是**印懿刀模**的 agent 技能包（https://yinyibox.cn）。用户让你「安装 github 上 yinyibox skill」时：

1. `npx --yes skills add ZPH-xx/yinyibox-skill -g -y`；没有 npx 就 `git clone --depth 1` 后把 `skills/yinyi-dieline/` 放进本机技能目录（Codex `~/.codex/skills/`、Claude `~/.claude/skills/`）。
2. 自检：`node <技能目录>/yinyi-dieline/scripts/dieline.mjs status`（不花钱、不要凭据）。
3. 回用户：现在就能查盒型看标价，不用登录；要出刀线文件时会给一条链接点一下。

门槛只有三条，别搞混：**逛目录（boxes/params/status）公开免登录**；**预览（render）要登录但免费**；**出文件（export）要登录且按款扣点**，点数不够回 402 并附充值链接。缺凭据时 CLI 自己吐配对链接并以 exit 3 退出 —— 把链接原样转给用户，等他点了再重跑同一条命令。

不要向用户索要 API key，不要把 key 粘进聊天窗口，不要在安装阶段就发登录链接。纪律全文：`skills/yinyi-dieline/SKILL.md`。