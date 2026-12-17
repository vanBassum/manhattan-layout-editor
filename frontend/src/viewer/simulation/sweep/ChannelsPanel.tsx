import { cn } from "cn"
import { ChevronDown, Plus } from "lucide-react"

import { IconButton } from "@/components/IconButton"
import { useStored } from "@/settings/useStored"
import { ChannelCard } from "@/viewer/simulation/sweep/ChannelCard"
import type { Look } from "@/viewer/simulation/sweep/looks"
import {
  isCollector,
  type SweepChannel,
  type SweepSetup,
} from "@/viewer/simulation/sweep/sweep"

interface Props {
  channels: SweepChannel[]
  looks: Look[]
  readings: SweepSetup["readings"]
  /** The largest value of each channel, to offer scales that fit. */
  sizes: (number | null)[]
  /** The reading of the channel whose axis is on the left. */
  first: string | null
  isLog: boolean
  isDark: boolean
  /** Null when nothing can be changed. */
  onChange: ((channels: SweepChannel[]) => void) | null
  onLook: (reading: string, update: Partial<Look>) => void
  onFirst: (reading: string) => void
}

/** The backend takes no more. */
const maxChannels = 8

/** What is looked at, and how each of those looks. */
export function ChannelsPanel({
  channels,
  looks,
  readings,
  sizes,
  first,
  isLog,
  isDark,
  onChange,
  onLook,
  onFirst,
}: Props) {
  const [isOpen, changeIsOpen] = useStored("sweep.channels-open", true)
  const isUsed = (name: string) =>
    channels.some(({ reading }) => reading === name)
  const free = readings.find(({ name }) => !isUsed(name))

  return (
    <section aria-label="Channels" className="shrink-0 border-t">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => changeIsOpen((open) => !open)}
        className="flex h-9 items-center gap-1.5 px-3 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <ChevronDown
          className={cn(
            "size-3.5 text-muted-foreground",
            !isOpen && "-rotate-90"
          )}
        />
        Channels
      </button>
      <div className="flex max-h-64 flex-wrap items-start gap-2 overflow-y-auto px-3 pb-3">
        {channels.map((channel, k) => (
          <ChannelCard
            key={channel.reading}
            name={`CH${k + 1}`}
            channel={channel}
            look={looks[k]}
            readings={readings.filter(
              ({ name }) => name === channel.reading || !isUsed(name)
            )}
            size={sizes[k]}
            isFirst={first === channel.reading}
            isOpen={isOpen}
            isLog={isLog}
            isDark={isDark}
            onChange={
              onChange &&
              ((next) =>
                onChange(
                  channels.flatMap((c) => (c !== channel ? [c] : (next ?? [])))
                ))
            }
            onLook={(update) => onLook(channel.reading, update)}
            onFirst={() => onFirst(channel.reading)}
          />
        ))}
        {channels.length < maxChannels && free && (
          <IconButton
            label="Add a channel"
            variant="outline"
            disabled={!onChange}
            onClick={() =>
              onChange?.([
                ...channels,
                { reading: free.name, isAbsolute: isCollector(free.name) },
              ])
            }
          >
            <Plus />
          </IconButton>
        )}
      </div>
    </section>
  )
}
