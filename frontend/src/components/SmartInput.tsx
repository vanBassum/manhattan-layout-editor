import {
  Fragment,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"
import { flushSync } from "react-dom"

import {
  completeChoice,
  noCompletion,
  type Completion,
  type Suggestion,
} from "@/components/completion"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent } from "@/components/ui/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

interface Props {
  label: string
  value: string
  /** What counts as long as nothing is filled in. */
  placeholder?: string
  /** What is at the right in the field, for the text that is in it now. */
  unitOf?: (text: string) => string
  /** What can be put in the text at the caret. */
  complete?: (text: string, caret: number) => Completion
  /** In place of that, when the field is always one of these: they all show at once, and choosing one sets it. */
  choices?: Suggestion[]
  /** Why this text cannot be the value. Null when it can. */
  problemOf: (text: string) => string | null
  /** What the text comes down to, such as "= 500 mV". Null when it says so itself. */
  resultOf?: (text: string) => string | null
  isUnsaved?: boolean
  /** Null when it cannot be changed. */
  onSet: ((text: string) => void) | null
}

/**
 * One line of text that helps while typing: the rest of the word in grey behind it, and below it a list of what fits
 * there. Tab takes it, the arrows go through the list and Escape closes it. A text that cannot be the value is
 * underlined in red; pointing at the field, or being in it, tells why, and what a formula gives.
 *
 * What was typed counts with Enter and when the field is left. Escape without a list gives the old value back.
 */
