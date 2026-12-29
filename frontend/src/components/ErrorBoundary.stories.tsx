import type { Meta, StoryObj } from "@storybook/react-vite"

import { ErrorBoundary } from "@/components/ErrorBoundary"

/** Around the whole app: what there is to see when a page throws an error while it is drawn. */
const meta: Meta<typeof ErrorBoundary> = {
  title: "Feedback/ErrorBoundary",
  component: ErrorBoundary,
}
export default meta
type Story = StoryObj<typeof ErrorBoundary>

function Broken(): never {
  throw new Error("The drawing has no bounds.")
}

export const Default: Story = { args: { children: "The page itself." } }
export const WithAnError: Story = { args: { children: <Broken /> } }
