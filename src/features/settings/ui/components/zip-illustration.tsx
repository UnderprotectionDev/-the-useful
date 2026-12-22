// Paper 16.1: a document with a zip fastener.
const teeth = [16, 21, 26, 31, 36, 41, 46, 51];

export const ZipIllustration = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 128 144"
    className="h-36 w-32 stroke-[#929292] stroke-[1.5]"
    strokeLinejoin="round"
  >
    <path
      d="M12 2H94L116 24V134A8 8 0 0 1 108 142H20A8 8 0 0 1 12 134Z"
      className="fill-popover"
    />
    <path d="M94 2V18A6 6 0 0 0 100 24H116Z" className="fill-[#414141]" />
    <g className="fill-sidebar-foreground stroke-none">
      {teeth.map((y, index) => (
        <rect
          key={y}
          x={index % 2 === 0 ? 56 : 64}
          y={y}
          width="8"
          height="2"
          rx="1"
        />
      ))}
      <rect x="62" y="66" width="4" height="5" rx="1.5" />
    </g>
    <rect
      x="58"
      y="58"
      width="12"
      height="16"
      rx="3"
      className="fill-none stroke-sidebar-foreground"
    />
    <text
      x="64"
      y="122"
      textAnchor="middle"
      className="fill-foreground stroke-none font-sans text-[24px] font-bold"
    >
      ZIP
    </text>
  </svg>
);
