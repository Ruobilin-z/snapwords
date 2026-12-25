export function EmptySceneIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 360 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="一张贴着英文标签的桌面照片插画"
    >
      <defs>
        <linearGradient id="es-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F7F1E2" />
          <stop offset="1" stopColor="#EADFC8" />
        </linearGradient>
        <filter id="es-shadow" x="-30%" y="-30%" width="170%" height="180%">
          <feDropShadow dx="0" dy="12" stdDeviation="12" floodColor="#041B15" floodOpacity="0.32" />
        </filter>
      </defs>

      {/* 背景光晕 */}
      <circle cx="292" cy="48" r="34" fill="#F5C84C" opacity="0.16" />
      <circle cx="48" cy="204" r="46" fill="#F5C84C" opacity="0.09" />

      {/* 照片本体 */}
      <g filter="url(#es-shadow)" transform="rotate(-4 180 125)">
        <rect x="54" y="22" width="252" height="204" rx="24" fill="#FBF7EC" />
        <rect x="64" y="32" width="232" height="164" rx="16" fill="url(#es-wall)" />
        {/* 窗户 */}
        <rect x="86" y="48" width="76" height="70" rx="10" fill="#D7E9DE" />
        <rect x="86" y="48" width="76" height="70" rx="10" stroke="#FFFFFF" strokeWidth="5" />
        <path d="M124 48v70M86 83h76" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
        <circle cx="144" cy="63" r="8" fill="#F5C84C" />

        {/* 桌面 */}
        <rect x="64" y="148" width="232" height="48" rx="0" fill="#C58D5B" />
        <rect x="64" y="148" width="232" height="7" fill="#D8A576" />
        <path d="M64 183h232" stroke="#AF7748" strokeWidth="1.5" opacity="0.5" />

        {/* 书 */}
        <rect x="75" y="140" width="77" height="10" rx="3" fill="#1E6B54" />
        <rect x="81" y="130" width="66" height="10" rx="3" fill="#F5C84C" />
        <rect x="78" y="120" width="72" height="10" rx="3" fill="#E77B5D" />
        <rect x="88" y="133" width="24" height="3" rx="1.5" fill="#FBF7EC" opacity="0.8" />

        {/* 马克杯 */}
        <path d="M177 128c12-2 18 3 18 11s-8 13-18 11" stroke="#F5C84C" strokeWidth="8" strokeLinecap="round" />
        <rect x="142" y="112" width="42" height="40" rx="10" fill="#F5C84C" />
        <rect x="142" y="112" width="42" height="11" rx="5.5" fill="#F9DC84" />
        <path d="M156 103c-4-6 4-8 0-14M170 103c-4-6 4-8 0-14" stroke="#FBF7EC" strokeWidth="3" strokeLinecap="round" opacity="0.85" />

        {/* 盆栽 */}
        <path d="M254 120c-19-18-20-39 3-54 9 18 12 35-3 54Z" fill="#2C8267" />
        <path d="M258 122c17-15 37-13 46 8-19 7-34 4-46-8Z" fill="#48A17E" />
        <path d="M257 126c-3-21 4-34 14-43 7 18 3 32-14 43Z" fill="#7BC39C" />
        <path d="M257 119c2-19 8-32 14-39" stroke="#1D5B47" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M236 134h42l-7 21c-2 6-7 9-13 9h-3c-6 0-11-3-13-9l-6-21Z" fill="#E77B5D" />
        <rect x="232" y="128" width="50" height="10" rx="5" fill="#F08D70" />

        {/* 标签：cup */}
        <circle cx="164" cy="104" r="4.5" fill="#F5C84C" stroke="#10382E" strokeWidth="2" />
        <path d="M161 100 140 75" stroke="#10382E" strokeWidth="1.5" strokeDasharray="3 4" strokeLinecap="round" />
        <rect x="80" y="58" width="67" height="25" rx="9" fill="#FFFFFF" />
        <text x="92" y="75" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="13" fill="#10382E">cup</text>
        <circle cx="134" cy="70.5" r="7" fill="#F5C84C" />
        <path d="M131.5 68.5c1.6-1.6 3.8-1.2 4.6.2-.8 1.4-3 1.8-4.6.2Zm0 4.8v-3.2c1.8 1.7 3.6 1.7 4.6 0v3" stroke="#10382E" strokeWidth="1.2" strokeLinecap="round" />

        {/* 标签：book */}
        <circle cx="114" cy="136" r="4.5" fill="#F5C84C" stroke="#10382E" strokeWidth="2" />
        <path d="M110 132 88 111" stroke="#10382E" strokeWidth="1.5" strokeDasharray="3 4" strokeLinecap="round" />
        <rect x="70" y="99" width="57" height="23" rx="9" fill="#10382E" />
        <text x="81" y="115" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="12" fill="#FBF7EC">book</text>

        {/* 标签：plant */}
        <circle cx="258" cy="142" r="4.5" fill="#F5C84C" stroke="#10382E" strokeWidth="2" />
        <path d="M262 145 285 163" stroke="#10382E" strokeWidth="1.5" strokeDasharray="3 4" strokeLinecap="round" />
        <rect x="268" y="156" width="60" height="25" rx="9" fill="#FFFFFF" transform="rotate(4 268 156)" />
        <text x="280" y="173" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="13" fill="#10382E" transform="rotate(4 280 173)">plant</text>
      </g>

      {/* 闪光点缀 */}
      <path d="M38 55l3.2 9.4L51 68l-9.8 3.6L38 81l-3.2-9.4L25 68l9.8-3.6L38 55Z" fill="#F5C84C" />
      <path d="M326 182l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Z" fill="#F5C84C" opacity="0.9" />
      <circle cx="324" cy="30" r="4" fill="#FBF7EC" opacity="0.6" />
      <circle cx="22" cy="140" r="3.5" fill="#FBF7EC" opacity="0.4" />
    </svg>
  )
}

