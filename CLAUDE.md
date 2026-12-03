# Rokidgym：工程约定

> 根目录的 `AGENTS.md` 是 Rokid AIUI 智能体的人设文件（身份、能力、权限），由 AIUI Studio 读取。不要往里面写工程流程，工程配置放这个文件和 `docs/agents/`。

## Agent skills

### Issue tracker

本地 Markdown：规格和票是 `.scratch/<feature>/` 下的文件，一票一文件。See `docs/agents/issue-tracker.md`.

### Triage labels

默认五个标签，标签名即角色名。See `docs/agents/triage-labels.md`.

### Domain docs

single-context：根目录 `GLOSSARY.md` 加 `docs/adr/`。See `docs/agents/domain.md`.

## 编码规范

See `CODING_STANDARDS.md`. `/code-review` 的 Standards 轴以它为准。
