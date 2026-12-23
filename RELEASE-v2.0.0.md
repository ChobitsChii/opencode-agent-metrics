# Chii Agent Metrics 2.0.0

> **Independent fork of OpenCode Agent Metrics.** This project is maintained separately by ChobitsChii and is not an official release of the original project.

Chii Agent Metrics 2.0.0 migrates the Desktop interface from the legacy Electron GUI bundle to OpenCode's Psychoscript GUI plugin format. The existing duration, generation-speed and cache pills, detailed metrics, and English/German/Chinese translations are retained.

## Highlights

- Native Psychoscript GUI for OpenCode Desktop 2.6.4 (GUI contract 1.15).
- Correct model display from OpenCode `Model.Ref` values.
- More accurate live generation speed using streaming end time when available.
- Improved history reconciliation, compaction recovery, parallel SubAgent runtime aggregation and paginated SubAgent discovery.
- Higher-contrast detail menus using theme-aware semantic colors; more concise German labels.
- Anonymized English and German dark-theme screenshots of the pills and three detail menus are included in both READMEs.
- No extra privileged GUI capabilities. Original MIT license and Lynn Guo copyright notice retained.

## Compatibility and validation

- Native Desktop acceptance confirmed on OpenCode 2.6.4: all three pills and detail menus rendered, and German translations worked.
- Automated GUI/metrics tests and TypeScript checks passed during implementation; targeted menu tests cover the final presentation-only changes.
- GitHub Actions publishing workflows are disabled. This release is distributed from the GitHub fork only; npm publication is not included.
- `npm audit --omit=dev` reports 15 moderate and one high advisory in the `@opencode/plugin@2.6.4` install tree. The plugin archive does not bundle dependencies, and the affected npm/install APIs are not called by the plugin's metrics/GUI runtime. OpenCode still resolves dependencies on GitHub installation, so this remains an install-time host advisory for release reviewers.

## Install

After publication is approved, install from the fork:

```sh
opencode plugin add 'github:ChobitsChii/opencode-agent-metrics#v2.0.0'
```

For reproducible installs, substitute the full commit SHA for the tag. Do not install the original `opencode-agent-metrics` plugin alongside this fork.

## Credits and license

Based on [OpenCode Agent Metrics by Lynn Guo](https://github.com/LynnGuo666/opencode-agent-metrics). The GUI localization builds on Jennifer Graßl / ChobitsChii's upstream PR #1; the Psychoscript migration acknowledges ZouHuaixin's upstream PR #4.

MIT License; see [`LICENSE`](./LICENSE). No npm package is published.
