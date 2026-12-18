import type { Decorator, Preview } from "@storybook/react-vite"
import { useLayoutEffect, type ReactNode } from "react"

import "../src/index.css"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useApplyTheme, useTheme, type Theme } from "@/settings/useTheme"

/** Light or dark the way the app does it: by its own setting, so that a canvas or a colour from code follows too. */
function Themed({ theme, children }: { theme: Theme; children: ReactNode }) {
  const [, changeTheme] = useTheme()
  useLayoutEffect(() => changeTheme(() => theme), [theme, changeTheme])
  useApplyTheme()
  return children
}

const withApp: Decorator = (Story, { globals }) => (
  <Themed theme={globals.theme ?? "light"}>
    <TooltipProvider delay={400}>
      <Story />
    </TooltipProvider>
  </Themed>
)

const preview: Preview = {
  decorators: [withApp],
  globalTypes: {
    theme: {
      description: "Light or dark",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark", title: "Dark", icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light" },
  parameters: {
    layout: "padded",
    controls: { expanded: true },
    backgrounds: { disable: true },
    options: {
      storySort: {
        order: ["Foundations", "Form controls", "Layout", "Simulation"],
      },
    },
  },
}

export default preview
