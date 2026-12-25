/** The big word on the beer mat of a result: German, as it is said at the table, with what it means under it. */
export const Headline = ({ de, en }: { de: string; en: string }) => (
  <h2 class="pl-headline" tabIndex={-1}>
    <span lang="de">{de}</span> <small>{en}</small>
  </h2>
);