export function SmartInput({
  label,
  value,
  placeholder,
  unitOf = () => "",
  complete = () => noCompletion,
  choices,
  problemOf,
  resultOf = () => null,
  isUnsaved = false,
  onSet,
}: Props) {
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()
  const noteId = useId()
  const [typed, setTyped] = useState({ text: value, of: value })
  // What was typed was meant for the value it started from. Once that changes, the new value counts.
  if (typed.of !== value) setTyped({ text: value, of: value })
  const [caret, setCaret] = useState(0)
  const [isFocused, setIsFocused] = useState(false)
  const [isPointedAt, setIsPointedAt] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  /** The one in the list that was gone to with the arrows. Null when the list itself says which. */
  const [chosen, setChosen] = useState<number | null>(null)

  const { text } = typed
  const isTyped = text !== value
  const problem = problemOf(text.trim())
  // Until something is typed there is nothing to choose by.
  const { from, to, suggestions } = !isOpen
    ? noCompletion
    : !choices
      ? complete(text, caret)
      : isTyped
        ? completeChoice(text, choices)
        : { from: 0, to: text.length, suggestions: choices }
  const isListed =
    isFocused && isOpen && onSet !== null && suggestions.length > 0
  const word = text.slice(from, caret)
  const active = isListed ? (chosen ?? suggested()) : null
  const ghost =
    active !== null && isTyped && caret === text.length
      ? restOf(suggestions[active].text, word)
      : ""

  /** Where the list begins: at what it is now, or at the first that fits. Nowhere when nothing says what is meant. */
  function suggested(): number | null {
    if (choices && !isTyped) {
      const now = choices.findIndex((choice) => choice.text === value)
      return now < 0 ? null : now
    }
    return word.trim() === "" ? null : 0
  }

  function change(next: string, caret: number) {
    setTyped({ text: next, of: value })
    setCaret(caret)
    setChosen(null)
  }

  // The caret goes behind what was taken, once that is in the field.
  const toCaret = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (toCaret.current === null) return
    input.current!.setSelectionRange(toCaret.current, toCaret.current)
    toCaret.current = null
  })
  function take(suggestion: Suggestion) {
    const next = text.slice(0, from) + suggestion.text + text.slice(to)
    toCaret.current = from + suggestion.text.length
    // At once, as leaving the field sets what is in it then.
    flushSync(() => {
      change(next, from + suggestion.text.length)
      setIsOpen(false)
    })
  }
  /** A formula can go on after it; a choice is made. */
  function pick(suggestion: Suggestion) {
    take(suggestion)
    if (choices) input.current!.blur()
  }

  function leave() {
    const now = text.trim()
    if (now !== value && problem === null) onSet?.(now)
    setTyped({ text: value, of: value })
    setIsFocused(false)
    setIsOpen(false)
  }

  function open() {
    setIsOpen(true)
    setChosen(null)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const { key } = event
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault()
      if (!isListed) return open()
      const step = key === "ArrowDown" ? 1 : -1
      const start = active ?? (step === 1 ? -1 : suggestions.length)
      setChosen((start + step + suggestions.length) % suggestions.length)
    } else if (key === "Escape") {
      if (isListed) setIsOpen(false)
      else setTyped({ text: value, of: value })
    } else if (key === "Tab" && !event.shiftKey && active !== null) {
      const { text: next } = suggestions[active]
      // What is there already needs no Tab, so that goes on to the next field.
      if (next === text.slice(from, to)) return
      // A choice is made then, so with that too.
      if (!choices) event.preventDefault()
      take(suggestions[active])
    } else if (key === "Enter") {
      // A text that can be the value counts as it is, unless something else was gone to.
      if (active !== null && (chosen !== null || problem !== null)) {
        pick(suggestions[active])
      } else if (problem === null) {
        input.current!.blur()
      }
    }
  }

  const unit = text === "" ? "" : unitOf(text.trim())
  const note = problem ?? resultOf(text.trim())
  const tip = note ?? (isUnsaved ? "Not saved" : null)
  return (
    <Tooltip open={(isPointedAt || isFocused) && !isListed && tip !== null}>
      <TooltipTrigger
        render={<div />}
        className="relative"
        onPointerEnter={() => setIsPointedAt(true)}
        onPointerLeave={() => setIsPointedAt(false)}
      >
        <Input
          ref={input}
          role="combobox"
          aria-label={label}
          aria-autocomplete="both"
          aria-expanded={isListed}
          aria-controls={isListed ? listId : undefined}
          aria-activedescendant={
            active === null ? undefined : `${listId}-${active}`
          }
          aria-invalid={problem !== null}
          aria-describedby={note === null ? undefined : noteId}
          autoComplete="off"
          spellCheck={false}
          value={text}
          placeholder={placeholder}
          readOnly={!onSet}
          onChange={({ target }) => {
            change(target.value, target.selectionStart ?? target.value.length)
            setIsOpen(true)
          }}
          onSelect={({ currentTarget }) =>
            setCaret(currentTarget.selectionStart ?? 0)
          }
          onFocus={() => {
            setIsFocused(true)
            if (choices || value === "") open()
          }}
          onClick={({ currentTarget }) => {
            if (choices && !isTyped) {
              currentTarget.select()
              open()
            }
          }}
          onBlur={leave}
          onKeyDown={onKeyDown}
          className="read-only:opacity-60 aria-invalid:border-input aria-invalid:underline aria-invalid:decoration-destructive aria-invalid:decoration-wavy aria-invalid:decoration-1 aria-invalid:underline-offset-1 aria-invalid:ring-0 aria-invalid:focus-visible:border-ring aria-invalid:focus-visible:ring-2 aria-invalid:focus-visible:ring-ring/30 dark:aria-invalid:border-input"
          style={{ paddingRight: 8 + unit.length * 7 }}
        />
        {ghost !== "" && (
          // As the text itself: the same letters in the same place, so that it goes on where that ends.
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex items-center overflow-hidden border border-transparent px-2 pt-px text-sm whitespace-pre md:text-xs/relaxed"
          >
            <span className="invisible">{text}</span>
            <span className="text-muted-foreground/70">{ghost}</span>
          </div>
        )}
        {unit !== "" && (
          <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-muted-foreground">
            {unit}
          </span>
        )}
        {note !== null && (
          <span id={noteId} hidden>
            {note}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent side="top" className="pointer-events-none">
        {tip}
      </TooltipContent>
      <Popover open={isListed}>
        <PopoverContent
          anchor={input}
          align="start"
          initialFocus={false}
          finalFocus={false}
          className="max-h-64 w-auto max-w-80 min-w-(--anchor-width) gap-0 overflow-y-auto p-1"
        >
          <div
            role="listbox"
            id={listId}
            aria-label={`Suggestions for ${label}`}
          >
            {suggestions.map((suggestion, k) => (
              <Fragment key={suggestion.text}>
                {suggestion.group !== undefined &&
                  suggestion.group !== suggestions[k - 1]?.group && (
                    <div className="px-2 pt-1.5 pb-0.5 text-2xs text-muted-foreground">
                      {suggestion.group}
                    </div>
                  )}
                <Option
                  id={`${listId}-${k}`}
                  suggestion={suggestion}
                  isActive={k === active}
                  onPick={() => pick(suggestion)}
                />
              </Fragment>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </Tooltip>
  )
}

function Option({
  id,
  suggestion,
  isActive,
  onPick,
}: {
  id: string
  suggestion: Suggestion
  isActive: boolean
  onPick: () => void
}) {
  const element = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (isActive) element.current!.scrollIntoView?.({ block: "nearest" })
  }, [isActive])
  const { text, name = text, detail } = suggestion
  return (
    <div
      ref={element}
      id={id}
      role="option"
      aria-label={detail ? `${text}, ${detail}` : text}
      aria-selected={isActive}
      // The field keeps the focus: leaving it would set what is typed so far.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
      className="flex min-h-7 cursor-default items-center gap-4 rounded-md px-2 whitespace-nowrap select-none hover:bg-accent/60 aria-selected:bg-accent aria-selected:text-accent-foreground"
    >
      <span className="flex-1">{name}</span>
      {detail && (
        <span className="text-2xs text-muted-foreground tabular-nums">
          {detail}
        </span>
      )}
    </div>
  )
}

/** What is still to be typed of a suggestion. Empty when it does not begin with the word. */
const restOf = (suggestion: string, word: string) =>
  suggestion.toLowerCase().startsWith(word.toLowerCase())
    ? suggestion.slice(word.length)
    : ""
