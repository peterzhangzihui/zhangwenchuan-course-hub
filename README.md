# 张闻川博士 · 课程大纲库（课纲检索应用）

一句话：让学员/顾问用自然语言找到最合适的课，看完整大纲判断适不适合，再找张博士要完整课纲。

- 线上：https://zhangwenchuan-course-hub.app.workbuddy.host/?sharecode=CY2IHVJ6FJ
- 离线：双击 `app/index.html`（无需服务器、无需联网）
- 详细交付说明见 `交付说明.md`

## 目录

| 路径 | 作用 |
|---|---|
| `app/` | 静态站点（`index.html` `style.css` `app.js` `search.js` `data.js` `data.json`） |
| `admin/add_course.py` | 管理员工具：`list` / `add <docx>` / `remove <no>` |
| `tests/test_data.py` | 数据完整性 + 脱敏测试（Python 标准库） |
| `tests/search_regression.js` | 检索回归 + 边界 + 性能测试（Node） |
| `_work/` | 构建脚本与中间产物（重建数据用到，不对外） |

## 常用命令（在 `课纲检索应用` 目录下）

```bash
# 数据门禁（每次改数据后都要跑）
python tests/test_data.py
node   tests/search_regression.js

# 管理员：增 / 删 / 列表
python admin/add_course.py add "D:\路径\新课纲-对外.docx" [--domain 领域] [--industry 行业] [--roles 角色] [--tag 版型]
python admin/add_course.py remove 59
python admin/add_course.py list

# 源目录体检 / 增量同步（只扫 *-课件-* 目录，排除 宣传资料/需求收集/其他老师）
python admin/sync.py            # 只体检
python admin/sync.py --apply    # 体检 + 新文件自动入库

# 全量重建（以 *-课件-* 目录下的「对外」docx 为唯一来源，当前口径 46 门）
python _work/rebuild46.py
```

> 口径：只读 `D:\Users\Neo\AI创业OPC\华师\*-课件-*\` 下文件名含「对外」的 docx；
> `宣传资料` 仅作人工参考资料，不作为课纲库来源；忽略 `~$` 临时锁文件。
> 同名跨目录重复按 MD5 判定，只留一份。

> `_work/*.py` 依赖 `python-docx`（仅重建时用；脚本里用 `PYTHONPATH` 指向 WorkBuddy 自带环境）。
> `admin/add_course.py` 与 `tests/` 为纯标准库，任何 Python 3.8+ 可直接跑。

## 发布 / 更新

- 首次已发布，链接见上。
- 更新内容后：让 WorkBuddy 执行「重新发布课程大纲库」即可，链接不变、内容覆盖。
- 发布目录：`D:\Users\Neo\WorkBuddy\AI课件\课纲检索应用\app`

## 数据约定

- `app/data.json` 是唯一数据源；`app/data.js` 由 `_work/gen_js.py` 或 `admin/add_course.py` 从它生成，二者必须一致（`tests/test_data.py` 会校验）。
- 每门课的结构：`title / subtitle / tag / domain / industries / roles / pitch / keywords / queries / audience / time_text / method / background / benefits / variants[{dur, dur_label, outline[[层级, 文本]]}]`。
- 大纲层级：`0` 讲/模块/天，`1` 一、二、，`2` 1. /（一），`3` 1）/（1），`4` 正文要点。
- 脱敏词表在 `_work/build_data.py` 的 `DESENS`；重新全量构建时会自动替换，新增敏感词加到该列表即可。
