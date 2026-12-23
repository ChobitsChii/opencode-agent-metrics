const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const test = require("node:test")
const vm = require("node:vm")

const root = path.join(__dirname, "..")
const locales = Object.fromEntries(
  ["en", "de", "zh"].map((locale) => [
    locale,
    JSON.parse(fs.readFileSync(path.join(root, `gui/locales/${locale}.json`), "utf8")),
  ]),
)

function message(id, created, overrides = {}) {
  return {
    id,
    type: "assistant",
    model: { providerID: "test-provider", id: "test-model" },
    time: {
      created,
      firstToken: created + 500,
      streamed: created + 2_500,
      completed: created + 2_600,
    },
    tokens: { input: 1_000, output: 400, reasoning: 100, cache: { read: 9_000, write: 0 } },
    cost: 0.0007,
    ...overrides,
  }
}

function makeHarness({
  sessions = [{ id: "s1", serverId: "local", messagesVersion: 1, busy: false }],
  history = {},
  children = {},
  familyPages = {},
  beforeHistoryResponse,
  locale = "en",
  startAt = 30_000,
} = {}) {
  let now = startAt
  const sessionMap = new Map(sessions.map((session) => [`${session.serverId}:${session.id}`, session]))
  const handlers = new Map()
  const requests = []
  const jobs = []
  const pills = new Map()
  const cleanupHandlers = []
  let activeServer = "local"
  const module = { exports: {} }
  const metricsModule = { exports: {} }
  vm.runInNewContext(fs.readFileSync(path.join(root, "gui/metrics.js"), "utf8"), {
    module: metricsModule,
    exports: metricsModule.exports,
  })

  const translate = (key, args = {}) => {
    const catalog = locales[locale] || locales.en
    const pluralKey = typeof args.count === "number" ? `${key}.${args.count === 1 ? "one" : "other"}` : undefined
    let output = (pluralKey && catalog[pluralKey]) || catalog[key] || locales.en[key] || key
    for (const [name, value] of Object.entries(args)) output = output.replaceAll(`{{${name}}}`, String(value))
    return output
  }
  const ui = {
    box: (props, children) => ({ kind: "box", props, children }),
    row: (props, children) => ({ kind: "row", props, children }),
    col: (props, children) => ({ kind: "col", props, children }),
    text: (text, props) => ({ kind: "text", text, props }),
    icon: (name, props) => ({ kind: "icon", name, props }),
  }
  const server = {
    EncodeUri: encodeURIComponent,
    OnEvent(type, options) {
      assert.equal(options.server, "*")
      if (!handlers.has(type)) handlers.set(type, [])
      return { Connect(callback) { handlers.get(type).push(callback) } }
    },
    async RequestAsync(method, requestPath, _body, options) {
      assert.equal(method, "GET")
      requests.push({ path: requestPath, options })
      const sessionID = decodeURIComponent(requestPath.match(/\/session\/([^/?]+)/)?.[1] || "")
      if (requestPath.includes("/export?")) {
        await beforeHistoryResponse?.(sessionID)
        return {
          ok: true,
          json: { messages: history[`${options?.server}:${sessionID}`] || history[sessionID] || [] },
        }
      }
      if (requestPath.startsWith("/api/session?parentID=")) {
        const query = new URL(`http://local${requestPath}`).searchParams
        const parentID = query.get("parentID")
        const cursor = query.get("cursor") || ""
        const page = familyPages[`${parentID}:${cursor}`]
        if (page) return { ok: true, json: { data: page.data, cursor: { next: page.next } } }
        return { ok: true, json: { data: children[parentID] || [], cursor: {} } }
      }
      assert.fail(`Unexpected request: ${requestPath}`)
    },
  }

  const plugin = { defineWindow: (setup) => setup }
  vm.runInNewContext(fs.readFileSync(path.join(root, "gui/init.js"), "utf8"), {
    module,
    exports: module.exports,
    task: {
      delay: () => ({ cancelled: false }),
      cancel: (timer) => { timer.cancelled = true },
      spawn: (callback) => {
        const promise = Promise.resolve().then(callback)
        jobs.push(promise)
      },
    },
    console,
    require(name) {
      if (name === "@opencode/plugin") return plugin
      if (name === "@opencode/ui") return ui
      if (name === "./metrics") return metricsModule.exports
      throw new Error(`Unexpected require: ${name}`)
    },
  })

  module.exports({
    GetService(name) {
      if (name === "Sessions") {
        return {
          Get(id, serverId = activeServer) {
            return sessionMap.get(`${serverId}:${id}`) || [...sessionMap.values()].find((item) => item.id === id)
          },
        }
      }
      if (name === "Server") return server
      if (name === "System") return { Now: () => now }
      if (name === "I18n") return { T: translate }
      throw new Error(`Unexpected service: ${name}`)
    },
    CreateSignal() {
      let version = 0
      return { Fire() { version += 1 }, Version: () => version }
    },
    Disposing: { Connect(callback) { cleanupHandlers.push(callback) } },
    AddComposerPill(pill) { pills.set(pill.id, pill) },
  })

  async function flush() {
    for (let count = 0; jobs.length && count < 30; count += 1) {
      await Promise.all(jobs.splice(0))
    }
    assert.equal(jobs.length, 0, "background host jobs settled")
  }
  function emit(type, sessionID, data = {}, serverId = "local") {
    for (const callback of handlers.get(type) || []) {
      callback({ type, serverId, data: { sessionID, ...data } })
    }
  }
  function input(sessionID = "s1", directory = "/repo") {
    const session = [...sessionMap.values()].find((item) => item.id === sessionID)
    return { sessionId: sessionID, directory: directory || session?.directory }
  }
  function show(id, sessionID = "s1") {
    return pills.get(id).show(input(sessionID))
  }
  function renderRows(id, sessionID = "s1") {
    const pill = pills.get(id)
    const node = pill.renderMenu({ Memo: (_name, _version, render) => render() }, input(sessionID))
    const rows = []
    const walk = (item) => {
      if (!item || typeof item !== "object") return
      if (item.kind === "row") rows.push(item)
      for (const child of item.children || []) walk(child)
    }
    walk(node)
    return rows
  }
  function rowTexts(row) {
    const result = []
    const walk = (item) => {
      if (!item || typeof item !== "object") return
      if (item.kind === "text") result.push(item.text)
      for (const child of item.children || []) walk(child)
    }
    walk(row)
    return result
  }

  return {
    pills,
    handlers,
    requests,
    input,
    emit,
    flush,
    show,
    renderRows,
    rowTexts,
    setTime(value) { now = value },
    setLocale(value) { locale = value },
    setActiveServer(value) { activeServer = value },
    setSession(session) { sessionMap.set(`${session.serverId}:${session.id}`, session) },
    dispose() { for (const cleanup of cleanupHandlers) cleanup() },
  }
}

