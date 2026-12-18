import type { StorybookConfig } from "@storybook/react-vite"

/** The catalogue of the components, apart from the app. It uses vite.config.ts, so the same aliases and Tailwind. */
const config: StorybookConfig = {
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  framework: "@storybook/react-vite",
  core: { disableTelemetry: true },
}

export default config
