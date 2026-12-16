/** Goes to an address outside the viewer: the backend, the sign-in provider or an AI assistant. */
export const leaveFor = (address: string) => window.location.assign(address)

/** Signs in, and comes back at a page of the viewer. */
export const leaveToSignIn = (returnTo: string) =>
  leaveFor(`/api/auth/login?returnUrl=${encodeURIComponent(returnTo)}`)
