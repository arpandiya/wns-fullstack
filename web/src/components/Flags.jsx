export const NepalFlag = () => (
  <svg viewBox="0 0 82 100" role="img" aria-label="Flag of Nepal" className="h-10 w-9 shrink-0">
    <path d="M4 4 L76 48 L32 48 L78 96 L4 96 Z" fill="#dc143c" stroke="#003893" strokeWidth="6" strokeLinejoin="round" />
    <path d="M14 33 a13 13 0 0 0 26 0 a16 11 0 0 1 -26 0 Z" fill="#fff" />
    <circle cx="27" cy="33" r="5" fill="#fff" />
    <path d="M27 60 l4 9 9 -4 -4 9 9 4 -9 4 4 9 -9 -4 -4 9 -4 -9 -9 4 4 -9 -9 -4 9 -4 -4 -9 9 4 Z" fill="#fff" />
  </svg>
);

const STARS = [[45, 7, 2.4], [39, 14, 2.4], [52, 12, 2], [45, 23, 2.8]];

export const NzFlag = () => (
  <svg viewBox="0 0 60 30" role="img" aria-label="Flag of New Zealand" className="h-5 w-10 shrink-0">
    <path fill="#012169" d="M0 0h60v30H0z" />
    <path d="M0 0 L30 15 M30 0 L0 15" stroke="#fff" strokeWidth="3" />
    <path d="M0 0 L30 15 M30 0 L0 15" stroke="#c8102e" strokeWidth="1.2" />
    <path d="M15 0v15M0 7.500h30" stroke="#fff" strokeWidth="5" />
    <path d="M15 0v15M0 7.500h30" stroke="#c8102e" strokeWidth="3" />
    {STARS.map(([x, y, r]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#c8102e" stroke="#fff" strokeWidth="0.8" />
    ))}
  </svg>
);
