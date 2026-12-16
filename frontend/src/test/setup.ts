import "@testing-library/jest-dom/vitest"
import { cleanup, configure } from "@testing-library/react"
import { IDBFactory } from "fake-indexeddb"
import { afterEach, beforeEach } from "vitest"

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
})

// The page is long; the message itself says what was not found.
configure({ getElementError: (message) => new Error(message ?? "") })

// What a browser has and jsdom does not. Every element is 800 by 600 pixels.
globalThis.ResizeObserver = class implements ResizeObserver {
  private readonly callback: ResizeObserverCallback

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
  }

  observe() {
    const contentRect = new DOMRect(0, 0, 800, 600)
    this.callback([{ contentRect } as ResizeObserverEntry], this)
  }

  unobserve() {}
  disconnect() {}
}
globalThis.DOMRect ??= class {
  width: number
  height: number

  constructor(_x: number, _y: number, width: number, height: number) {
    this.width = width
    this.height = height
  }
} as typeof DOMRect
Element.prototype.setPointerCapture = () => {}
