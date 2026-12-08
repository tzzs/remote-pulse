# 贡献指南

[English](CONTRIBUTING.md) | **简体中文**

本地构建与运行请见 README 的 [开发](README.zh-CN.md#开发) 一节。

## CI / 发布

workflow 都在 [`.github/workflows/`](.github/workflows/) 下——`ci.yml`、`pr-cleanup.yml`、`release-please.yml`、`publish.yml`。每个 workflow 做什么、什么时候触发,以 YAML 为准;每个 PR 还会自动收到一条评论,里面是安装该 PR 测试版本的一行命令。

提交信息必须遵循 [Conventional Commits](https://www.conventionalcommits.org/)——release-please 靠它决定版本号和 `CHANGELOG.md`。PR 标题由 CI 检查。

## 一次性仓库配置(Secrets)

自动发布需要三个仓库 secret:

- `VSCE_PAT` —— Azure DevOps PAT,勾选 **Marketplace (Manage)** 权限。Marketplace 上的 publisher id 必须与 `package.json` 的 `"publisher"`(`tanzz`)一致。
- `OVSX_PAT` —— [open-vsx.org](https://open-vsx.org)(Eclipse 账号)的 token,并认领与 publisher id 同名的 namespace。
- `RELEASE_PLEASE_TOKEN` —— 勾选 `Contents: write` + `Pull requests: write` 的 PAT。用默认 `GITHUB_TOKEN` 建出来的 Release 触发不了另一个 workflow(GitHub 的防循环规则),所以 release-please 需要自己的 token,它建出的 Release 才能走到 `publish.yml`。

在自己终端执行,不要把 token 贴进聊天:

```bash
gh secret set VSCE_PAT --repo tzzs/remote-pulse
gh secret set OVSX_PAT --repo tzzs/remote-pulse
gh secret set RELEASE_PLEASE_TOKEN --repo tzzs/remote-pulse
```

配置完成之前:`publish.yml` 仍会编译、测试、打包并把 `.vsix` 传到 Release,只在 Marketplace / Open VSX 发布这两步失败;没有 `RELEASE_PLEASE_TOKEN` 时,release-please 自己开的 PR 和 Release 完全不会触发 `publish.yml`。这两种都属于准备完成前的预期行为。
