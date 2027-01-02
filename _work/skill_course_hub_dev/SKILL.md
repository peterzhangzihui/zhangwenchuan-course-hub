---
name: course-hub-dev
version: 1.1.0
description: 张闻川（张博士）课程库 · 课纲检索应用的迭代开发与发布规范：任何改动按固定 6 步走——读事实源→本地桩页验收→回归测试→升缓存版本号→发布→线上核验，并强制写交付说明与日志。当用户说「给课程库加功能/改课程检索应用/改首页/加开关/发布课程库/更新线上/按规范做」，或提到课纲检索应用、张闻川课程库、zhangwenchuan-course-hub、课程检索、后台开关时使用。
---

# 张闻川课程库 · 迭代开发规范（course-hub-dev）

> 讲师署名：**张闻川（张博士）　企业AI智能实战提升专家**
> 本技能由张闻川出品并维护；产出的课程库对外展示一律署「张闻川（张博士）」。

管的是 `课纲检索应用/` 这个应用（WorkBuddy 云服务 + 静态前端 + 云数据库）怎么改、怎么验、怎么发。
本技能只放**流程、脚本、检查项、失败样本**；规则细则看项目根 `规范手册.md`，业务决策看 `运营与增长规划.md`，历史看 `交付说明.md`。**同一件事只写在一个地方，别复制。**

## 一、开工前必做（每次都是）

1. 读 `references/course-hub-facts.md`（路径、appId、表、开关、版本号、当前状态快照）——**别凭记忆猜**。
2. 读 `规范手册.md` 里与你这次改动相关的那一章（改样式看 2.x，改云库看 3.2，发版看 3.3）。
3. 涉及业务规则（限流、可见性、口径）先查 `运营与增长规划.md`，不要自己拍。
4. 动手前先说出：「改哪几个文件、要不要升版本号、要不要写云库、要不要发布」。

## 二、铁律（违反任何一条即不通过）

| # | 铁律 | 说明 |
|---|---|---|
| 1 | 改前端必升版本号 | 改 `app.js` / `style3.css` / `search.js` / `admin.js` / `reviews.js` 任一，必须把 `app/index.html`（或 `admin.html`）里对应 `?v=N` 加 1；否则线上拿旧缓存 |
| 2 | 发布权只看用户最新一条消息 | 用户说「发布/上线/同步到线上/更新线上」才发；上一轮的同意不算。专家与助手都不能替用户决定发布 |
| 3 | 发布后必须线上核验 | 部署返回成功不算完，必须跑 `scripts/verify_online.py` 且通过（静态资源要带 sharecode 会话，见失败样本 1） |
| 4 | 云库一次一条 SQL | `exec_sql` 单次只允许一条语句；含中文/单引号用 `sqlBase64`；建表/RLS/GRANT 分步执行；新增 flag 必须同时写 `feature_flags` 表，代码里给默认值兜底 |
| 5 | 不编造 | 任何数字、课程名、JSON 示例、排序结果必须来自 `app/data.json` 或脚本实跑（参考 `_work/build_api_demo.js`） |
| 6 | 口径不让步 | 接口未开放就写「规划样张」；单课评分均分前台不展示；实拍不与单条评价做假配对；讲师操作提示不进学员屏；对外署名统一「张闻川（张博士）企业AI智能实战提升专家」 |
| 7 | 视觉改动必须截图看 | 不靠算字宽、不靠推理；截图至少两个宽度（1600、1280），两种登录态（登录 / 未登录） |
| 8 | 不碰源课件 | 只改 `课纲检索应用/` 下的 `app/`、`_work/`、文档；`华师` 下的 Word 源课纲不改 |

## 三、标准迭代流程（6 步）

| 步 | 做什么 | 命令 / 工具 | 通过标准 |
|---|---|---|---|
| 0 | 定范围 | 读事实源 + 规范手册 + 运营规划；列出改动清单 | 用户确认或需求明确 |
| 1 | 改代码 | `app/*`；样式追加到 `style3.css` 末尾作用域规则，不动全局 | `node --check app/app.js` 通过 |
| 2 | 本地验收 | `python _work/frontqa_build.py`（桩云 SDK）→ `python -m http.server 8768`（在 `_work` 下）→ `python <skill>/scripts/shot.py <name> <url> <宽> <高>` | 截图肉眼看：无错位、无空档；登录/未登录各一张；1600/1280 各一张 |
| 3 | 回归 | `node tests/search_regression.js`、`python tests/test_data.py` | 51/51 与 38/38 通过（改检索或数据时必跑） |
| 4 | 升版本 + 文档 | `python <skill>/scripts/bump_asset.py app/index.html app.js`；`交付说明.md` 追加一章；当日 memory 日志记 2–5 行 | 版本号在 `index.html` 已变；交付说明有版本号与验证行 |
| 5 | 发布 | `workbuddy_sites_deploy({directory:'.../课纲检索应用/app', language:'static', appName:'张博士课程库', domainPrefix:'zhangwenchuan-course-hub', userAskedToPublish:true})` | 返回 `verified:true` 与 shareLink；被安全策略取消就重试 1–3 次 |
| 6 | 线上核验 | `python <skill>/scripts/verify_online.py` | 首页 200、版本号与本地一致、新增关键字命中、图片 200 |

