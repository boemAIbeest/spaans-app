// Olijftak als stil beeldmerk van de app. De blaadjes liggen langs één tak.
const LEAVES = [[34, 150, -62], [52, 118, 28], [66, 112, -78], [88, 88, 18], [104, 84, -88], [128, 64, 6], [146, 64, -98], [170, 50, -14]];

export default function Olive({ className = '' }) {
  return (
    <svg viewBox="0 0 220 190" className={className} fill="currentColor" aria-hidden>
      <path d="M12 184C40 120 96 66 196 42" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      {LEAVES.map(([x, y, a]) => <path key={x} transform={`translate(${x} ${y}) rotate(${a})`} d="M0 0C12-13 34-13 48 0 34 11 12 11 0 0Z" />)}
      <ellipse cx="80" cy="128" rx="10" ry="13" transform="rotate(-24 80 128)" />
      <ellipse cx="142" cy="92" rx="10" ry="13" transform="rotate(-24 142 92)" />
    </svg>
  );
}
