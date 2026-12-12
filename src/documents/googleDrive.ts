// Google sign-in and Google Drive, over plain fetch. Projects are saved in the editor's own folder in
// My Drive or one of its subfolders, or in any folder the user picks with Google's picker
// (googlePicker.ts). The editor only sees what it made itself and what the user picked (scope
// drive.file), never the rest of the user's Drive. Nothing is loaded from Google until someone
// chooses Google Drive: the sign-in script is only added then.

const CLIENT_ID: string | undefined = import.meta.env.VITE_GOOGLE_CLIENT_ID
export const PICKER_API_KEY: string = import.meta.env.VITE_GOOGLE_API_KEY ?? ''
// The picker wants the Cloud project number, which starts the client id.
export const PICKER_APP_ID = CLIENT_ID?.split('-')[0] ?? ''
/** Google Drive is only offered by builds that have a Google OAuth client id and an API key for the picker. */
export const driveConfigured = Boolean(CLIENT_ID && PICKER_API_KEY)

const SCOPES = ['https://www.googleapis.com/auth/drive.file']
const SIGN_IN_SCRIPT = 'https://accounts.google.com/gsi/client'
const API = 'https://www.googleapis.com'
const TOKEN_KEY = 'manhattan-layout-editor/drive-token'
/** The Google account last signed in with, so signing in again goes without choosing it. */
const ACCOUNT_KEY = 'manhattan-layout-editor/drive-account'
const SIGN_IN_CHECK_MS = 30_000

interface TokenResponse {
  access_token?: string
  expires_in?: number
  scope?: string
  error?: string
  error_description?: string
}

interface GoogleOAuth {
  initTokenClient(config: {
    client_id: string
    scope: string
    /** Empty: Google asks for consent only the first time, after that the window closes by itself. */
    prompt?: string
    /** The account to sign in with, by e-mail address, so Google does not ask which. */
    login_hint?: string
    callback: (response: TokenResponse) => void
    error_callback: (error: { type: string; message?: string }) => void
  }): { requestAccessToken(): void }
}

declare global {
  interface Window {
    google?: { accounts: { oauth2: GoogleOAuth } }
  }
}

interface StoredToken {
  accessToken: string
  expiresAt: number
  /** The scopes Google granted, space-separated. */
  scope?: string
}

// The token is in localStorage so all browser tabs share one sign-in, and a reload keeps it. Google
// gives browser apps no refresh token: after an hour the next Drive action signs in again. With the
// account remembered and consent already given, that is a window that opens and closes by itself.
function readToken(): StoredToken | null {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as StoredToken | null
  } catch {
    return null
  }
}

/** The access token, or null when signed out, expired, or granted without all the scopes (as by older versions). */
export function accessToken(): string | null {
  const token = readToken()
  if (!token || token.expiresAt <= Date.now()) return null
  return SCOPES.every((scope) => token.scope?.includes(scope)) ? token.accessToken : null
}

export const isSignedIn = () => accessToken() !== null

const signInListeners = new Set<() => void>()
const notifySignIn = () => signInListeners.forEach((listener) => listener())
let watchingSignIn = false

/** Called when the sign-in may have changed: here, in another browser tab, or by running out. Returns the unsubscribe. */
export function onSignInChange(listener: () => void) {
  if (!watchingSignIn) {
    watchingSignIn = true
    window.addEventListener('storage', (e) => {
      if (e.key === TOKEN_KEY) notifySignIn()
    })
    setInterval(notifySignIn, SIGN_IN_CHECK_MS)
  }
  signInListeners.add(listener)
  return () => void signInListeners.delete(listener)
}

function readAccount(): string | undefined {
  try {
    return localStorage.getItem(ACCOUNT_KEY) ?? undefined
  } catch {
    return undefined
  }
}

/** Remembers which account `token` belongs to, for the next sign-in; without it that sign-in just asks. */
async function rememberAccount(token: string) {
  try {
    const response = await fetch(`${API}/drive/v3/about?fields=user(emailAddress)`, { headers: { Authorization: `Bearer ${token}` } })
    const email = response.ok ? ((await response.json()) as { user?: { emailAddress?: string } }).user?.emailAddress : undefined
    if (email) localStorage.setItem(ACCOUNT_KEY, email)
  } catch {}
}

function forgetToken() {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {}
  notifySignIn()
}

let signInScript: Promise<GoogleOAuth> | null = null

function loadSignInScript(): Promise<GoogleOAuth> {
  signInScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SIGN_IN_SCRIPT
    script.onload = () => resolve(window.google!.accounts.oauth2)
    script.onerror = () => {
      signInScript = null
      script.remove()
      reject(new Error('Google sign-in could not be loaded'))
    }
    document.head.append(script)
  })
  return signInScript
}

/** Asks Google for access. Call it from a click: it opens Google's sign-in window. */
export async function signIn() {
  if (!CLIENT_ID) throw new Error('this build has no Google client id')
  const oauth = await loadSignInScript()
  const hint = readAccount()
  const response = await new Promise<TokenResponse>((resolve, reject) =>
    oauth
      .initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPES.join(' '),
        prompt: '',
        ...(hint ? { login_hint: hint } : {}),
        callback: resolve,
        error_callback: (error) => reject(new Error(error.message ?? error.type)),
      })
      .requestAccessToken(),
  )
  if (!response.access_token || !response.expires_in) throw new Error(response.error_description ?? response.error ?? 'Google gave no access')
  const missing = SCOPES.filter((scope) => !response.scope?.includes(scope))
  if (missing.length > 0) throw new Error('Google Drive access was not granted; allow it in the sign-in window')
  // A minute early, so a save never starts with a token that runs out halfway.
  const token: StoredToken = { accessToken: response.access_token, expiresAt: Date.now() + (response.expires_in - 60) * 1000, scope: response.scope }
  localStorage.setItem(TOKEN_KEY, JSON.stringify(token))
  notifySignIn()
  void rememberAccount(token.accessToken)
}

