import { defineConfig } from 'vitest/config'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the build also works under a GitHub Pages subpath.
  base: './',
  // src/tmpamp holds local design experiments (long simulation sweeps), not tests of the editor.
  test: { exclude: [...configDefaults.exclude, 'src/tmpamp/**'] },
})