async function loadedHarness(options = {}) {
  const harness = makeHarness(options)
  harness.show("duration")
  await harness.flush()
  harness.show("duration")
  await harness.flush()
  return harness
}

test("Psychoscript entry is packaged and declares the compatible 1.x contract", () => {
  const manifest = fs.readFileSync(path.join(root, "gui/plugin.toml"), "utf8")
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"))
  assert.match(manifest, /contract = "1\.15"/)
  assert.equal(pkg.exports["./gui-experimental"], "./gui/plugin.toml")
  assert.ok(pkg.files.includes("gui"))
  assert.ok(!pkg.files.includes("gui-experimental.cjs"))
})

test("historical pills show all original rows, metrics, and the actual Model.Ref", async () => {
  const harness = await loadedHarness({
    history: {
      s1: [
        message("m1", 1_000),
        message("m2", 5_000, {
          model: { providerID: "openai", id: "gpt-test" },
          cost: 0.004,
        }),
      ],
    },
  })
  assert.deepEqual([...harness.pills.keys()], ["duration", "speed", "cache"])
  assert.equal(harness.show("duration").label, "5.2s")
  assert.equal(harness.show("speed").label, "250 tok/s")
  assert.equal(harness.show("cache").label, "90.0% cached")
  assert.deepEqual(harness.renderRows("duration").map((row) => row.props.key), [
    "row-model", "row-duration", "row-current-turn", "row-main-agent-time",
    "row-subagent-time", "row-subagent-count", "row-compactions",
  ])
  assert.deepEqual(harness.renderRows("speed").map((row) => row.props.key), [
    "row-speed", "row-turn-speed", "row-generated-tokens", "row-total-tokens",
    "row-output-tokens", "row-reasoning-tokens", "row-speed-calls",
  ])
  assert.deepEqual(harness.renderRows("cache").map((row) => row.props.key), [
    "row-cache", "row-cache-read", "row-cache-write", "row-fresh-input",
    "row-total-input", "row-cache-miss", "row-cache-read-write", "row-average-input", "row-cache-calls",
  ])
  const details = harness.renderRows("duration")
  assert.equal(harness.rowTexts(details.find((row) => row.props.key === "row-model"))[1], "openai/gpt-test")
  assert.equal(harness.rowTexts(harness.renderRows("speed").find((row) => row.props.key === "row-total-tokens"))[1], "21K")
  harness.dispose()
})

