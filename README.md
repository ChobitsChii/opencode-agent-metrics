> **Independent fork:** [ChobitsChii/opencode-agent-metrics](https://github.com/ChobitsChii/opencode-agent-metrics) is maintained independently as **Chii Agent Metrics**. It is based on [OpenCode Agent Metrics](https://github.com/LynnGuo666/opencode-agent-metrics) by [Lynn Guo](https://github.com/LynnGuo666), under the original [MIT License](./LICENSE).
>
> [English](./README.md) · [Deutsch](./README.de.md)

# Chii Agent Metrics

A compact session-observability HUD for OpenCode Desktop. Three composer pills keep duration, generation speed, and cache metrics visible while preserving detailed token and agent metrics in their menus.

## Status and compatibility

- Independent fork. No affiliation with or automatic release from the original project.
- Version **2.0.0** is released on GitHub as [`v2.0.0`](https://github.com/ChobitsChii/opencode-agent-metrics/releases/tag/v2.0.0). Native Desktop acceptance passed on OpenCode 2.6.4. No npm package is published.
- Targets OpenCode Desktop **2.6.4** and Psychoscript GUI contract **1.15**. Other versions are not yet part of the tested compatibility matrix.
- The MIT license and Lynn Guo's original copyright notice are retained. The GUI migration is based in part on the first implementation in [ZouHuaixin's upstream PR #4](https://github.com/LynnGuo666/opencode-agent-metrics/pull/4/commits/6b4e7d26ec79c7080c5b6fc7dacec76413a4b677); see [CHANGELOG.md](./CHANGELOG.md).

## Install from GitHub

The supported distribution path is the public GitHub repository. Install the released version:

```sh
opencode plugin add 'github:ChobitsChii/opencode-agent-metrics#v2.0.0'
```

For reproducible installs, replace `main` with a reviewed full commit SHA. A branch reference can move as the fork is updated; a full SHA is pinned. OpenCode installs the plugin through its normal plugin command. Do not install the original `opencode-agent-metrics` package alongside this fork.

To update a Git branch installation, use `opencode plugin update` and verify the installed revision before relying on new metrics. If an update fails, pin or reinstall a previously tested revision. To remove it, use the plugin management command supported by your OpenCode version or remove its entry from the global `plugins` configuration and the corresponding installed package.

The repository is also usable as a local plugin directory. Clone/check out the desired commit and use OpenCode's normal Git/local-plugin installer to add it. The plugin also declares a Psychoscript GUI window, so do not assume the CLI plugin loader by itself mounts the Desktop pills.

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "/absolute/path/to/opencode-agent-metrics"
  ]
}
```

Merge the path into the existing `plugins` array; do not replace unrelated configuration. Do not add a separate npm package entry for the same plugin.

## What it shows

Three pills appear above the composer:

- **Duration:** latest model used, current turn, total session, main agent, SubAgents and compactions.
- **Speed:** cumulative and current-turn output plus reasoning tokens per streaming second; a `~` marks a guarded live estimate.
- **Cache:** hit rate, reads, writes, fresh and total input, miss rate, read share, average input per call and model-call count.

Menus retain the existing token breakdowns: generated, output, reasoning, input and cache token counts. Counts use compact `K`/`M`/`B` formatting. The last-used model is read from assistant-message history or a live `session.step.started` model reference. It is informational and does not change model selection.

English, German and Chinese translations follow OpenCode's interface language. Other locales use English fallback. The host controls pill placement, theme and menu presentation. Existing CSS animation styling was not carried over to the native Psychoscript renderer.

### Screenshots

These anonymized OpenCode Desktop captures show the dark theme. The plugin uses semantic theme tokens, so its menus also adapt to the host's light theme. The example model identifier and surrounding conversation were removed from the screenshots.

![Duration, speed and cache pills in English (dark theme)](docs/screenshots/en-dark-pills.webp)

| Duration | Speed | Cache |
| --- | --- | --- |
| ![English duration menu, dark theme](docs/screenshots/en-dark-duration.webp) | ![English speed menu, dark theme](docs/screenshots/en-dark-speed.webp) | ![English cache menu, dark theme](docs/screenshots/en-dark-cache.webp) |

## Metric definitions and limits

- **Duration:** sum of completed main-agent and SubAgent execution time, plus active execution time. Overlapping agents are added, so this is accumulated agent time and can exceed wall-clock time.
- **Generation speed:** `(output + reasoning tokens) / streamed milliseconds`. The live estimate is hidden until it has at least 200 estimated tokens and 500 ms of sample time. If no stream-end timing is available, the step end can include post-generation work; historical timing uses message timestamps.
- **Cache hit rate:** `cache.read / (input + cache.read + cache.write)`. It is undefined when the denominator is zero.
- **Total tokens:** `input + output + reasoning + cache.read + cache.write`.
- Completed compaction usage contributes to token/cost totals and call counts but not to streaming speed.
- Historical duration is estimated from message timestamps. The plugin reloads sanitized server-side session history to recover messages omitted from the active context, including history around compaction.
- SubAgent family discovery is bounded to prevent unbounded work. Network/server errors or a very large family can result in incomplete totals; check logs if the SubAgent count looks incomplete.

The plugin reads session metadata and sanitized message history through OpenCode's existing server services. It does not declare network, process, filesystem-write, or other privileged capabilities. It does not display prompts or message text.

## Configuration

There are no plugin-specific settings. Keep the existing global plugin entry and let OpenCode choose language and theme. The plugin adds no keybindings, settings page, commands or separate service.

## Development

Requires Node.js 22.6 or newer and npm.

```sh
npm ci
npm run typecheck
npm test
npm pack --dry-run --ignore-scripts --json
```

`npm run build` compiles the metric reducer from `src/metrics.ts` to `gui/metrics.js`, then type-checks the Psychoscript window module against the OpenCode 2.6.4 GUI types. Commit generated `gui/metrics.js`; a direct Git install must not depend on a lifecycle build. Tests execute the real GUI module in a host mock and cover the pill menus, historical and live metrics, model references, locales, SubAgents, compaction, error states and history behavior.

There is no active GitHub Actions workflow. Version 2.0.0 is published on GitHub only; npm publication under `@chobitschii/opencode-agent-metrics` is not part of this release.

The pinned `@opencode/plugin@2.6.4` install tree currently reports 15 moderate and one high transitive advisory in `npm audit --omit=dev`. The package dry run contains 16 project files and no bundled dependencies, `node_modules`, or lockfile; it does declare `@opencode/plugin` as a runtime dependency, so OpenCode resolves its dependency tree when installing the GitHub plugin. Source tracing found the affected `glob`/`minimatch` and `tar` paths under the host package's npm/install tooling, not called by this plugin's metrics or GUI execution paths. This narrows plugin-runtime exposure but does not clear the host/install-time advisories; reassess before distribution.

## Troubleshooting

1. Confirm OpenCode Desktop is on a tested version and the fork is the only installed Agent Metrics plugin.
2. Check that the plugin is enabled in Desktop's plugin settings and inspect OpenCode's local logs for a manifest, export, module or server error.
3. If pills are absent, open a session with assistant usage and allow history loading to finish. Empty sessions have no metrics to show.
4. If the model reads `—`, check for `model` references in the sanitized assistant history and for `session.step.started` events. Model selection itself is not modified.
5. If SubAgent or cache totals are incomplete, check server reachability and history-load logs. No database editing or cache deletion is required.
6. After a local code change, use Desktop's plugin reload in a safe test session. Do not restart a shared OpenCode service while other sessions depend on it.

Native Desktop acceptance was confirmed on OpenCode 2.6.4: the plugin was recognized and enabled, all three pills and their detail menus rendered, and German translations worked. The screenshots above are cropped and metadata-stripped; the model identifier and surrounding conversation were removed.

## Credits and license

Original project: [Lynn Guo — OpenCode Agent Metrics](https://github.com/LynnGuo666/opencode-agent-metrics). German and English GUI localization in upstream PR #1 was contributed by [Jennifer Graßl / ChobitsChii](https://github.com/ChobitsChii). The Psychoscript port acknowledges the work in upstream PR #4 by [ZouHuaixin](https://github.com/zouhhx).

MIT License; see [LICENSE](./LICENSE). The fork retains the original copyright notice and identifies the fork's additional copyright.
