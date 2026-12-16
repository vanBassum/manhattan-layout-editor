import { createContext, use, useState, type ReactNode } from "react"

import { DraftStore } from "@/drafts/DraftStore"

const DraftContext = createContext<DraftStore | null>(null)

export function DraftProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => new DraftStore())
  return <DraftContext value={store}>{children}</DraftContext>
}

export function useDraftStore(): DraftStore {
  const store = use(DraftContext)
  if (!store) {
    throw new Error("useDraftStore needs a DraftProvider around it.")
  }
  return store
}
