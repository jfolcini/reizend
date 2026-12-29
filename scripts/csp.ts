/**
 * The Content-Security-Policy of a page that stands on its own: it may run its own script, use its own styles, show its
 * own fonts and its icon, and start its own worker. Everything else is off, above all the network, so a page cannot load
 * anything and cannot tell anybody anything, whatever gets into it.
 *
 * Hashes instead of 'unsafe-inline': the browser compares the text between the tags byte by byte and runs nothing else.
 */
import { createHash } from 'node:crypto'

export interface PageParts {
  /** Text between <script> and </script>. */
  script: string
  /** Text between <style> and </style>. */
  style: string
  /** The pre-rendered markup. Only its style="…" attributes matter here. */
  markup: string
}

const hash = (text: string): string =>
  `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`

/** The characters that Vue and the page template write as entities. The ampersand comes last. */
const decode = (attribute: string): string =>
  attribute
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')

/** Different values of the style attributes in some markup, as the browser reads them. */
export const styleAttributes = (markup: string): string[] =>
  [...new Set([...markup.matchAll(/\sstyle="([^"]*)"/g)].map((m) => decode(m[1] ?? '')))].toSorted()

export function contentSecurityPolicy({ script, style, markup }: PageParts): string {
  // Styles set by the script later (element.style) need no permission; the ones in the markup need a hash each.
  const inline = styleAttributes(markup).map(hash)
  return [
    "default-src 'none'",
    `script-src ${hash(script)}`,
    ['style-src', hash(style), ...(inline.length > 0 ? ["'unsafe-hashes'", ...inline] : [])].join(
      ' ',
    ),
    'font-src data:',
    'img-src data:',
    'worker-src blob:',
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}
