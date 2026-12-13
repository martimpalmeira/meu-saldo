/** Decorative illustration for the auth screens: a phone with a growing balance and a coin. */
export function AuthIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 300" className={className} aria-hidden>
      <defs>
        <linearGradient id="ms-card" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="1" stopColor="#E6F4EE" stopOpacity="0.98" />
        </linearGradient>
      </defs>
      <ellipse cx="180" cy="278" rx="140" ry="12" fill="#000" opacity="0.12" />
      <rect x="95" y="18" width="170" height="250" rx="26" fill="#0E1412" opacity="0.92" />
      <rect x="105" y="30" width="150" height="226" rx="18" fill="url(#ms-card)" />
      <rect x="120" y="48" width="60" height="8" rx="4" fill="#5B6660" opacity="0.5" />
      <rect x="120" y="64" width="100" height="16" rx="5" fill="#17201C" />
      <rect x="120" y="96" width="120" height="70" rx="12" fill="#FFFFFF" />
      <rect x="132" y="142" width="14" height="14" rx="3" fill="#12805C" opacity="0.45" />
      <rect x="152" y="132" width="14" height="24" rx="3" fill="#12805C" opacity="0.6" />
      <rect x="172" y="120" width="14" height="36" rx="3" fill="#12805C" opacity="0.8" />
      <rect x="192" y="106" width="14" height="50" rx="3" fill="#12805C" />
      <path
        d="M134 132 L158 118 L178 112 L206 98"
        fill="none"
        stroke="#F2A93B"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {[180, 204, 228].map((y, i) => (
        <g key={y}>
          <circle
            cx="132"
            cy={y}
            r="8"
            fill={["#2563EB", "#C2410C", "#7C3AED"][i]}
            opacity="0.85"
          />
          <rect x="146" y={y - 5} width="50" height="6" rx="3" fill="#17201C" opacity="0.7" />
          <rect x="146" y={y + 3} width="30" height="4" rx="2" fill="#5B6660" opacity="0.4" />
          <rect
            x="210"
            y={y - 4}
            width="28"
            height="7"
            rx="3"
            fill={i === 1 ? "#15803D" : "#C93C3C"}
            opacity="0.8"
          />
        </g>
      ))}
      <g transform="translate(262 70)">
        <circle r="34" fill="#F2A93B" />
        <circle r="26" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="3" />
        <text
          y="9"
          textAnchor="middle"
          fontSize="26"
          fontWeight="700"
          fill="#17201C"
          fontFamily="inherit"
        >
          R$
        </text>
      </g>
      <g transform="translate(70 200)">
        <rect x="-38" y="-24" width="76" height="48" rx="12" fill="#FFFFFF" />
        <path
          d="M-20 6 L-6 -6 L4 2 L20 -12"
          fill="none"
          stroke="#12805C"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="-20" cy="6" r="4" fill="#F2A93B" />
      </g>
    </svg>
  )
}
