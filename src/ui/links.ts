/** Where the other pages live. The build fills this in; in tests and development it falls back to local files. */
export const links: Record<string, string> =
  typeof __LINKS__ === 'undefined'
    ? Object.fromEntries(
        ['index', 'karo', 'herz', 'pik', 'kreuz', 'kontra', 'grand', 'ouvert', 'ramsch'].map((id) => [
          id,
          `./${id}.html`,
        ]),
      )
    : __LINKS__;
