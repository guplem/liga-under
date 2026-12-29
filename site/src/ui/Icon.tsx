// Line icons on a 24 grid, drawn for this site. They are decoration: the words are always next to them.
const PATHS = {
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21',
  pin: 'M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11zM12 7.7a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3v5M15.5 3v5',
  camera: 'M4 4h16v16H4zM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6zM17 7h.01',
  share: 'M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v8.5h14V12',
  check: 'M4.5 12.5 10 18 20 6.5',
  cross: 'M5.5 5.5l13 13M18.5 5.5l-13 13',
  next: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  trophy: 'M7.5 4h9v6a4.5 4.5 0 0 1-9 0zM7.5 5.5H4V8a3.5 3.5 0 0 0 3.7 3.5M16.5 5.5H20V8a3.5 3.5 0 0 1-3.7 3.5M12 14.5V18M8 20.5h8M9.5 18h5v2.5h-5z',
  warning: 'M12 3.5 22 20.5H2zM12 10v5M12 17.8v.2',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  print: 'M7 9V3.5h10V9M7 17H4V9h16v8h-3M7 14h10v6.5H7z',
  file: 'M6 3h8.5L19 7.5V21H6zM14 3v5h5M9 13h6.5M9 16.5h6.5',
  edit: 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5 17.5 10',
  plus: 'M12 4.5v15M4.5 12h15',
  cloud: 'M7 18.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.3 9.6 4.5 4.5 0 0 1 17 18.5z',
  play: 'M7 4.5 19 12 7 19.5z',
  undo: 'M8.5 5 4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-3',
  mail: 'M3.5 5.5h17v13h-17zM3.5 7l8.5 6 8.5-6',
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" style="flex:none">
      <path d={PATHS[name]} />
    </svg>
  );
}
