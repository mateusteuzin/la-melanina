import "./holiday.css";

// Keep festive details inside the hero, away from the schedule.
export function HolidaySeason() {
  return (
    <svg className="lm-holiday" viewBox="0 0 176 276" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="lm-ruby" cx=".29" cy=".21" r=".84">
          <stop stopColor="#ffb399" />
          <stop offset=".17" stopColor="#e24b40" />
          <stop offset=".56" stopColor="#a41e21" />
          <stop offset=".89" stopColor="#500a0e" />
          <stop offset="1" stopColor="#a84428" />
        </radialGradient>
        <radialGradient id="lm-gilt" cx=".29" cy=".24" r=".82">
          <stop stopColor="#fffcea" />
          <stop offset=".24" stopColor="#ffd692" />
          <stop offset=".58" stopColor="#d39249" />
          <stop offset=".92" stopColor="#79431a" />
          <stop offset="1" stopColor="#dfa14f" />
        </radialGradient>
        <path id="lm-glint" d="M0 -12 Q1 -1 8 0 Q1 1 0 12 Q-1 1 -8 0 Q-1 -1 0 -12" fill="#ffdf9d" />
        <g id="lm-cap" stroke="#f3cd7e" strokeWidth="1.2">
          <circle cy="-32" r="3" />
          <rect x="-6" y="-29" width="12" height="6" rx="1" fill="#b8813c" />
          <path d="M-3 -28v4 M0 -28v4 M3 -28v4" />
        </g>
      </defs>
      <path d="M38 0V91 M86 0V165 M137 0V70" stroke="#f5d297" opacity=".8" />
      <g transform="translate(38 115) scale(.73)">
        <use href="#lm-cap" />
        <circle r="25" fill="url(#lm-gilt)" />
        {[-1, 1].map((i) => (
          <path
            key={i}
            d="M0 -24Q30 0 0 24 Q14 0 0 -24"
            transform={"scale(" + i + " 1)"}
            stroke="#fff0c0"
            opacity=".55"
          />
        ))}
      </g>
      <g transform="translate(86 199)">
        <use href="#lm-cap" />
        <circle r="25" fill="url(#lm-ruby)" />
        <g stroke="#ffe4b5" strokeWidth="1.1" opacity=".87" transform="translate(-3 -1)">
          {Array.from({ length: 6 }, (_, i) => (
            <path key={i} transform={"rotate(" + i * 60 + ")"} d="M0 0V-15M-4 -12L0 -8L4 -12" />
          ))}
        </g>
      </g>
      <path fill="url(#lm-gilt)" d="M137 68l5 14 15 1-12 9 4 15-12-9-13 9 5-15-12-9 15-1Z" />
      <use href="#lm-glint" x="50" y="170" />
      <use href="#lm-glint" x="130" y="141" />
      <use href="#lm-glint" x="78" y="63" />
      <use href="#lm-glint" x="109" y="239" />
      <use href="#lm-glint" x="28" y="222" />
    </svg>
  );
}
