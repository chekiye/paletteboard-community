# AGENTS

## 发布

当我说「验收通过，推到GitHub上」「推到 GitHub」「发布」「上线」「推」中的任意一句时，一律视为发布指令：

- 直接执行 `scripts/release.ps1`（不带参数；脚本自动把 package.json 当前版本第三位 +1）
- 只执行脚本；不要重新分析发布流程，不要手工执行 git / gh / docker / scp，不要手工补步骤
- 脚本失败就停止，把 release/logs/ 最新的日志发我
- 在我明确说这些话之前，不要 commit、push、打 tag、抬版本号、发 Release

普通 WIP 推送不算发布；只有我明确说「只 push」才只 push。

## 多对话与多人协作

主题、跨模块大改与任何续作任务，先以 GitHub 主仓的 `main`、开放 PR 和远端分支为准，不以 NAS 构建目录、工作区旧副本或记忆判断最新状态。

- 动工前读 `docs/DEVELOPMENT-DISCIPLINE.md`；主题系统另读 `docs/THEME-SYSTEM.md`。
- 一项任务独占一条分支；共享底座与业务场景分 PR，未经协调不得同时修改他人的任务分支或覆盖远端提交。
- 同项目新对话不自动继承旧对话全文。开工先核对远端 SHA、PR、改动范围和用户验收；续作交接写明基线、分支、实际测试、已通过项、未完成项和禁止操作。