收尾：把线上链接、核验结果、待决策事项三段给用户；待决策必须列出来，不埋在长段里。

## 四、强制产出（不能省）

### 1. 交付说明.md 追加一章（why：换对话/换机器/将来对外收费时的变更记录，替代聊天记忆）

`交付说明.md` 末尾追加，格式见 `references/delivery-template.md`。最少包含 5 项：

| 项 | 写什么 |
|---|---|
| 标题 | `## N. vX.Y.Z：一句话（日期）` |
| 改了什么 | 按文件/功能分组，列具体改动 |
| 口径/决策 | 这次按谁的什么决定改的 |
| 验证 | 跑了哪些测试、截图看了什么、版本号 |
| 遗留 | 未验证的、待用户定的 |

### 2. 每日日志

追加到 `.workbuddy/memory/YYYY-MM-DD.md`：2–5 行，写版本号、改动、是否已发布、待决策。不写命令清单。

### 3. 版本号回报

回复用户时主动报：`app.js?v=27`、`style3.css?v=21` 这种具体值，以及技能自身版本（若改了技能）。

## 五、失败样本库（踩过的坑，直接查）

| # | 现象 | 根因 | 正确做法 |
|---|---|---|---|
| 1 | `curl` 拉线上 `app.js` / css 返回 403「链接不完整」 | 静态资源也要 sharecode 会话 | 先 `curl -c jar` 访问 `/?sharecode=CODE`，再 `-b jar` 拉资源（`verify_online.py` 已封装） |
| 2 | 无头截图脚本报 False、以为失败 | Edge 立即返回、PNG 异步落盘 | 轮询等文件出现（`shot.py` 已封装，最多 30 秒） |
| 3 | 标题写「找到 0 门」下面却列了 4 门 | 长句稀释分母 + 停用词漏 + 0 门时塞固定推荐 | 标题/空态/弱结果三态互斥（见 `tests/search_regression.js` 第 5 组） |
| 4 | 纯停用词搜索返回 3 门 | 弱兜底没拦全停用词 | `stripStop` 为空直接 `return []` |
| 5 | `#rvGallery` 设了 `hidden=false` 还不显示 | `hidden` 属性与 `.hidden` 类优先级 | 用 `el.hidden=false` 并确认 CSS 无覆盖；全局有 `[hidden]{display:none!important}` |
| 6 | 桩页里 `profile_intro` 取到了 `search_quota` 行 | 桩 `tbl().eq()` 只是链式空转不过滤 | 桩必须真过滤 |
| 7 | 新增 flag 后前台不生效 | 只改了代码没写 `feature_flags` 表 | 先写 DB 行（`visible` 默认值），代码兜底 `flags.x !== false` |
| 8 | 公开实拍图时发现单位名/学员桌牌 | 选图只看了构图没放大查文字 | 选图/用图检查条：无主办单位全称、无客户 logo、无桌牌姓名、无正脸特写、无保密目录 |
| 9 | 规划文档里的 API JSON 与真实课对不上 | 手写示例 | 必须脚本从 `data.json` 生成，或直接粘贴真实值 |
| 10 | 改完文案线上没变 | 没升 `?v=` | 见铁律 1 |

## 六、脚本

| 脚本 | 用途 | 用法 |
|---|---|---|
| `scripts/shot.py` | 无头截图（轮询落盘） | `python shot.py <name> <url> <w> <h>`；输出在脚本所在目录或 `--out` |
| `scripts/verify_online.py` | 线上核验：首页 200、版本号、资源 200、关键字命中 | `python verify_online.py --host zhangwenchuan-course-hub.app.workbuddy.host --sharecode CODE --expect field_gallery --expect "往期培训现场"` |
| `scripts/bump_asset.py` | 把 index/admin 里某资源的 `?v=N` 加 1 | `python bump_asset.py <html路径> [资源名，默认 app.js]` |
| `selfcheck.py`（技能根目录） | 技能自检：文件齐全、脚本语法、版本声明 | `python selfcheck.py` |
| `scripts/check_cache.py` | 面板缓存是否已同步到最新 version | `python scripts/check_cache.py` |

## 七、设计统一性（细则在 规范手册.md，这里只给红线）

- 颜色/圆角/阴影只用 `style.css :root` 的 Token，不写新色值。
- 组件复用现有 class（`.card` / `.chip` / `.btn-primary` / `.drawer` 等），不另起一套。
- 新增区块先看页面顺序：搜索区 → 课程列表 → 课程评价 → 课堂实拍 → 讲师介绍 → 合作方式 → 页脚。
- 前台可见性统一走 `feature_flags` + 后台「功能入口可见性」勾选，**不在代码里写死显隐**。
- 学员屏不出现面向讲师的操作提示与时长信息。

## 八、技能自身维护

- 改本技能后必须：`python selfcheck.py` → `python scripts/check_cache.py`，回复里报版本号。
- 事实变更（版本号、开关清单、表结构）改 `references/course-hub-facts.md`，不要把事实写进 `SKILL.md`。
- **外发/上架前**：删掉 `references/course-hub-facts.md` 里的 sharecode、appId、域名、库表细节，并跑一次 `skills安全审计`。
