/** A handful of line icons, all on a 24 × 24 grid. */
const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  back: 'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3',
  trick: 'M4 6.500 11 4l4.500 12.500-7 2.500zM14.500 6H20v13h-6',
  close: 'M6 6l12 12M18 6 6 18',
  next: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  yes: 'M5 12.500 10 17.500 19.500 7',
  no: 'M7 7l10 10M17 7 7 17',
  dot: 'M12 11.900v.2',
} as const;

export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg class="pl-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
