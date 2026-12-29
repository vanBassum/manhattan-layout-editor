import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { act } from "react"
import { MemoryRouter } from "react-router"
import { beforeEach, expect, test, vi } from "vitest"

import { leaveFor } from "@/access/leave"
import { App } from "@/App"
import { AppProviders } from "@/AppProviders"
import { FakeBackend } from "@/test/FakeBackend"

vi.mock("@/access/leave", () => {
  const leaveFor = vi.fn()
  return {
    leaveFor,
    leaveToSignIn: (returnTo: string) => leaveFor(`sign in for ${returnTo}`),
  }
})

let backend: FakeBackend
const user = userEvent.setup()

beforeEach(() => {
  vi.mocked(leaveFor).mockClear()
  backend = new FakeBackend()
})

const open = (address: string) =>
  render(
    <AppProviders>
      <MemoryRouter initialEntries={[address]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )

const wentTo = (address: string) =>
  waitFor(() => expect(leaveFor).toHaveBeenLastCalledWith(address))

test("who is not signed in goes to the login, to come back at the same page", async () => {
  backend.isSignedIn = false
  open("/projects/p1/board?version=1")

  await wentTo("sign in for /projects/p1/board?version=1")
})

test("when the session ends, the design goes away at once", async () => {
  open("/projects/p1/schematic")
  await screen.findByText("R1 10k")

  act(() => backend.endSession())

  await wentTo("sign in for /projects/p1/schematic")
  expect(screen.queryByText("R1 10k")).not.toBeInTheDocument()
})

test("a login that did not work says why, and waits", async () => {
  backend.isSignedIn = false
  open("/login?error=not_allowed")

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "This account has no access to Manhattan."
  )
  expect(leaveFor).not.toHaveBeenCalled()

  await user.click(screen.getByRole("button", { name: "Sign in" }))
  await wentTo("sign in for /")
})

test("the login does not repeat what somebody put in its address", async () => {
  backend.isSignedIn = false
  open("/login?error=call+this+number&returnUrl=//evil.test/")

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Signing in did not work. Try again."
  )
  await user.click(screen.getByRole("button", { name: "Sign in" }))
  await wentTo("sign in for /")
})

test.each([
  ["before", 0],
  ["after", 20],
])(
  "signing out does not sign in again, when the session ends %s the answer",
  async (_, delay) => {
    backend.signOutDelay = delay
    open("/projects/p1/schematic")
    await user.click(await screen.findByRole("button", { name: "Account" }))
    expect(await screen.findByText("owner@example.com")).toBeVisible()
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }))
    expect(await screen.findByText("You are signed out.")).toBeVisible()
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(vi.mocked(leaveFor).mock.calls).toEqual([
      ["https://login.test/end-session"],
    ])
  }
)

const request = {
  response_type: "code",
  client_id: "c1",
  redirect_uri: "https://claude.test/callback",
  code_challenge: "the-challenge",
  code_challenge_method: "S256",
  state: "s1",
}
const connect = (change: Partial<typeof request> = {}) =>
  open(`/connect?${new URLSearchParams({ ...request, ...change })}`)

test("an assistant is only connected after a yes", async () => {
  connect()
  expect(await screen.findByText(/owner@example.com/)).toBeVisible()
  expect(screen.getByText("claude.test")).toBeVisible()
  expect(leaveFor).not.toHaveBeenCalled()

  await user.click(screen.getByRole("button", { name: "Allow" }))
  await wentTo("https://claude.test/callback?code=1")
})

test("a no goes back to the assistant as well", async () => {
  connect()
  await user.click(await screen.findByRole("button", { name: "Do not allow" }))

  await wentTo("https://claude.test/callback?error=access_denied&state=s1")
})

test.each([
  [{ client_id: "other" }, "There is nothing at"],
  [{ redirect_uri: "https://evil.test/" }, "did not say that it would come"],
  [{ code_challenge_method: "plain" }, "not complete"],
])("a request that is not right goes nowhere: %o", async (change, problem) => {
  connect(change)

  expect(await screen.findByRole("alert")).toHaveTextContent(problem)
  expect(screen.queryByRole("button")).not.toBeInTheDocument()
  expect(leaveFor).not.toHaveBeenCalled()
})

test("a connection can be taken away", async () => {
  backend.connections = [
    {
      id: "a1",
      name: "Claude",
      createdAt: "2026-12-16T12:00:00Z",
      expiresAt: "2027-03-16T12:00:00Z",
      lastUsedAt: null,
    },
  ]
  open("/settings")
  await user.click(
    await screen.findByRole("button", { name: "Disconnect Claude" })
  )

  expect(await screen.findByText("None yet.")).toBeVisible()
})