test("detail menu uses full-strength theme tokens and concise German labels", async () => {
  const harness = await loadedHarness({ locale: "de", history: { s1: [message("m1", 1_000)] } })
  const row = harness.renderRows("duration")[1]
  assert.equal(row.props.opacity, undefined)
  const texts = []
  const walk = (item) => {
    if (!item || typeof item !== "object") return
    if (item.kind === "text") texts.push(item)
    for (const child of item.children || []) walk(child)
  }
  walk(row)
  assert.equal(texts[0].props.color, "text-chrome")
  assert.equal(texts[1].props.color, "text-strong")
  const labels = harness.renderRows("speed").map((item) => harness.rowTexts(item)[0])
  assert.ok(labels.every((label) => label.length <= 26))
  // Semantic tokens resolve against whichever light/dark scheme the host is using.
  harness.dispose()
})

test("locale changes render all translations and unsupported languages fall back to English", async () => {
  const harness = await loadedHarness({ locale: "zh", history: { s1: [message("m1", 1_000)] } })
  assert.equal(harness.rowTexts(harness.renderRows("duration")[1])[0], "累计耗时")
  harness.setLocale("de")
  assert.equal(harness.rowTexts(harness.renderRows("duration")[1])[0], "Gesamtdauer")
  harness.setLocale("fr")
  assert.equal(harness.rowTexts(harness.renderRows("duration")[1])[0], "Total duration")
  harness.dispose()
})

test("live execution replaces estimate with exact usage and records step model", async () => {
  const harness = await loadedHarness()
  const start = 10_000
  harness.setTime(start)
  harness.emit("session.execution.started", "s1")
  harness.setTime(start + 100)
  harness.emit("session.step.started", "s1", {
    assistantMessageID: "live",
    started: start + 100,
    model: { providerID: "anthropic", id: "claude-test" },
  })
  harness.setTime(start + 500)
  harness.emit("session.step.first-token", "s1", { assistantMessageID: "live" })
  harness.setTime(start + 2_500)
  harness.emit("session.step.streamed", "s1", { assistantMessageID: "live" })
  harness.setTime(start + 5_000)
  harness.emit("session.step.ended", "s1", {
    assistantMessageID: "live",
    tokens: { input: 1_000, output: 400, reasoning: 100, cache: { read: 9_000, write: 0 } },
    cost: 0.001,
  })
  harness.emit("session.execution.succeeded", "s1")
  await harness.flush()
  assert.match(harness.show("duration").label, /^\d+\.\d+s$/)
  const speedRows = harness.renderRows("speed")
  assert.equal(harness.rowTexts(speedRows.find((row) => row.props.key === "row-speed"))[1], "250 tok/s")
  assert.equal(harness.rowTexts(harness.renderRows("duration")[0])[1], "anthropic/claude-test")
  harness.dispose()
})

