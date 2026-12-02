# Civitas Economica 学生实验室

第一次使用时，从学习首页打开「第一次使用指南」，点「开始我的第一课」，跟着买家 B01 给一本二手书报价。已有这堂课的进度时，可以点「继续我的第一课」接着做。[打开互动指南](http://127.0.0.1:8776/classroom/?view=guide) · [下载两页 A4 学生手册](frontend/public/guides/first-lesson.pdf) · [离线文字版](docs/student-first-lesson.md)

进入课堂后，你会替一个人作决定，再猜接下来会发生什么。拿不准时可以选「还不确定」。点「单步前进」看一笔交易、一次搬家或一笔提款怎样发生，再看看其他人有没有跟着行动。中途离开时，用同一浏览器点「继续上次学习」。实验解释写到一半会自动存成草稿，点「保存解释」后可以换一组数据做本课独立练习。

启动下方本地服务后，从首页「进入渐进课堂」打开[十二课课程地图](http://127.0.0.1:8776/classroom/)。例如，进入[硅谷银行挤兑](http://127.0.0.1:8776/classroom/?lesson=svb_run)，代替模型企业 D01 决定何时为发薪申请提款。接着回查一笔实际支付，对照全行的待付金额、现金和权益，再试验开局多持有现金会怎样。每课均可在本机完成，对照后可将引用的事件和自己的解释一起导出。

学生实验室开放十二门基础课。课程包括双向拍卖、居住隔离、硅谷银行挤兑、信息级联、公共品博弈、公地治理、柠檬市场、学校匹配、啤酒游戏、碳配额市场、闪电崩盘和 GameStop。每课支持七阶段学习、本地规则运行、至少两组配对对照、事件追踪与学习笔记。每课包含一条独立可运行的边界实验，双向拍卖另提供预计算回放。

## 本机启动

当前工作区可直接运行以下命令。独立交付包含预构建前端，首次使用时先安装锁定的 Python 依赖。

```sh
.venv/bin/python -m uvicorn services.simulation.api:app --host 127.0.0.1 --port 8776
```

用浏览器打开 [学习首页](http://127.0.0.1:8776/)。可直接进入[新版双向拍卖](http://127.0.0.1:8776/learn/double_auction)、[SVB 挤兑](http://127.0.0.1:8776/learn/svb_run)或[居住隔离](http://127.0.0.1:8776/learn/schelling_segregation)，在[案例库](http://127.0.0.1:8776/cases)选择其他课程，在[实验笔记](http://127.0.0.1:8776/notes)查看新旧记录、导出或恢复新版 JSON。原版双向拍卖仍可通过[旧课堂入口](http://127.0.0.1:8776/?case=double_auction)打开。

升级后如已有服务在运行，请用原服务的环境配置、端口和数据库路径重启。浏览器按来源存储课堂草稿，同一主机名和端口才能读到原有本地进度。

## 首次安装

进入解压后的目录。依赖未缓存时，首次安装需要连接依赖源。使用 Python 3.12。

```sh
uv venv --python 3.12 .venv
uv pip sync --python .venv/bin/python requirements-edu.lock
```

从源码检出或修改课堂后，使用 Node 22.18 或更新版本，先构建渐进课堂，再构建学生端。第二次构建会把课程地图与十二个实验装入同一个本地服务。独立交付包已包含网页，可直接运行上方启动命令。

```sh
npm --prefix frontend ci
npm --prefix frontend run build
npm --prefix student-web ci
npm --prefix student-web run build
```

安装并构建之后，学习仅需浏览器和本地 Python 服务。服务使用 `.civitas-edu/runs.sqlite3` 保存运行，可用 `CIVITAS_EDU_DB` 指定其他路径。浏览器本地保存学习笔记。跨浏览器恢复需要原始笔记 JSON 和原数据库。可在笔记页和实验工作台分别导出学习记录和完整运行。工作台的事件链接可在同一服务恢复观测时点。对照页的同步观察点以课程的期次、轮次或阶段为准。

## 参数对照

[参数对照](http://127.0.0.1:8776/compare)开放十二门课的有界模型参数，使用同一行动和种子生成配对运行。Schelling 可比较两种初态，啤酒游戏可预提交逐周订单，公共品可预提交逐轮贡献。同步观察点可查看两组主体和原事件。可以追加四个连续种子并导出全部运行。

## 高级实验与学习助手

在本机首页打开「配置模型 API」，选择供应商，粘贴密钥并应用。OpenAI、DeepSeek、Claude、Gemini、通义千问（阿里云北京）、Kimi（国际平台）、智谱 GLM 和 Grok 各提供一个实验模型。Kimi 和 GLM 使用你填写的费率估算费用，实际金额以供应商账单为准。阿里云北京的工作空间专属密钥需要填写工作空间 ID。

四门课可进入单角色高级实验和[多角色模型实验](http://127.0.0.1:8776/experiments/multi-role)。应用配置时只在本机服务内存中保存密钥。确认启动后，供应商才收到该角色的仿真观测和允许的动作。多角色页面可设置本次运行限额，留空时使用服务端限额。密钥可以在首页清除，服务重启后需要重新输入。原有的服务端环境变量仍可用于配置模型实验，详见[开发指南](docs/developer-guide.md)。

十二门课的规则实验与学习记录继续在本机使用。多角色页的「运行规则参考」也可离线运行。

离线学习助手从课程和已揭示的运行证据提供分层提示。在线排序是独立的可选功能，未配置或失败时仍给出离线解释。多角色模型的本轮证据来自本地规则与受控供应商。四课原版的单角色真实回执见 [WP08 验收](docs/audit/wp08-verification.md)。
## 重跑验收

```sh
uv pip sync --python .venv/bin/python requirements-edu-dev.lock
.venv/bin/python -m scripts.generate_auction_presets --check
.venv/bin/python -m scripts.check_lesson_catalog --milestone m3
.venv/bin/python -m scripts.case_seed_matrix
.venv/bin/python -m scripts.check_boundaries
.venv/bin/python -m scripts.check_course_provenance
.venv/bin/python -m pytest -q tests/contracts tests/mechanisms tests/e2e
```

来源原文定位、教学资产版本和再分发范围见[来源与数据资产核验](docs/audit/source-asset-verification.md)。E2E 默认使用本机 Google Chrome 和独立数据库。Linux Chromium 的复跑方式见[开发指南](docs/developer-guide.md)。完整仓库可用 `.venv/bin/python -m scripts.audit_education_baseline` 复跑 WP00，旧应用使用自身依赖并通过 `streamlit run app.py` 启动。操作与证据见[用户指南](docs/user-guide.md)、[开发指南](docs/developer-guide.md)和[升级验收](docs/upgrade/acceptance.md)。

## 教育升级 1.1 候选版

案例详情展示学习目标。十二课保留原运行方式，在解释和笔记阶段加入自编练习、题目反馈及迁移任务。作答存在此浏览器的 IndexedDB。可从实验笔记导出作答记录，课堂的运行引用依赖原 SQLite 数据库。

复习、概念、跨课任务和教学活动页均可在本机打开。教学展示使用独立档案。参数对照中的实验计划会在运行前保存，结果处可把同一观察点的两组运行带回课堂解释卡。解释卡的结构检查和事件引用核对各有状态。

发布前运行 `python -m scripts.check_learning_packages`。1.1.0-rc.3 的实测与已知边界见[本地候选验收](docs/education-upgrade/release-acceptance.md)。

## Emergence Studio 候选版

启动本机服务后，从首页的「从微观到宏观」进入十二课机制索引。新手可以从居住隔离开始，保留入场预测，沿 A001 的动作、受影响邻居和两项全图指标追踪一次真实搬迁。图表的数据表支持键盘反查。完成基准回放后可用相同种子和阈值重跑另一种初态，引用两侧记录并导出解释卡。

硅谷银行、信息级联、双向拍卖、公共物品和啤酒游戏也提供机制证据或双向回查。解释卡记录引用用途及是否使用结构提示，浏览器原有作答、笔记及归档保持可恢复。课程与解释均可在本机运行。查看[专项进度](docs/emergence/progress.md)与[验收说明](docs/emergence/09_acceptance.md)。

原事件页和完整运行导出用于本机复盘。课堂证据按选定时点读取。单机实验室适合观察和学习，可用的账号隔离与考试安全需要另行部署设计。
