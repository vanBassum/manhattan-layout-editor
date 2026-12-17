import { createContext } from "react"

/** The place beside Save, where a page can put what it does. Null until it is there. */
export const HeaderActionContext = createContext<HTMLElement | null>(null)
