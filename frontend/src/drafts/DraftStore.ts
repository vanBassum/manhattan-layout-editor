import { noDraft, withoutSweepTargets, type Draft } from "@/drafts/draft"

type Update = (draft: Draft) => Draft

const name = "manhattan"
const table = "drafts"

/**
 * What is not saved of every project, kept by the browser. All its tabs work on the same drafts: a change is never
 * written as a whole draft but made on the one that is stored at that moment, so no tab can undo what another one did.
 */
export class DraftStore {
  /** Undefined until they are read. */
  private stored: Map<string, Draft> | undefined
  /** What this tab did and is not stored yet. */
  private waiting: { projectId: string; update: Update }[] = []
  /** What there is to see: what is stored, with what waits on it. */
  private shown: ReadonlyMap<string, Draft> | undefined
  private readonly listeners = new Set<() => void>()
  private readonly database = openDatabase()
  private readonly otherTabs = new BroadcastChannel(`${name}.${table}`)
  private readonly isRead: Promise<void>
  private last: Promise<void>

  constructor() {
    this.otherTabs.onmessage = ({ data }: MessageEvent<string>) =>
      void this.read(data)
    this.isRead = this.readAll()
    this.last = this.isRead
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  /** Undefined until it is read. */
  get(projectId: string): Draft | undefined {
    return this.shown && (this.shown.get(projectId) ?? noDraft)
  }

  /** It shows at once. */
  update(projectId: string, update: Update) {
    const step = { projectId, update }
    this.waiting.push(step)
    this.show()
    this.last = this.last.then(async () => {
      // A browser that cannot store it, for lack of space for example, still has it as long as the page is there.
      const draft = await this.write(projectId, update).catch(() =>
        update(this.stored?.get(projectId) ?? noDraft)
      )
      this.waiting = this.waiting.filter((other) => other !== step)
      this.keep(projectId, draft)
      this.otherTabs.postMessage(projectId)
    })
  }

  /** Once everything that was done until now is stored. */
  settled = () => this.last

  private async readAll() {
    const database = await this.database
    const all = new Map<string, Draft>()
    if (database) {
      const drafts = database.transaction(table).objectStore(table)
      const [ids, found] = await Promise.all([
        resultOf(drafts.getAllKeys()),
        resultOf<Draft[]>(drafts.getAll()),
      ])
      ids.forEach((id, k) =>
        all.set(id as string, withoutSweepTargets(found[k]))
      )
    }
    this.stored = all
    this.show()
  }

  /** Another tab changed it. */
  private async read(projectId: string) {
    await this.isRead
    const database = await this.database
    if (database) {
      const drafts = database.transaction(table).objectStore(table)
      this.keep(projectId, await resultOf<Draft>(drafts.get(projectId)))
    }
  }

  /** In one transaction, so that no other tab comes in between. */
  private async write(projectId: string, update: Update): Promise<Draft> {
    const database = await this.database
    if (!database) {
      throw new Error("There is no place to store it.")
    }
    const transaction = database.transaction(table, "readwrite")
    const drafts = transaction.objectStore(table)
    const before = await resultOf<Draft | undefined>(drafts.get(projectId))
    const after = update(before ? withoutSweepTargets(before) : noDraft)
    if (Object.values(after).every((part: unknown[]) => part.length === 0)) {
      drafts.delete(projectId)
    } else {
      drafts.put(after, projectId)
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error!)
    })
    return after
  }

  private keep(projectId: string, draft: Draft | undefined) {
    // A tab of before can still store a draft as it was then.
    this.stored?.set(projectId, draft ? withoutSweepTargets(draft) : noDraft)
    this.show()
  }

  private show() {
    if (!this.stored) {
      return
    }
    const shown = new Map(this.stored)
    for (const { projectId, update } of this.waiting) {
      shown.set(projectId, update(shown.get(projectId) ?? noDraft))
    }
    this.shown = shown
    this.listeners.forEach((listener) => listener())
  }
}

/** Null when the browser keeps nothing, as in some private windows. Then a draft lasts as long as the page. */
async function openDatabase(): Promise<IDBDatabase | null> {
  try {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(table)
    const database = await resultOf(request)
    // Never in the way of a newer page in another tab.
    database.onversionchange = () => database.close()
    return database
  } catch {
    return null
  }
}

const resultOf = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error!)
  })
