/** The finished pages as HTML: elements where they are allowed, attributes with values that exist, ids only once. */
import { defineConfig } from 'html-validate'

export default defineConfig({
  root: true,
  extends: ['html-validate:recommended'],
  rules: {
    // Positions and sizes are computed. The security policy allows each of them by its hash.
    'no-inline-style': 'off',
    // An aside inside a section is no landmark of the page, so it needs no name.
    'unique-landmark': 'off',
    // Vue writes <input>, but an empty shape in a drawing as <path/>.
    'void-style': 'off',
    // Our groups of buttons have a label (aria-label) instead of a legend.
    'wcag/h71': 'off',
  },
})