test("long live output estimates speed only after the guarded sample threshold", async () => {
  const harness = await loadedHarness()
  harness.setTime(1_000)
  harness.emit("session.execution.started", "s1")
  harness.emit("session.step.started", "s1", { assistantMessageID: "live", started: 1_000 })
  harness.setTime(2_000)
  harness.emit("session.step.first-token", "s1", { assistantMessageID: "live" })
  harness.setTime(2_600)
  harness.emit("session.text.delta", "s1", { assistantMessageID: "live", delta: "token ".repeat(240) })
  assert.match(harness.show("speed").label, /~/)
  harness.dispose()
})

test("multiple turns remain cumulative, but turn speed resets at execution boundaries", async () => {
  const first = message("m1", 1_000)
  const harness = await loadedHarness({ history: { s1: [first] } })
  const start = 10_000
  harness.setTime(start)
  harness.emit("session.execution.started", "s1")
  harness.emit("session.step.started", "s1", {
    assistantMessageID: "m2",
    started: start,
    model: { providerID: "openai", id: "new-model" },
  })
  harness.setTime(start + 500)
  harness.emit("session.step.first-token", "s1", { assistantMessageID: "m2" })
  harness.setTime(start + 2_500)
  harness.emit("session.step.streamed", "s1", { assistantMessageID: "m2" })
  harness.setTime(start + 2_600)
  harness.emit("session.step.ended", "s1", {
    assistantMessageID: "m2",
    tokens: first.tokens,
    cost: first.cost,
  })
  harness.emit("session.execution.succeeded", "s1")
  await harness.flush()
  assert.equal(harness.rowTexts(harness.renderRows("speed").find((row) => row.props.key === "row-speed-calls"))[1], "2 times")
  assert.equal(harness.rowTexts(harness.renderRows("duration")[0])[1], "openai/new-model")
  harness.dispose()
})

test("history stays isolated by server and session, and requests are scoped", async () => {
  const harness = await loadedHarness({
    sessions: [
      { id: "same", serverId: "srv-a", messagesVersion: 1, busy: false },
      { id: "same", serverId: "srv-b", messagesVersion: 1, busy: false },
    ],
    history: {
      "srv-a:same": [message("a", 1_000)],
      "srv-b:same": [message("b", 9_000)],
    },
  })
  harness.show("duration", "same")
  await harness.flush()
  assert.equal(harness.show("duration", "same").label, "2.6s")
  assert.equal(harness.requests.filter((request) =>
    request.path.includes("/export?") && request.options?.server === "srv-a",
  ).length, 1)
  harness.setActiveServer("srv-b")
  harness.show("duration", "same")
  await harness.flush()
  assert.equal(harness.show("duration", "same").label, "2.6s")
  assert.ok(harness.requests.some((request) => request.options?.server === "srv-a"))
  assert.ok(harness.requests.some((request) => request.options?.server === "srv-b"))
  harness.dispose()
})

test("history restores an execution when the plugin missed the live start event", async () => {
  const harness = await loadedHarness({ history: { s1: [message("missed", 1_000)] } })
  assert.equal(harness.show("speed").label, "250 tok/s")
  assert.equal(harness.rowTexts(harness.renderRows("speed").find((row) => row.props.key === "row-speed-calls"))[1], "1 time")
  harness.dispose()
})

test("subagent history contributes to totals and reports child duration/count", async () => {
  const rootMessage = message("root", 1_000)
  const childMessage = message("child", 5_000)
  const harness = await loadedHarness({
    sessions: [
      { id: "s1", serverId: "local", messagesVersion: 1, busy: false },
      { id: "child", serverId: "local", messagesVersion: 1, busy: false },
    ],
    history: { s1: [rootMessage], child: [childMessage] },
    children: { s1: [{ id: "child" }] },
  })
  await harness.flush()
  assert.equal(harness.show("duration").label, "5.2s")
  const rows = harness.renderRows("duration")
  assert.equal(harness.rowTexts(rows.find((row) => row.props.key === "row-subagent-count"))[1], "1 agent")
  assert.equal(harness.rowTexts(rows.find((row) => row.props.key === "row-subagent-time"))[1], "2.6s")
  assert.equal(harness.rowTexts(harness.renderRows("speed").find((row) => row.props.key === "row-speed-calls"))[1], "2 times")
  harness.dispose()
})

