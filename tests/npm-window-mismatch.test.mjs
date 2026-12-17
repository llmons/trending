import assert from "node:assert/strict"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { createServer } from "vite"

const projectRoot = fileURLToPath(new URL("..", import.meta.url))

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

test("fails loudly when the API returns a window other than the pinned one", async () => {
  await assert.rejects(
    loadPipeline(async (input) => {
      const url = new URL(String(input))
      const [, , , period, ...rest] = url.pathname.split("/")
      const pkg = decodeURIComponent(rest.join("/"))
      const [start, end] =
        period === "last-month"
          ? ["2026-11-15", "2026-12-14"]
          : ["2026-11-16", "2026-12-15"]

      return new Response(
        JSON.stringify({ downloads: 1, start, end, package: pkg }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    }),
    /npm returned window 2026-11-16\.\.2026-12-15 for astro, expected 2026-11-15\.\.2026-12-14/
  )
})