export function EmptyStarIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 300 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="星星单词卡插画"
    >
      <defs>
        <filter id="st-shadow" x="-30%" y="-30%" width="170%" height="180%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#041B15" floodOpacity="0.28" />
        </filter>
      </defs>
      <circle cx="150" cy="106" r="86" fill="#F5C84C" opacity="0.1" />
      <g filter="url(#st-shadow)">
        <rect x="76" y="54" width="128" height="122" rx="22" fill="#FBF7EC" transform="rotate(-7 140 115)" />
        <rect x="98" y="42" width="128" height="122" rx="22" fill="#F4EEDF" transform="rotate(5 162 103)" />
        <g transform="rotate(5 162 103)">
          <path
            d="M162 66l13.4 26.1 28.8 4.2-20.8 20.4 4.9 28.7L162 132l-25.7 13.4 4.9-28.7-20.8-20.4 28.8-4.2L162 66Z"
            fill="#F5C84C"
            stroke="#10382E"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <rect x="116" y="149" width="58" height="8" rx="4" fill="#D9CEB8" />
          <rect x="130" y="163" width="30" height="6" rx="3" fill="#E5DBC8" />
        </g>
      </g>
      <g transform="rotate(-8 60 151)">
        <rect x="24" y="138" width="75" height="27" rx="10" fill="#10382E" />
        <text x="36" y="156" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="13" fill="#FBF7EC">hello</text>
      </g>
      <g transform="rotate(7 244 150)">
        <rect x="196" y="136" width="82" height="27" rx="10" fill="#FFFFFF" />
        <text x="208" y="154" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="13" fill="#10382E">bright</text>
      </g>
      <path d="M246 54l2.7 8 8 2.7-8 2.7-2.7 8-2.7-8-8-2.7 8-2.7 2.7-8Z" fill="#F5C84C" />
      <path d="M44 80l2 5.8 5.8 2-5.8 2-2 5.8-2-5.8-5.8-2 5.8-2 2-5.8Z" fill="#F5C84C" opacity="0.85" />
      <circle cx="262" cy="100" r="3.5" fill="#FBF7EC" opacity="0.5" />
    </svg>
  )
}
