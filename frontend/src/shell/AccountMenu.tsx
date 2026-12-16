import { LogOut } from "lucide-react"

import { useMe, useSignOut } from "@/access/useAccess"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/** The first letters of the first two words of a name or an e-mail address. */
const initialsOf = (name: string) =>
  name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("")

/** Who is signed in, and the way out. */
export function AccountMenu() {
  const { data: me } = useMe()
  const signOut = useSignOut()
  if (!me) {
    return null
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            aria-label="Account"
            title={me.email}
            className="size-9 p-0"
          />
        }
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">
          {initialsOf(me.name || me.email)}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block truncate text-foreground">{me.name}</span>
            <span className="block truncate">{me.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {/* It stays open, to say it when signing out does not work. */}
        <DropdownMenuItem
          closeOnClick={false}
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          <LogOut />
          Sign out
        </DropdownMenuItem>
        {signOut.error && (
          <p role="alert" className="px-2 py-1 text-xs text-destructive">
            {signOut.error.message}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
