/** Is there room for a second column? The same width as in the style sheets, and no on the server, which has no screen. */
export const isWide = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(min-width: 860px)').matches;