test("compaction usage contributes tokens but not streaming speed", async () => {
  const compaction = {
    id: "compact",
    type: "compaction",
    status: "completed",
    time: { created: 8_000 },
    tokens: { input: 2_000, output: 20, reasoning: 0, cache: { read: 1_000, write: 0 } },
  }
  const harness = await loadedHarness({ history: { s1: [message("m1", 1_000), compaction] } })
  const rows = harness.renderRows("speed")
  assert.equal(harness.rowTexts(rows.find((row) => row.props.key === "row-speed-calls"))[1], "2 times")
  assert.equal(harness.rowTexts(rows.find((row) => row.props.key === "row-generated-tokens"))[1], "520")
  assert.equal(harness.rowTexts(rows.find((row) => row.props.key === "row-speed"))[1], "250 tok/s")
  harness.dispose()
})

test("parallel active sessions contribute summed current runtime", async () => {
  const harness = await loadedHarness({
    sessions: [
      { id: "s1", serverId: "local", messagesVersion: 1, busy: false },
      { id: "child", serverId: "local", messagesVersion: 1, busy: false },
    ],
    history: { s1: [], child: [] },
    children: { s1: [{ id: "child" }] },
  })
  await harness.flush()
  harness.setTime(10_000)
  harness.emit("session.execution.started", "s1")
  harness.emit("session.execution.started", "child")
  harness.setTime(12_000)
  assert.equal(harness.show("duration").label, "4.0s (4.0s)")
  harness.dispose()
})

test("SubAgent count marks the 128-session safety cap as a lower bound", async () => {
  const sessions = Array.from({ length: 130 }, (_, index) => ({
    id: index === 0 ? "s1" : `child-${index}`,
    serverId: "local",
    messagesVersion: 1,
    busy: false,
  }))
  const children = {
    s1: Array.from({ length: 129 }, (_, index) => ({ id: `child-${index + 1}` })),
  }
  const harness = await loadedHarness({ sessions, children, history: { s1: [message("root", 1_000)] } })
  await harness.flush()
  harness.show("duration")
  await harness.flush()
  const count = harness.rowTexts(
    harness.renderRows("duration").find((row) => row.props.key === "row-subagent-count"),
  )[1]
  assert.equal(count, "at least 127 agents")
  harness.dispose()
})

test("SubAgent execution contributes live duration to its root session", async () => {
  const harness = await loadedHarness({
    sessions: [
      { id: "s1", serverId: "local", messagesVersion: 1, busy: false },
      { id: "child", serverId: "local", messagesVersion: 1, busy: false },
    ],
    history: { s1: [message("root", 1_000)], child: [] },
    children: { s1: [{ id: "child" }] },
  })
  await harness.flush()
  harness.setTime(10_000)
  harness.emit("session.execution.started", "child")
  harness.setTime(12_000)
  assert.equal(harness.show("duration").label, "2.0s (4.6s)")
  harness.dispose()
})

test("family traversal follows cursor pages and guards duplicate child IDs", async () => {
  const harness = await loadedHarness({
    sessions: [
      { id: "s1", serverId: "local", messagesVersion: 1, busy: false },
      { id: "child-a", serverId: "local", messagesVersion: 1, busy: false },
      { id: "child-b", serverId: "local", messagesVersion: 1, busy: false },
    ],
    history: {
      s1: [message("root", 1_000)],
      "child-a": [message("a", 5_000)],
      "child-b": [message("b", 9_000)],
    },
    familyPages: {
      "s1:": { data: [{ id: "child-a" }], next: "next-page" },
      "s1:next-page": { data: [{ id: "child-a" }, { id: "child-b" }] },
    },
  })
  await harness.flush()
  harness.show("duration")
  await harness.flush()
  const count = harness.rowTexts(
    harness.renderRows("duration").find((row) => row.props.key === "row-subagent-count"),
  )[1]
  assert.equal(count, "2 agents")
  assert.ok(harness.requests.some((request) => request.path.includes("cursor=next-page")))
  harness.dispose()
})