/** Forgets the token and the account here and tells Google to revoke it: the next sign-in asks again. */
export function signOut() {
  const token = readToken()?.accessToken
  try {
    localStorage.removeItem(ACCOUNT_KEY)
  } catch {}
  forgetToken()
  if (token) fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {})
}

/** Google no longer accepts the token: the user has to sign in again. */
export class SignInNeeded extends Error {
  constructor() {
    super('Sign in with Google first')
  }
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const token = accessToken()
  if (!token) throw new SignInNeeded()
  const response = await fetch(`${API}${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
  if (response.status === 401) {
    forgetToken()
    throw new SignInNeeded()
  }
  if (response.status === 404) throw new Error('it is no longer in Google Drive')
  if (!response.ok) throw new Error(`Google Drive answered ${response.status}: ${(await response.text()).slice(0, 200)}`)
  return response
}

const json = async <T,>(response: Promise<Response>) => (await (await response).json()) as T

/** A file or folder in Google Drive; `version` goes up with every change to it. */
export interface DriveItem {
  id: string
  name: string
  mimeType: string
  version: string
  modifiedTime: string
  /** Bytes, for files. */
  size?: string
}

const ITEM_FIELDS = 'id,name,mimeType,version,modifiedTime,size'
// Drive queries put names between single quotes.
const quoted = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

async function search(q: string): Promise<DriveItem[]> {
  const items: DriveItem[] = []
  let pageToken = ''
  do {
    const query = new URLSearchParams({ q, fields: `nextPageToken,files(${ITEM_FIELDS})`, pageSize: '1000', orderBy: 'folder,name' })
    if (pageToken) query.set('pageToken', pageToken)
    const page = await json<{ files: DriveItem[]; nextPageToken?: string }>(call(`/drive/v3/files?${query}`))
    items.push(...page.files)
    pageToken = page.nextPageToken ?? ''
  } while (pageToken)
  return items
}

/** The file called `name` in folder `folderId`, if the editor can see one there. */
export async function findFile(folderId: string, name: string): Promise<DriveItem | undefined> {
  return (await search(`${quoted(folderId)} in parents and name = ${quoted(name)} and trashed = false`))[0]
}

/** What is in folder `id`, as far as the editor can see: what it made there, and files the user opened through the picker. */
export const listFolder = (id: string) => search(`${quoted(id)} in parents and trashed = false`)

const FOLDER_TYPE = 'application/vnd.google-apps.folder'
export const isFolder = (item: DriveItem) => item.mimeType === FOLDER_TYPE
export const SAVE_FOLDER_NAME = 'Manhattan Layout Editor'
/** Per access token: signing in again may be with another Google account, which has its own folder. */
let saveFolder: { token: string; id: Promise<string> } | null = null

/**
 * The editor's folder in My Drive, made on first use: where the Open and Save dialogs start in
 * Google Drive. Another folder is chosen with Google's picker.
 */
export function projectsFolder(): Promise<string> {
  const token = accessToken()
  if (!token) return Promise.reject(new SignInNeeded())
  if (saveFolder?.token !== token) {
    const id = findOrMakeProjectsFolder()
    saveFolder = { token, id }
    // A lookup that failed is tried again next time.
    id.catch(() => {
      if (saveFolder?.id === id) saveFolder = null
    })
  }
  return saveFolder.id
}

async function findOrMakeProjectsFolder(): Promise<string> {
  const query = `name = ${quoted(SAVE_FOLDER_NAME)} and mimeType = ${quoted(FOLDER_TYPE)} and 'root' in parents and trashed = false`
  const found = (await search(query))[0]
  if (found) return found.id
  const created = await json<{ id: string }>(
    call('/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: SAVE_FOLDER_NAME, mimeType: FOLDER_TYPE, parents: ['root'] }),
    }),
  )
  return created.id
}

export async function readFile(id: string): Promise<string> {
  return (await call(`/drive/v3/files/${id}?alt=media`)).text()
}

/** The file's name and current version; the version tells whether it changed since it was opened or saved here. */
export async function fileInfo(id: string): Promise<{ name: string; version: string }> {
  return json<{ name: string; version: string }>(call(`/drive/v3/files/${id}?fields=name,version`))
}

/** Writes `text` to file `id`, which keeps its name, or to a new file `name` in folder `parentId`. */
export async function writeFile(text: string, target: { id: string } | { parentId: string; name: string }): Promise<DriveItem> {
  // Drive takes the metadata and the content in one multipart request.
  const boundary = `manhattan-${crypto.randomUUID()}`
  const metadata = 'id' in target ? {} : { name: target.name, parents: [target.parentId] }
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`
  const path = 'id' in target ? `/upload/drive/v3/files/${target.id}` : '/upload/drive/v3/files'
  return json<DriveItem>(
    call(`${path}?uploadType=multipart&fields=${ITEM_FIELDS}`, {
      method: 'id' in target ? 'PATCH' : 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }),
  )
}
