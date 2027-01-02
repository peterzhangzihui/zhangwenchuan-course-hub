# 张闻川课程库 · 事实源（course-hub-facts）

> 应用对外名称「张博士课程库」，讲师署名「张闻川（张博士）企业AI智能实战提升专家」。

> 这里只放**会变的事实**：路径、ID、表、开关、版本号、当前状态。
> 规则不放这里（在 `规范手册.md`），业务决策不放这里（在 `运营与增长规划.md`）。
> 每次迭代改了版本号/加了 flag/加了表，**必须回来改这一份**。
> ⚠️ 外发/上架前：删掉本文件里的 sharecode、appId、域名、库表与服务器细节。

## 1. 位置与入口

| 项 | 值 |
|---|---|
| 项目根 | `D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用` |
| 前端目录（发布目录） | `课纲检索应用/app` |
| 临时脚本与桩页 | `课纲检索应用/_work` |
| 测试 | `课纲检索应用/tests` |
| 文档 | `规范手册.md`、`运营与增长规划.md`、`交付说明.md`、`API返回示例-可视化.html` |
| 云服务 applicationId | `wbapp_RiIv1pb5R6OJyN6s4M8Sv5` |
| 线上首页 | `https://zhangwenchuan-course-hub.app.workbuddy.host/?sharecode=CY2IHVJ6FJ` |
| 线上后台 | 同上把 `index.html` 换成 `admin.html?sharecode=CY2IHVJ6FJ` |
| 分享码（静态资源也认它） | `CY2IHVJ6FJ` |
| 发布工具 | `workbuddy_sites_deploy({directory:'.../课纲检索应用/app', language:'static', appName:'张博士课程库', domainPrefix:'zhangwenchuan-course-hub', userAskedToPublish:true})` |
| 定时任务 | automation `5033aa7a-5ae2-42c8-9f54-409a54f4dd1b`「课纲与评价同步到课程检索应用」，每周日 23:59 |

## 2. 当前版本快照（2027-01-02，v1.6.2 已上线）

| 资源 | 缓存版本参数 |
|---|---|
| `app/app.js` | `app.js?v=27` |
| `app/style3.css` | `style3.css?v=21` |
| `app/search.js` | `search.js?v=18` |
| `app/reviews.js` | `reviews.js?v=16` |
| `app/admin.js` | `admin.js?v=25` |

- 技能 `course-hub-dev` 版本：`1.0.0`
- 课程数：46 门（`app/data.json`，`meta.generated=2026-12-31`）
- 测试基线：`node tests/search_regression.js` = 51 条全过；`python tests/test_data.py` = 38 条全过

## 3. 文件地图（`app/`）

| 文件 | 作用 |
|---|---|
| `index.html` | 首页；顶部导航、搜索区、课程列表/表格、课程评价（登录墙）、独立区块 `#gallerySec` 课堂实拍、`#profileIntro` 讲师介绍、合作方式、页脚；末尾依次引 `reviews.js` → `app.js` |
| `app.js` | 主逻辑：检索、渲染、抽屉、登录/额度、评价、评分、个人介绍 `renderProfileBlock()`、实拍 `renderGallery()` / `GALLERY`、开关 `applyFlags()` / `applyGates()`、隐私弹窗、下载大纲 `downloadOutline()` |
| `search.js` | 纯前端检索：bigram + 同义词 + 分层权重 + IDF，阈值 0.16；返回数组带 `above` / `weak` |
| `style.css` | 基础 + `:root` 设计 Token；全局 `[hidden]{display:none!important}` |
| `style2.css` / `style3.css` | 追加层；`style3.css` 放较新组件（评价、个人介绍、实拍、评分、隐私等） |
| `admin.html` / `admin.js` | 后台：概览、用户管理、课程管理、入口/开关、审计、个人介绍、课程热度 |
| `data.json` / `data.js` | 课程数据（46 门，字段见 §5） |
| `reviews.js` | 问卷汇总生成的评价数据（`window.REVIEW_DATA`）；每次同步会改 `reviews.js?v=` |
| `audit_data.js` | 审计数据 |
| `cloud-config.js` | 云服务配置 |
| `img/lecturer-1.jpg` `lecturer-2.jpg` | 讲师形象照（640 宽） |
| `img/field/field-01..07.jpg` | 课堂实拍（960 宽） |

## 4. 云数据库（public schema，共 11 表）

| 表 | 用途 | 读/写 |
|---|---|---|
| `feature_flags` | 前台功能开关，列：`key, visible(bool), label, updated_at` | 前台全读；后台 update |
| `app_config` | 键值配置：`search_quota`（每日检索额度）、`profile_intro`（个人介绍） | 前台读；后台 upsert |
| `course_overrides` | 后台改课/隐藏：`course_no, hidden, patch` | 前台读；后台写 |
| `course_ratings` | 单课评分：`owner_id, course_no, stars(1-5), comment(≤200)`，唯一 `(owner_id, course_no)` | 本人/admin 可读；只经 RPC 写 |
| `favorites` | 收藏：`owner_id, course_no` | 本人 |
| `events` | 前台埋点（见 §6） | anon 写；admin 读 |
| `leads` | 需求线索 | 经 RPC |
| `search_usage` | 检索额度流水 | 经 RPC |
| `user_profiles` | 登录用户资料 / 封禁 / bonus | admin 读；`touch_profile` 写 |
| `app_admins` | 管理员名单 | — |
| `app_secrets` | 管理员验证码等 | 仅 SECURITY DEFINER |

