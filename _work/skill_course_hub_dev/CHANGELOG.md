# 变更记录

## v1.1.0（2027-01-02）

- 张博士要求：技能与专家的醒目位置及内部营销位统一加署名「张闻川」。
- SKILL.md 标题改「张闻川课程库 · 迭代开发规范」，头部加讲师署名引用块；description 加「张闻川」；铁律 6 加对外署名口径。
- facts 标题、交付说明模板署名同步；专家 plugin.json / agent md / README 同步加署名。

## v1.0.0（2027-01-02）

- 首版：把课纲检索应用 v1.0→v1.6.2 的迭代流程、铁律、防错清单、交付说明模板沉淀为技能。
- 事实层并入技能 `references/course-hub-facts.md`（与专家、技能两层结构对齐 WorkBuddy 的「专家 / 技能」）。
- 脚本：`shot.py`（无头截图轮询落盘）、`verify_online.py`（带 sharecode 会话核验线上资源与关键字）、`bump_asset.py`（升缓存版本号）、`check_cache.py` / `selfcheck.py`（自检与面板同步）。
- 失败样本库 10 条入 SKILL.md。
