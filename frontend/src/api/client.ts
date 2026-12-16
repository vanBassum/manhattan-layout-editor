import createClient from "openapi-fetch"

import type { components, paths } from "@/api/schema"

export type Schemas = components["schemas"]

/**
 * The client of the backend, typed by schema.ts. That file is generated: after a change to an endpoint,
 * build the backend and run `pnpm api:generate`.
 */
export function createApiClient() {
  return createClient<paths>({
    baseUrl: window.location.origin,
    // Another site cannot send this along, so the backend knows that a change comes from here.
    headers: { "X-Manhattan-Csrf": "1" },
  })
}

export type ApiClient = ReturnType<typeof createApiClient>

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }

  /** The backend understood and said no. Asking again gives the same answer. */
  get isRefusal() {
    return this.status < 500
  }

  get isSignedOut() {
    return this.status === 401
  }
}

/** The data of an answer, or an error with the message of the backend. */
export async function unwrap<T>(
  request: Promise<{
    data?: T
    error?: Schemas["ProblemDetails"]
    response: Response
  }>
): Promise<T> {
  const { data, error, response } = await request
  if (!response.ok || (data === undefined && response.status !== 204)) {
    throw new ApiError(
      error?.detail ??
        `The server answered with an error (${response.status}).`,
      response.status
    )
  }
  return data as T
}