### 现有 SECURITY DEFINER RPC

`claim_admin`、`is_admin`、`get_quota`、`consume_search`、`submit_lead`、`submit_rating(p_course_no,p_stars,p_comment)`、`touch_profile`、`set_admin_passcode(p_old,p_new)`、`admin_user_list`、`admin_user_action`。

`submit_rating` 返回：`ok` / `already_rated` / `login_required` / `bad_stars` / `bad_course`。

## 5. 课程数据字段（`data.json` → `courses[]`）

`id, no, title, subtitle, tag, domain, industries[], roles[], pitch, keywords[], queries[], audience, time_text, method, background[], benefits[], variants, durs[], _search`

对外 API 只给目录级：`no, title, subtitle, domain, durs, industries, roles, tag, keywords, pitch`。

## 6. 埋点事件（`events.kind`）

`view`、`click`（`target`: search_btn / open_demand / contact_course / contact_svc / fav / unfav / outline_download / view_card / view_table / quota_blocked / open_login / open_account / login_success）、`search_anon`、`search_result`（`{q, hits[], weak}`，仅后台热度）、`course_view`、`lead_submit`。

后台热度口径：`hit`=search_result；`view`=course_view；`ask`=click.contact_course；`demand`=lead；`fav`；`dn`=outline_download；`rn/rs`=评分。按 view 降序，**不做人为加权**。

## 7. `feature_flags` 当前清单（2027-01-02）

| key | label | 当前 visible |
|---|---|---|
| `authwall_contact` | 联系方式仅登录可见 | true |
| `authwall_demand` | 提需求仅登录可见 | true |
| `authwall_reviews` | 课程评价仅登录可见 | true |
| `demand_form` | 需求登记入口 | true |
| `favorites` | 收藏功能 | true |
| `field_gallery` | 课堂实拍（首页公开显示） | true |
| `lead_cta` | 顶部联系按钮 | true |
| `outline_download` | 允许下载原始大纲（Word） | false |
| `outline_view` | 课程详情展示完整大纲 | true |
| `quota_panel` | 检索余额显示 | true |
| `services` | 合作方式区（内训/咨询/陪跑） | true |

代码约定：门禁类 `flags[k] !== false` 默认开；显式开关类用 `=== true`（如 `outline_download`）。

## 8. 关键脚本（`_work/` 与 `tests/`）

| 脚本 | 用途 |
|---|---|
| `tests/search_regression.js` | 检索回归 51 条（含防回退断言） |
| `tests/test_data.py` | 数据完整性 38 条 |
| `_work/frontqa_build.py` | 生成桩页 `_work/frontqa2`（stub 云 SDK）；env `QA_OUT` 指定输出目录、`QA_NOGALLERY=1` 让 `field_gallery=false` |
| `_work/shot2.py` | 无头截图（轮询等 PNG） |
| `_work/sync_reviews.py` | 重生成 `app/reviews.js` 并把 `reviews.js?v=` 加 1 |
| `_work/make_reviews.py` | 从问卷结果汇总评价数据（路径可用 `REVIEW_SRC` 指定） |
| `_work/build_api_demo.js` | 生成 `API返回示例-可视化.html`（读 data.json + search.js 实跑） |

本地预览：在 `_work` 下 `python -m http.server 8768 --bind 127.0.0.1`，访问 `http://127.0.0.1:8768/frontqa2/index.html`。

## 9. 云库操作速查（工具：`mcp__genie-baas__workbuddy_cloudservice_db_exec_sql`）

- `applicationId` 固定 `wbapp_RiIv1pb5R6OJyN6s4M8Sv5`；`mode`: read / write / migrate。
- 一次只传一条 SQL；含中文或单引号用 `sqlBase64`；也可用 `parameters`。
- `revoke public/anon` 与 `grant authenticated` 分两次执行。
- `DELETE` 必须带 `WHERE`。

## 10. 状态快照备注

- `app_config.profile_intro`：`public=false`（首页讲师介绍默认隐藏，张博士自己在后台勾）；`photo=img/lecturer-1.jpg`。
- 课堂实拍已公开可见（不跟评价登录墙）；`field-04` 含主办单位横幅、`field-02/03` 有「深圳出版」场地标识 —— 张博士尚未决定是否换图。
- `outline_download` 保持关；确认用生成的 .doc，不用原始 Word。
- 对外 API **尚未开发**（只有规划与样张）。
