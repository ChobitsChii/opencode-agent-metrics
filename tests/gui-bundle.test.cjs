const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const test = require("node:test")
const vm = require("node:vm")

const root = path.join(__dirname, "..")

function loadWindowPlugin() {
  const pills = []
  const events = []
  const module = { exports: {} }
  const plugin = { defineWindow: (setup) => setup }
  vm.runInNewContext(fs.readFileSync(path.join(root, "gui/init.js"), "utf8"), {
    module,
    exports: module.exports,
    task: { delay: () => 1, cancel() {}, spawn() {} },
    require(name) {
      if (name === "@opencode/plugin") return plugin
      if (name === "@opencode/ui") return { box() {}, row() {}, text() {}, icon() {}, col() {} }
      if (name === "./metrics") {
        const metricsModule = { exports: {} }
        vm.runInNewContext(fs.readFileSync(path.join(root, "gui/metrics.js"), "utf8"), {
          module: metricsModule,
          exports: metricsModule.exports,
        })
        return metricsModule.exports
      }
      throw new Error(`Unexpected require: ${name}`)
    },
  })

  const setup = module.exports
  setup({
    GetService(name) {
      if (name === "Sessions") return { Get: () => undefined }
      if (name === "Server") {
        return { OnEvent(type) { events.push(type); return { Connect() {} } } }
      }
      if (name === "System") return { Now: () => 1 }
      if (name === "I18n") return { T: (key) => key }
      throw new Error(`Unexpected service: ${name}`)
    },
    CreateSignal() { return { Fire() {}, Version: () => 0 } },
    Disposing: { Connect() {} },
    AddComposerPill(pill) { pills.push(pill) },
  })
  return { pills, events }
}

test("Psychoscript manifest is the package GUI entry and preserves the desktop contract", () => {
  const manifest = fs.readFileSync(path.join(root, "gui/plugin.toml"), "utf8")
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"))
  assert.match(manifest, /contract = "1\.15"/)
  assert.equal(pkg.exports["./gui-experimental"], "./gui/plugin.toml")
  assert.ok(pkg.files.includes("gui"))
  assert.ok(!pkg.files.includes("gui-experimental.cjs"))
})

test("Psychoscript window registers all three metrics pills and event subscriptions", () => {
  const { pills, events } = loadWindowPlugin()
  assert.deepEqual(pills.map((pill) => pill.id), ["duration", "speed", "cache"])
  assert.ok(events.includes("session.step.ended"))
  assert.ok(events.includes("session.compaction.ended"))
  assert.ok(pills.every((pill) => typeof pill.show === "function" && typeof pill.renderMenu === "function"))
})

test("all three locale catalogs cover the UI translation keys", () => {
  const catalogs = ["en", "de", "zh"].map((lang) =>
    JSON.parse(fs.readFileSync(path.join(root, `gui/locales/${lang}.json`), "utf8")),
  )
  const required = [
    "lastModel", "duration", "currentTurn", "mainAgentTime", "subagentTime", "subagentCount",
    "compactions", "speed", "turnSpeed", "generatedTokens", "totalTokens", "outputTokens",
    "reasoningTokens", "modelCalls", "cacheHitRate", "cacheRead", "cacheWrite", "freshInput",
    "totalInput", "cacheMissRate", "cacheReadShare", "averageInput", "loading", "loadingTitle",
  ]
  for (const catalog of catalogs) {
    for (const key of required) assert.equal(typeof catalog[key], "string", `missing ${key}`)
  }
})
