import assert from "node:assert/strict"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { createServer } from "vite"

const projectRoot = fileURLToPath(new URL("..", import.meta.url))
const OLD_WINDOW = { start: "2026-11-15", end: "2026-12-14" }
const NEW_WINDOW = { start: "2026-11-16", end: "2026-12-15" }

async function loadPipeline(fetchStub) {
  const originalFetch = globalThis.fetch
  const originalLog = console.log
  globalThis.fetch = fetchStub
  console.log = () => {}

  const server = await createServer({
    configFile: false,
    root: projectRoot,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, watch: null },
    resolve: { alias: { "@": path.join(projectRoot, "src") } },
  })

  try {
    return await server.ssrLoadModule("/src/lib/npm.ts")
  } finally {
    await server.close()
    globalThis.fetch = originalFetch
    console.log = originalLog
  }
}

test("pins the window discovered by the first request across all packages", async () => {
  const requests = []
  let lastMonthCalls = 0

  const mod = await loadPipeline(async (input) => {
    const url = new URL(String(input))
    requests.push(url.pathname)
    const [, , , period, ...rest] = url.pathname.split("/")
    const pkg = decodeURIComponent(rest.join("/"))

    let window
    if (period === "last-month") {
      lastMonthCalls++
      // Simulate a UTC day rollover between requests: only the first
      // last-month call sees the old window; any later one would see the new.
      window = lastMonthCalls === 1 ? OLD_WINDOW : NEW_WINDOW
    } else {
      const [start, end] = period.split(":")
      window = { start, end }
    }

    return new Response(
      JSON.stringify({
        downloads: 1000 + pkg.length,
        start: window.start,
        end: window.end,
        package: pkg,
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    )
  })

  const rankings = mod.loadJsFrameworkRankings()

  assert.deepEqual(rankings.meta.window, {
    from: OLD_WINDOW.start,
    to: OLD_WINDOW.end,
  })
  assert.equal(requests.length, 5)
  assert.match(requests[0], /\/point\/last-month\/next$/)
  for (const request of requests.slice(1)) {
    assert.ok(
      request.includes(`/point/${OLD_WINDOW.start}:${OLD_WINDOW.end}/`),
      `expected pinned range, got ${request}`
    )
  }
  assert.equal(rankings.ranked.length, 5)
})
