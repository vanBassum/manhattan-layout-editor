// Checks a change, as CI does.
//
//   node scripts/check.mjs                everything: once, before a commit
//   node scripts/check.mjs transient      types, and the tests whose file has that in its name: while working
//   node scripts/check.mjs backend        one side
//   node scripts/check.mjs frontend
import { spawn } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, join, resolve } from "node:path"

const root = resolve(import.meta.dirname, "..")
const backend = join(root, "backend")
const frontend = join(root, "frontend")
const isWindows = process.platform === "win32"
const words = process.argv.slice(2).map((word) => word.toLowerCase())
const started = Date.now()
let failures = 0

/** What a test server tells while it runs. Only what went wrong is of use. */
const noise =
  /^(\[testcontainers|(info|warn|dbug|fail|crit): |\s+(Content root path|Hosting environment|Application |Server \(manhattan|"\w+" completed))/

/** @returns Whether it went well. */
async function step(name, command, args, cwd, explain) {
  const at = Date.now()
  const { code, output } = await run(command, args, cwd)
  const problem = code === 0 ? explain?.(output) : output
  const seconds = ((Date.now() - at) / 1000).toFixed(1).padStart(5)
  console.log(
    `${problem === undefined ? "ok  " : "FAIL"} ${seconds} s  ${name}${code === 0 ? countOf(output) : ""}`
  )
  if (problem !== undefined) {
    failures++
    console.log(shorten(problem))
  }
  return problem === undefined
}

function run(command, args, cwd) {
  return new Promise((done) => {
    // pnpm is a script on Windows, which only a shell starts. Nothing of it comes from outside.
    const child =
      isWindows && command === "pnpm"
        ? spawn([command, ...args].join(" "), { cwd, shell: true })
        : spawn(command, args, { cwd })
    let output = ""
    child.stdout.on("data", (data) => (output += data))
    child.stderr.on("data", (data) => (output += data))
    child.on("error", (error) => done({ code: 1, output: error.message }))
    child.on("close", (code) =>
      done({ code, output: output.replace(/\x1b\[[0-9;]*m/g, "") })
    )
  })
}

const countOf = (output) => {
  const count =
    /Total: (\d+)/.exec(output)?.[1] ?? /Tests\s+(\d+) passed/.exec(output)?.[1]
  return count ? `, ${count} tests` : ""
}

const shorten = (output) => {
  const lines = output
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "" && !noise.test(line))
  return (lines.length > 120 ? ["…", ...lines.slice(-120)] : lines)
    .map((line) => `       ${line}`)
    .join("\n")
}

/** A run without tests proves nothing. */
const hasTests = (output) =>
  countOf(output) === "" || countOf(output) === ", 0 tests" ? output : undefined

const build = () =>
  step(
    "backend build",
    "dotnet",
    ["build", "Manhattan.slnx", "-v", "quiet"],
    backend
  )

/** The test programs themselves: `dotnet test` takes some seconds more to begin. */
function testBackend(name, project, args = []) {
  const program = join(
    backend,
    "tests",
    project,
    "bin",
    "Debug",
    "net10.0",
    project + (isWindows ? ".exe" : "")
  )
  return step(
    name,
    program,
    [...args, "-noLogo"],
    join(backend, "tests", project),
    hasTests
  )
}

const pnpm = (name, args, explain) =>
  step(name, "pnpm", args, frontend, explain)

/** What is made from the code must be what was committed, or CI refuses it. */
async function regenerate() {
  const read = () => readFileSync(join(frontend, "src/api/schema.ts"), "utf8")
  const before = read()
  await pnpm("generated client", ["--silent", "api:generate"], () =>
    read() === before
      ? undefined
      : "It was old, and is made again now. Commit openapi.json and schema.ts."
  )
}

async function checkAll(hasBackend, hasFrontend) {
  // What uses few processors goes beside each other. The tests use all of them, so those do not.
  const isBuilt = !hasBackend || (await build())
  const beside = []
  if (hasBackend && isBuilt) {
    beside.push(
      step(
        "backend format",
        "dotnet",
        ["format", "Manhattan.slnx", "--verify-no-changes", "--no-restore"],
        backend
      )
    )
  }
  if (hasFrontend) {
    beside.push(
      regenerate(),
      pnpm("eslint", ["exec", "eslint", "."]),
      pnpm("prettier", [
        "exec",
        "prettier",
        "--config",
        ".prettierrc",
        "--check",
        ".",
        "../scripts",
      ]),
      pnpm("types and bundle", ["build"])
    )
  }
  if (hasBackend && isBuilt) {
    await testBackend("domain tests", "Manhattan.Domain.Tests")
    await testBackend("API tests", "Manhattan.Api.Tests")
  }
  await Promise.all(beside)
  if (hasFrontend) {
    await pnpm("frontend tests", ["exec", "vitest", "run"], hasTests)
  }
}

const filesIn = (folder, ending) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((each) => each.isFile() && each.name.endsWith(ending))
    .map((each) => join(each.parentPath, each.name))
    .filter((path) => !/[\\/](bin|obj)[\\/]/.test(path))

async function checkPart() {
  const fits = (path) =>
    words.some((word) => path.slice(root.length).toLowerCase().includes(word))
  const pages = [".test.ts", ".test.tsx"]
    .flatMap((ending) => filesIn(join(frontend, "src"), ending))
    .filter(fits)
  const classes = filesIn(join(backend, "tests"), "Tests.cs").filter((path) =>
    words.some((word) =>
      path
        .slice(join(backend, "tests").length)
        .toLowerCase()
        .split(/[\\/]/)
        .slice(2)
        .join("/")
        .includes(word)
    )
  )
  if (pages.length + classes.length === 0) {
    console.log(`FAIL No test file has ${words.join(" or ")} in its name.`)
    failures++
  }
  const parts = []
  if (pages.length > 0) {
    const names = pages.map((path) =>
      path.slice(frontend.length + 1).replaceAll("\\", "/")
    )
    parts.push(
      pnpm("types", ["exec", "tsc", "-b"]),
      pnpm("frontend tests", ["exec", "vitest", "run", ...names], hasTests)
    )
  }
  if (classes.length > 0) {
    parts.push(
      build().then(async (isBuilt) => {
        for (const project of [
          "Manhattan.Domain.Tests",
          "Manhattan.Api.Tests",
        ]) {
          const own = classes.filter((path) => path.includes(project))
          if (isBuilt && own.length > 0) {
            await testBackend(
              project,
              project,
              own.flatMap((path) => ["-class", `*.${basename(path, ".cs")}`])
            )
          }
        }
      })
    )
  }
  await Promise.all(parts)
}

if (!existsSync(join(frontend, "node_modules"))) {
  await pnpm("install", ["install", "--frozen-lockfile"])
}
const sides = ["backend", "frontend"].filter((side) => words.includes(side))
await (words.length === 0
  ? checkAll(true, true)
  : sides.length > 0
    ? checkAll(sides.includes("backend"), sides.includes("frontend"))
    : checkPart())
console.log(
  `${failures === 0 ? "ok  " : "FAIL"} ${((Date.now() - started) / 1000).toFixed(1).padStart(5)} s  in all`
)
process.exitCode = failures === 0 ? 0 : 1
