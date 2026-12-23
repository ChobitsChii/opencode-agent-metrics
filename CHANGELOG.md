# Changelog

This project follows Semantic Versioning. Changelog entries describe this fork; they do not imply an upstream release.

## [2.0.0] — Prepared, not released

- **2.0.0 is prepared locally only.** No tag, npm package, GitHub release or public push has been created.
- Native Desktop acceptance was confirmed by the maintainer on OpenCode 2.6.4, including all three pills, detail menus and German translations.
- Migrate the desktop GUI from the unsupported legacy Electron `.cjs` bundle to Psychoscript `plugin.toml` contract 1.15.
- Preserve the duration, speed and cache pills, all original detail rows, three locale catalogs, history loading, SubAgent aggregation and compaction accounting.
- Add last-used model display from the actual OpenCode `Model.Ref` shape.
- Fix live speed calculation to use the last streamed time where available, excluding later tool/step completion time.
- Reconcile full history with live completion records, invalidate stale history exports after compaction and page through child-session results.
- Restore GUI behavioral coverage with a host mock and remove inactive Actions workflows pending an independently approved release process.
- Retain the original MIT license and Lynn Guo's copyright notice; document contributions from the upstream localization PR and the initial Psychoscript migration PR.
- Dependency audit (`npm audit --omit=dev`) reports 15 moderate and one high transitive advisory in the pinned `@opencode/plugin@2.6.4` install tree. The dry-run archive contains no bundled dependencies; source tracing places the affected APIs in host npm/install tooling, not this plugin's metrics/GUI execution path. Install-time exposure remains and no broad automated dependency update was applied.
- Improve detail-menu contrast with semantic Psychoscript theme tokens and shorten German labels without changing metrics calculations.
- Add anonymized WebP screenshots of English and German pills and menus in dark theme; strip screenshot metadata and remove the model identifier and surrounding conversation.

## Original project baseline

The fork started from upstream `1.0.1` plus the unmerged localization commit `cd2cfd7`. The original project and release history remain available at [LynnGuo666/opencode-agent-metrics](https://github.com/LynnGuo666/opencode-agent-metrics).
