import { Check, Copy } from "lucide-react"
import { useState } from "react"

import { ConnectionList } from "@/access/ConnectionList"
import { IconButton } from "@/components/IconButton"

/** Which AI assistants can work on the designs, and how to connect one. */
export function AssistantsSettings() {
  const address = `${window.location.origin}/api/mcp`
  return (
    <>
      <section className="space-y-2">
        <h3 className="font-medium">Connect</h3>
        <p>In Claude Code, then choose /mcp to allow it:</p>
        <Copyable
          text={`claude mcp add --transport http manhattan ${address}`}
        />
        <p>In another assistant, add an MCP server with this address:</p>
        <Copyable text={address} />
      </section>
      <section className="space-y-2">
        <h3 className="font-medium">Connected</h3>
        <ConnectionList />
      </section>
    </>
  )
}

function Copyable({ text }: { text: string }) {
  const [isCopied, setIsCopied] = useState(false)
  return (
    <div className="flex items-center gap-1 rounded-md bg-muted py-1 pr-1 pl-3">
      <code className="min-w-0 flex-1 overflow-x-auto text-xs whitespace-nowrap">
        {text}
      </code>
      <IconButton
        label={isCopied ? "Copied" : "Copy"}
        onClick={() =>
          void navigator.clipboard.writeText(text).then(() => setIsCopied(true))
        }
      >
        {isCopied ? <Check /> : <Copy />}
      </IconButton>
    </div>
  )
}
