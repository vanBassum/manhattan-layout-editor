import { useContext, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { HeaderActionContext } from "@/shell/headerActionContext"

/** Puts something beside Save, as long as the page that says so is there. */
export function HeaderAction({ children }: { children: ReactNode }) {
  const place = useContext(HeaderActionContext)
  return place && createPortal(children, place)
}