test("stale history response after compaction is discarded and retried", async () => {
  let releaseFirst
  let markFirstEntered
  let calls = 0
  const initial = message("before", 1_000)
  const fresh = message("after", 10_000)
  const history = { s1: [initial] }
  const firstEntered = new Promise((resolve) => { markFirstEntered = resolve })
  const harness = makeHarness({
    history,
    beforeHistoryResponse: async () => {
      calls += 1
      if (calls === 1) {
        markFirstEntered()
        await new Promise((resolve) => { releaseFirst = resolve })
      } else {
        history.s1 = [fresh]
      }
    },
  })
  harness.show("duration")
  await firstEntered
  harness.emit("session.compaction.ended", "s1")
  releaseFirst()
  await harness.flush()
  assert.ok(calls >= 2)
  assert.ok(harness.requests.filter((request) => request.path.includes("/export?")).length >= 2)
  assert.equal(harness.show("duration").label, "2.6s")
  assert.equal(harness.rowTexts(harness.renderRows("speed").find((row) => row.props.key === "row-output-tokens"))[1], "400")
  harness.dispose()
})

test("full history exposes progress, completes immediately, and is fetched once", async () => {
  let release
  let markEntered
  let calls = 0
  const entered = new Promise((resolve) => { markEntered = resolve })
  const harness = makeHarness({
    history: { s1: [message("m1", 1_000)] },
    beforeHistoryResponse: async () => {
      calls += 1
      if (calls === 1) {
        markEntered()
        await new Promise((resolve) => { release = resolve })
      }
    },
  })
  assert.match(harness.show("duration").label, /^Loading history… 0%$/)
  await entered
  harness.setTime(30_300)
  assert.match(harness.show("duration").label, /^Loading history… [1-9]\d?%$/)
  release()
  await harness.flush()
  assert.equal(harness.show("duration").label, "2.6s")
  assert.equal(harness.requests.filter((request) => request.path.includes("/export?")).length, 1)
  harness.dispose()
})

test("older SubAgent turn is excluded from a new root turn's speed totals", async () => {
  const harness = await loadedHarness({
    sessions: [
      { id: "s1", serverId: "local", messagesVersion: 1, busy: false },
      { id: "child", serverId: "local", messagesVersion: 1, busy: false },
    ],
    history: {
      s1: [message("old-root", 1_000)],
      child: [message("old-child", 2_000)],
    },
    children: { s1: [{ id: "child" }] },
  })
  await harness.flush()
  harness.setTime(20_000)
  harness.emit("session.execution.started", "s1")
  harness.emit("session.step.started", "s1", {
    assistantMessageID: "new-root",
    started: 20_000,
    model: { id: "new", providerID: "test" },
  })
  harness.setTime(20_500)
  harness.emit("session.step.first-token", "s1", { assistantMessageID: "new-root" })
  harness.setTime(22_500)
  harness.emit("session.step.streamed", "s1", { assistantMessageID: "new-root" })
  harness.setTime(22_600)
  harness.emit("session.step.ended", "s1", {
    assistantMessageID: "new-root",
    tokens: message("usage", 1).tokens,
  })
  assert.equal(
    harness.rowTexts(harness.renderRows("speed").find((row) => row.props.key === "row-turn-speed"))[1],
    "250 tok/s",
  )
  harness.dispose()
})

test("failed or interrupted steps clear active state without inventing token speed", async () => {
  const harness = await loadedHarness()
  harness.setTime(5_000)
  harness.emit("session.execution.started", "s1")
  harness.emit("session.step.started", "s1", { assistantMessageID: "failed", started: 5_000 })
  harness.emit("session.step.failed", "s1", { assistantMessageID: "failed" })
  harness.emit("session.execution.interrupted", "s1")
  assert.equal(harness.show("speed").label, "— tok/s")
  harness.dispose()
})

test("empty metrics stay absent when history and live usage are empty", async () => {
  const harness = await loadedHarness({ history: { s1: [] } })
  assert.equal(harness.show("duration"), undefined)
  harness.dispose()
})
