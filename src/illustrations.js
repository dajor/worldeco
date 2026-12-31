export function countryArt(countryId) {
  if (countryId === 'kyborien') {
    return `<svg viewBox="0 0 360 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="360" height="170" fill="#efe3c4"/><circle cx="288" cy="36" r="24" fill="#e7ad45" class="pulse-soft"/>
      <path d="M0 116 95 72 190 104 275 64 360 92V170H0Z" fill="#a6bd78"/>
      <path d="M0 135 120 96 240 126 360 98V170H0Z" fill="#85a464"/>
      <path d="M170 170C195 130 175 105 215 76L228 80C192 112 214 136 190 170Z" fill="#65a9b7"/>
      <g transform="translate(52 100)"><polygon points="0,14 28,0 56,14 28,29" fill="#d99a54"/><polygon points="4,14 28,3 52,14 28,24" fill="#b65b3c"/><polygon points="10,17 46,17 46,40 10,40" fill="#e9d5a5"/><polygon points="46,17 52,14 52,36 46,40" fill="#c2a675"/></g>
      <g transform="translate(116 112)"><polygon points="0,12 22,1 44,12 22,23" fill="#b85c40"/><rect x="4" y="12" width="36" height="22" fill="#eadab4"/><rect x="40" y="12" width="4" height="22" fill="#bda574"/></g>
      <g stroke="#6f874c" stroke-width="2"><path d="M22 145v-24m0 10-8-8m8 8 8-9"/><path d="M268 150v-30m0 12-10-9m10 9 10-10"/><path d="M300 154v-26m0 10-8-7m8 7 8-8"/></g>
      <g fill="#f4efe1" stroke="#6f5c43" stroke-width=".7"><ellipse cx="245" cy="140" rx="7" ry="4"/><ellipse cx="262" cy="144" rx="7" ry="4"/><ellipse cx="280" cy="138" rx="6" ry="3.5"/></g>
    </svg>`;
  }
  if (countryId === 'kybinnien') {
    return `<svg viewBox="0 0 360 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="360" height="170" fill="#d8ebe9"/><circle cx="70" cy="36" r="24" fill="#f0bd58" opacity=".85"/>
      <path d="M0 128 360 104V170H0Z" fill="#78b2bd"/>
      <path d="M20 100 175 55 300 90 145 140Z" fill="#c5c9c4"/>
      <g transform="translate(112 52)"><rect x="0" y="24" width="38" height="38" fill="#9eaab0"/><polygon points="0,24 19,13 57,13 38,24" fill="#e3e6e3"/><polygon points="38,24 57,13 57,51 38,62" fill="#7f8c92"/><rect x="46" y="2" width="6" height="30" fill="#b68f79"/></g>
      <g transform="translate(184 40)" stroke="#d28b31" stroke-width="4" fill="none"><path d="M0 68V6h62"/><path d="M8 68 22 6M30 6h32" stroke-width="2"/><path d="M50 6v28" stroke="#5c676b" stroke-width="1.5"/></g>
      <g transform="translate(212 76)"><rect width="26" height="12" fill="#c9593f"/><rect x="28" y="-3" width="26" height="12" fill="#3c7891"/><rect x="56" width="26" height="12" fill="#daa63f"/></g>
      <g class="float-anim"><polygon points="275,53 318,62 310,68 268,59" fill="#f7f5ef"/><path d="M291 59 282 72 287 72 297 60" fill="#f7f5ef"/></g>
      <rect x="0" y="145" width="360" height="25" fill="#69a5b2"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 360 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="360" height="170" fill="#d7ece7"/><circle cx="304" cy="34" r="24" fill="#f1c25e" opacity=".9"/>
    <polygon points="22,122 180,52 338,120 178,170" fill="#b8cca4"/>
    <polygon points="52,113 174,63 290,110 170,153" fill="#c6cbc7"/>
    <g transform="translate(78 58)"><rect x="0" y="30" width="72" height="44" fill="#9ca9ad"/><polygon points="0,30 24,14 96,14 72,30" fill="#e6eae8"/><polygon points="72,30 96,14 96,58 72,74" fill="#849296"/><rect x="12" y="0" width="9" height="34" fill="#c7503c"/><rect x="32" y="-6" width="9" height="40" fill="#c7503c"/></g>
    <g fill="#f3f0e6"><rect x="196" y="50" width="26" height="68"/><rect x="232" y="38" width="30" height="80"/><rect x="270" y="65" width="22" height="53"/></g>
    <g fill="#5c8898"><rect x="201" y="57" width="16" height="5"/><rect x="201" y="70" width="16" height="5"/><rect x="201" y="83" width="16" height="5"/><rect x="238" y="47" width="18" height="5"/><rect x="238" y="61" width="18" height="5"/><rect x="238" y="75" width="18" height="5"/></g>
    <g stroke="#f4f4ee" stroke-width="4" fill="none" transform="translate(52 24)"><path d="M0 74V22" stroke="#dfe5e2" stroke-width="5"/><g class="spin-slow" style="transform-origin:0px 22px"><path d="M0 22 0-2M0 22 21 34M0 22-21 34" stroke-width="4"/></g></g>
    <path d="M0 152C80 140 160 162 360 138V170H0Z" fill="#75b1bb"/>
  </svg>`;
}

export function eventArt(event) {
  const tag = event.tag.toUpperCase();
  if (tag.includes('KLIMA') || tag.includes('KATASTROPHE')) {
    const isFlood = tag.includes('KATASTROPHE');
    return `<svg viewBox="0 0 780 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="780" height="210" fill="${isFlood ? '#c9e0e3' : '#f5d49d'}"/>
      ${isFlood ? '<g class="rain-fall" stroke="#4f8ea1" stroke-width="3" stroke-linecap="round"><path d="M120 20l-12 26m70-32-12 26m80-12-12 26m100-30-12 26m120-20-12 26m110-32-12 26m120 8-12 26"/></g>' : '<g transform="translate(620 52)"><circle r="38" fill="#e77a3d" class="pulse-soft"/><g class="spin-slow" stroke="#e7a23e" stroke-width="5"><path d="M0-58V-46M0 46v12M-58 0h12M46 0h12M-41-41l8 8m66 66 8 8m0-124-8 8m-66 66-8 8"/></g></g>'}
      <path d="M0 146Q130 118 250 146T520 142T780 132V210H0Z" fill="${isFlood ? '#5ea6b5' : '#a7b776'}"/>
      <path d="M0 172Q170 145 330 172T650 165T780 158V210H0Z" fill="${isFlood ? '#3d8ea4' : '#8fa464'}" opacity=".85"/>
      <g transform="translate(180 74)"><rect x="0" y="36" width="90" height="54" fill="#f4efe4"/><polygon points="-10,36 45,4 100,36" fill="#b95842"/><rect x="38" y="58" width="20" height="32" fill="#7c5a40"/></g>
      ${isFlood ? '<path d="M0 140Q120 130 240 142T480 138T780 136V210H0Z" fill="#4b9db0" opacity=".82"/>' : ''}
    </svg>`;
  }
  if (tag.includes('WIRTSCHAFT') || tag.includes('TECHNOLOGIE') || tag.includes('ARBEIT') || tag.includes('AUSSEN')) {
    return `<svg viewBox="0 0 780 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="780" height="210" fill="#dcebe6"/>
      <circle cx="655" cy="56" r="34" fill="#f1c365"/>
      <g transform="translate(110 62)"><rect x="0" y="52" width="180" height="78" fill="#9eafb2"/><polygon points="0,52 40,24 180,24 180,52" fill="#edf0ec"/><rect x="24" y="0" width="18" height="56" fill="#c95b43"/><rect x="60" y="10" width="18" height="46" fill="#c95b43"/><g fill="#5d7d89"><rect x="18" y="70" width="24" height="22"/><rect x="56" y="70" width="24" height="22"/><rect x="94" y="70" width="24" height="22"/><rect x="132" y="70" width="24" height="22"/></g></g>
      <g class="float-anim" transform="translate(430 36)"><path d="M0 115 40 75 75 92 155 10" fill="none" stroke="#2f8f68" stroke-width="12" stroke-linecap="round"/><path d="m130 10 28-2-2 28" fill="none" stroke="#2f8f68" stroke-width="12" stroke-linecap="round"/></g>
      <g transform="translate(585 118)"><rect width="54" height="26" fill="#d0832f"/><rect x="58" y="-8" width="54" height="26" fill="#3c7893"/></g>
    </svg>`;
  }
  if (tag.includes('POLITIK') || tag.includes('KONFLIKT')) {
    return `<svg viewBox="0 0 780 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="780" height="210" fill="#f1dfc8"/>
      <polygon points="120,120 290,42 460,120" fill="#d7cbb5"/><rect x="140" y="120" width="300" height="68" fill="#ede6d8"/>
      <g fill="#cbbda5">${[160,200,240,280,320,360,400].map(x => `<rect x="${x}" y="118" width="18" height="70"/>`).join('')}</g>
      <g transform="translate(500 44)" class="float-anim"><rect x="0" y="0" width="120" height="50" rx="5" fill="#c95340"/><text x="60" y="32" text-anchor="middle" font-family="IBM Plex Sans" font-weight="700" font-size="18" fill="#fff">WIR WOLLEN</text><path d="M10 50v75m100-75v75" stroke="#694d37" stroke-width="6"/></g>
      <g fill="#294b4c">${[520,560,600,640,680].map((x,i)=>`<circle cx="${x}" cy="${134+(i%2)*7}" r="11"/><rect x="${x-9}" y="${145+(i%2)*7}" width="18" height="40" rx="6"/>`).join('')}</g>
    </svg>`;
  }
  return `<svg viewBox="0 0 780 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="780" height="210" fill="#dfeee4"/>
    <circle cx="160" cy="96" r="54" fill="#70b48e" opacity=".25"/>
    <g transform="translate(118 52)" fill="none" stroke="#2f8f68" stroke-width="11" stroke-linecap="round"><path d="M58 8A52 52 0 0 1 110 58" class="float-anim"/><path d="m100 56 11 4 4-12"/><path d="M102 100A52 52 0 0 1 50 120"/><path d="m56 108-8 12 12 4"/><path d="M12 90A52 52 0 0 1 26 24"/></g>
    <g transform="translate(330 36)"><circle cx="80" cy="62" r="44" fill="#f2c46b" class="pulse-soft"/><circle cx="200" cy="72" r="34" fill="#4b93a3" class="float-anim"/><path d="M108 64h60" stroke="#2f6f68" stroke-width="5" stroke-dasharray="7 7"/></g>
    <g fill="#38785c">${[560,610,660,710].map((x,i)=>`<circle cx="${x}" cy="${80+i*13}" r="26"/><rect x="${x-6}" y="${100+i*13}" width="12" height="40" fill="#7c6345"/>`).join('')}</g>
  </svg>`;
}

export function coupArt(isCollapse = false) {
  return `<svg viewBox="0 0 740 215" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sirenGlow" x1="0" x2="1"><stop stop-color="#e75c42" stop-opacity=".05"/><stop offset=".5" stop-color="#ff7354" stop-opacity=".45"/><stop offset="1" stop-color="#e75c42" stop-opacity=".05"/></linearGradient></defs>
    <rect x="0" y="35" width="740" height="46" fill="url(#sirenGlow)" class="pulse-soft"/>
    <polygon points="180,126 350,52 520,126" fill="#3a2b2c"/><rect x="200" y="126" width="300" height="65" fill="#4b3837"/>
    <g fill="#2b2223">${[222,265,308,351,394,437,470].map(x => `<rect x="${x}" y="124" width="22" height="67"/>`).join('')}</g>
    ${isCollapse ? '<path d="M0 178 90 140 160 185 240 142 340 190 470 132 560 184 660 144 740 176V215H0Z" fill="#614438"/><g stroke="#d78d56" stroke-width="2"><path d="m230 128 12 22-10 24m260-44-14 20 8 22"/></g>' : `<g transform="translate(92 142)"><polygon points="0,20 36,0 96,10 116,30 110,46 8,44" fill="#35473b"/><rect x="45" y="-12" width="44" height="24" rx="4" fill="#425846"/><rect x="80" y="-3" width="52" height="7" fill="#2d3b31"/><circle cx="25" cy="43" r="13" fill="#1c2522"/><circle cx="85" cy="43" r="13" fill="#1c2522"/></g><g transform="translate(558 138)"><polygon points="0,20 36,0 96,10 116,30 110,46 8,44" fill="#35473b"/><rect x="45" y="-12" width="44" height="24" rx="4" fill="#425846"/><rect x="-14" y="-3" width="64" height="7" fill="#2d3b31"/><circle cx="25" cy="43" r="13" fill="#1c2522"/><circle cx="85" cy="43" r="13" fill="#1c2522"/></g>`}
    <g stroke="#df6a50" stroke-width="5" opacity=".8"><path d="M0 200h740" stroke-dasharray="22 12"/></g>
  </svg>`;
}

export function laurelSeal() {
  return `<svg class="laurel-seal" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" fill="none" stroke="#f7d88f" stroke-width="2"/><circle cx="50" cy="50" r="34" fill="rgba(255,255,255,.12)" stroke="#f7d88f" stroke-width="1"/><path d="M31 64c-9-13-6-30 7-37M69 64c9-13 6-30-7-37" fill="none" stroke="#f7d88f" stroke-width="3" stroke-linecap="round"/><path d="m50 31 5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1Z" fill="#f7d88f"/></svg>`;
}

export function systemArt(systemId) {
  if (systemId === 'usa') {
    return `<svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="usSky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2a5687"/><stop offset="1" stop-color="#8cb3cf"/></linearGradient></defs>
      <rect width="360" height="160" fill="url(#usSky)"/>
      <g opacity=".92" transform="translate(22 20)"><rect width="112" height="68" rx="4" fill="#f6f3ec"/><g fill="#c83d38">${[0,10,20,30,40,50,60].map(y => `<rect x="0" y="${y}" width="112" height="5.5"/>`).join('')}</g><rect width="48" height="38" fill="#264c84"/><g fill="#fff">${[8,18,28,38].map(x => [8,18,28].map(y => `<circle cx="${x}" cy="${y}" r="1.6"/>`).join('')).join('')}</g></g>
      <g transform="translate(158 56)"><rect x="0" y="42" width="180" height="50" fill="#214966" opacity=".35"/><rect x="14" y="24" width="24" height="68" fill="#d8e2e7"/><rect x="44" y="6" width="28" height="86" fill="#eff2f1"/><rect x="80" y="32" width="26" height="60" fill="#b8ccd8"/><rect x="114" y="-8" width="32" height="100" fill="#f4f3ec"/><polygon points="114,-8 130,-28 146,-8" fill="#2f5f91"/><rect x="152" y="20" width="20" height="72" fill="#d4e0e5"/></g>
      <g transform="translate(268 106)" class="float-anim"><circle r="13" fill="#f0c25b"/><path d="M-7 2 0-10 7 2" fill="none" stroke="#fff" stroke-width="2"/></g>
    </svg>`;
  }
  if (systemId === 'china') {
    return `<svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="cnSky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#a92423"/><stop offset="1" stop-color="#e04b38"/></linearGradient></defs>
      <rect width="360" height="160" fill="url(#cnSky)"/>
      <circle cx="288" cy="32" r="24" fill="#f3c64f" opacity=".85"/>
      <g transform="translate(34 24)" class="pulse-soft"><path d="m0 0 0 16" stroke="#f5d365" stroke-width="4"/><path d="M0 0c28-7 58 8 92 0v50c-34 8-64-7-92 0Z" fill="#d92e28" stroke="#f5d365" stroke-width="1"/><path d="m18 11 3 8 8 .5-6 5 2 8-7-4-7 4 2-8-6-5 8-.5Z" fill="#f7d255"/></g>
      <g fill="#f5d6c6" opacity=".9"><rect x="166" y="54" width="24" height="94"/><rect x="196" y="32" width="30" height="116"/><rect x="232" y="66" width="26" height="82"/><polygon points="270,148 270,46 292,22 314,46 314,148"/></g>
      <g stroke="#f0be48" stroke-width="2.5" fill="none" transform="translate(104 72)"><path d="M0 70V8h64"/><path d="M10 70 24 8M44 8v30" stroke-width="1.6"/></g>
      <rect x="0" y="140" width="360" height="20" fill="#6f1d1d" opacity=".45"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="360" height="160" fill="#dce8f6"/>
    <rect x="0" y="0" width="360" height="110" fill="#2c57a0"/>
    <g fill="#f5cd4a">${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<circle cx="${68 + Math.cos(a) * 27}" cy="${54 + Math.sin(a) * 27}" r="3.2"/>`; }).join('')}</g>
    <g transform="translate(166 42)" fill="#e8eef5"><polygon points="0,106 22,76 44,96 66,58 88,88 110,52 132,84 154,42 176,106"/><rect x="20" y="88" width="18" height="42"/><rect x="52" y="70" width="20" height="60"/><rect x="88" y="84" width="18" height="46"/><rect x="126" y="62" width="20" height="68"/></g>
    <path d="M0 126Q90 108 180 126T360 122V160H0Z" fill="#83b78e"/>
    <g transform="translate(282 96)" stroke="#f8fafc" stroke-width="3" fill="none"><path d="M0 48V12"/><g class="spin-slow" style="transform-origin:0px 12px"><path d="M0 12V-8M0 12l18 10M0 12l-18 10"/></g></g>
  </svg>`;
}
