import Image from 'next/image'
import { homePhoto } from '../lib/homePhotos'

// Pictures for the homepage. Each slot shows a licensed photo from
// lib/homePhotos.js when one is set, otherwise a drawn inline-SVG
// illustration (no third-party request). Neither is presented as a real
// HexBridge project.

const C = {
  wallTop: '#f7f2ea',
  wallBottom: '#e9dfcf',
  floorTop: '#d9c4a3',
  floorBottom: '#c2a77f',
  plank: '#b99b72',
  cream: '#fbf8f2',
  linen: '#efe6d8',
  stone: '#e4d7c3',
  stoneDark: '#cbb99e',
  wood: '#c9a77b',
  woodDark: '#a8865c',
  sage: '#9cbf86',
  mint: '#bce29f',
  leaf: '#57a02b',
  leafDark: '#3b6e1d',
  lime: '#86c65c',
  ink: '#2b3a22',
}

// Shared gradients and a soft-shadow filter, namespaced by id.
function Defs({ id }) {
  return (
    <defs>
      <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={C.wallTop} />
        <stop offset="1" stopColor={C.wallBottom} />
      </linearGradient>
      <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={C.floorTop} />
        <stop offset="1" stopColor={C.floorBottom} />
      </linearGradient>
      <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f6fbef" />
        <stop offset="0.6" stopColor="#dcefc9" />
        <stop offset="1" stopColor="#c4e3a8" />
      </linearGradient>
      <linearGradient id={`${id}-reveal`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#d6c6ad" />
        <stop offset="1" stopColor="#eadfcd" />
      </linearGradient>
      <linearGradient id={`${id}-beam`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.7" />
        <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
      </linearGradient>
      <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#fff6dc" stopOpacity="0.95" />
        <stop offset="0.5" stopColor="#fff6dc" stopOpacity="0.35" />
        <stop offset="1" stopColor="#fff6dc" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${id}-boucle`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fdfbf7" />
        <stop offset="0.7" stopColor="#efe7da" />
        <stop offset="1" stopColor="#dfd3c1" />
      </linearGradient>
      <linearGradient id={`${id}-sage`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#b3d29c" />
        <stop offset="1" stopColor="#86ad6c" />
      </linearGradient>
      <linearGradient id={`${id}-stone`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f1e8da" />
        <stop offset="1" stopColor={C.stoneDark} />
      </linearGradient>
      <linearGradient id={`${id}-wood`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#d9bb90" />
        <stop offset="1" stopColor={C.woodDark} />
      </linearGradient>
      <linearGradient id={`${id}-vignette`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3b2d17" stopOpacity="0" />
        <stop offset="0.75" stopColor="#3b2d17" stopOpacity="0" />
        <stop offset="1" stopColor="#3b2d17" stopOpacity="0.12" />
      </linearGradient>
      <filter id={`${id}-soft`} x="-20%" y="-50%" width="140%" height="200%">
        <feGaussianBlur stdDeviation="6" />
      </filter>
      <filter id={`${id}-softer`} x="-20%" y="-50%" width="140%" height="200%">
        <feGaussianBlur stdDeviation="14" />
      </filter>
    </defs>
  )
}

function Room({ id, w, h, floorY }) {
  const planks = []
  for (let x = -40; x < w + 40; x += 34) planks.push(x)
  return (
    <>
      <rect width={w} height={h} fill={`url(#${id}-wall)`} />
      <rect y={floorY} width={w} height={h - floorY} fill={`url(#${id}-floor)`} />
      <g stroke={C.plank} strokeOpacity="0.35" strokeWidth="1">
        {planks.map((x) => (
          <line key={x} x1={x + (x - w / 2) * 0.05} y1={floorY} x2={x + (x - w / 2) * 0.6} y2={h} />
        ))}
      </g>
      <rect y={floorY - 6} width={w} height="6" fill="#f3ece0" />
      <rect y={floorY - 1} width={w} height="1.5" fill="#d8cab4" />
    </>
  )
}

// A view of greenery through a window or arch.
function Garden({ id, x, y, w, h }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={`url(#${id}-sky)`} />
      <g opacity="0.95">
        <ellipse cx={x + w * 0.2} cy={y + h * 0.72} rx={w * 0.38} ry={h * 0.22} fill="#a7d184" />
        <ellipse cx={x + w * 0.78} cy={y + h * 0.66} rx={w * 0.42} ry={h * 0.26} fill="#8cc26a" />
        <ellipse cx={x + w * 0.5} cy={y + h * 0.84} rx={w * 0.6} ry={h * 0.2} fill={C.lime} />
        <ellipse cx={x + w * 0.1} cy={y + h * 0.9} rx={w * 0.3} ry={h * 0.14} fill={C.leaf} opacity="0.7" />
      </g>
      <rect x={x} y={y} width={w} height={h} fill="#ffffff" opacity="0.12" />
    </g>
  )
}

function Plant({ x, y, s = 1, pot = 'ribbed' }) {
  const leaves = [
    [-14, -58, 9, 30, -28, C.leaf],
    [6, -70, 10, 36, 8, C.lime],
    [22, -56, 9, 30, 34, C.leaf],
    [-24, -40, 8, 24, -52, C.leafDark],
    [28, -38, 8, 24, 56, C.leafDark],
    [-4, -46, 8, 28, -6, C.leafDark],
    [14, -80, 7, 24, 18, C.leaf],
    [-10, -78, 7, 22, -18, C.lime],
  ]
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M2 -6 Q4 -40 6 -70" stroke={C.leafDark} strokeWidth="1.5" fill="none" />
      {leaves.map(([cx, cy, rx, ry, r, fill], i) => (
        <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} transform={`rotate(${r} ${cx} ${cy})`} />
      ))}
      {pot === 'ribbed' ? (
        <g>
          <path d="M-18 -8 H24 Q26 12 18 26 H-12 Q-20 12 -18 -8 Z" fill={C.linen} />
          {[-12, -6, 0, 6, 12, 18].map((rx) => (
            <line key={rx} x1={rx} y1="-6" x2={rx * 0.8} y2="24" stroke="#ded2bf" strokeWidth="1" />
          ))}
        </g>
      ) : (
        <path d="M-14 -6 H20 L16 18 H-10 Z" fill={C.stone} />
      )}
    </g>
  )
}

function Shadow({ id, cx, cy, rx, ry, opacity = 0.35 }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#6b5536" opacity={opacity} filter={`url(#${id}-soft)`} />
}

// Hero: a warm, sunlit living room with arched openings to a garden.
export function ArchHeroArt() {
  const id = 'gh-hero'
  return (
    <svg viewBox="0 0 400 500" role="img" aria-label="Illustration of a sunlit living room with arched openings and a curved sofa" className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
      <Defs id={id} />
      <Room id={id} w={400} h={500} floorY={350} />

      {/* Cove light along the ceiling */}
      <rect x="0" y="0" width="400" height="40" fill="#fffaf0" opacity="0.9" />
      <ellipse cx="200" cy="40" rx="230" ry="22" fill={`url(#${id}-glow)`} />

      {/* Arched openings with deep reveals and a garden view */}
      {[[22, 128], [272, 128]].map(([x]) => (
        <g key={x}>
          <path d={`M${x} 350 V176 A53 53 0 0 1 ${x + 106} 176 V350 Z`} fill={`url(#${id}-reveal)`} />
          <clipPath id={`${id}-arch-${x}`}>
            <path d={`M${x + 10} 350 V180 A43 43 0 0 1 ${x + 96} 180 V350 Z`} />
          </clipPath>
          <g clipPath={`url(#${id}-arch-${x})`}>
            <Garden id={id} x={x + 10} y={130} w={86} h={220} />
          </g>
          <path d={`M${x + 10} 350 L${x + 96} 350 L${x + 120} 500 L${x - 18} 500 Z`} fill={`url(#${id}-beam)`} opacity="0.45" />
        </g>
      ))}

      {/* Centre niche with ceramics and a wall glow */}
      <circle cx="200" cy="200" r="96" fill={`url(#${id}-glow)`} />
      <path d="M160 300 V196 A40 40 0 0 1 240 196 V300 Z" fill="#efe5d4" />
      <path d="M166 300 V198 A34 34 0 0 1 234 198 V300 Z" fill="#e7dbc7" />
      <rect x="166" y="248" width="68" height="4" fill="#d6c6ad" />
      <path d="M182 248 Q176 228 186 218 Q196 228 190 248 Z" fill={C.cream} stroke="#ddd0bc" />
      <ellipse cx="210" cy="240" rx="11" ry="8" fill={C.leafDark} opacity="0.85" />
      <rect x="206" y="240" width="8" height="8" fill="#d9c7a8" />

      {/* Sculptural pendant */}
      <line x1="200" y1="0" x2="200" y2="70" stroke="#bfae92" strokeWidth="1.2" />
      <ellipse cx="200" cy="86" rx="26" ry="18" fill="#fffaf0" stroke="#eadcc3" />
      <ellipse cx="200" cy="90" rx="44" ry="30" fill={`url(#${id}-glow)`} />

      {/* Tall plant in a ribbed planter */}
      <Shadow id={id} cx={52} cy={378} rx={30} ry={6} />
      <Plant x={50} y={352} s={1.25} />

      {/* Round rug */}
      <ellipse cx="200" cy="452" rx="190" ry="38" fill="#f1e9dc" />
      <ellipse cx="200" cy="452" rx="164" ry="29" fill="none" stroke="#e2d6c3" strokeWidth="2" />

      {/* Curved boucle sofa */}
      <Shadow id={id} cx={200} cy={428} rx={168} ry={12} opacity={0.45} />
      <path d="M44 384 Q42 318 128 310 H272 Q358 318 356 384 V408 Q356 424 336 424 H64 Q44 424 44 408 Z" fill={`url(#${id}-boucle)`} />
      <path d="M66 396 Q70 356 132 352 H268 Q330 356 334 396 V416 H66 Z" fill={C.cream} />
      <path d="M66 396 Q70 356 132 352 H268 Q330 356 334 396" fill="none" stroke="#e8dece" strokeWidth="2" />
      <rect x="86" y="324" width="50" height="38" rx="15" fill={`url(#${id}-sage)`} />
      <rect x="142" y="330" width="42" height="32" rx="13" fill="#f4ede2" stroke="#e5dacb" />
      <rect x="216" y="330" width="42" height="32" rx="13" fill="#e9dccb" />
      <rect x="264" y="324" width="50" height="38" rx="15" fill={C.mint} />

      {/* Two-tier travertine coffee table */}
      <Shadow id={id} cx={200} cy={470} rx={70} ry={8} opacity={0.4} />
      <ellipse cx="200" cy="430" rx="66" ry="14" fill={`url(#${id}-stone)`} />
      <ellipse cx="200" cy="428" rx="66" ry="13" fill="#f2e9db" />
      <path d="M170 432 Q166 460 176 470 H224 Q234 460 230 432 Z" fill={`url(#${id}-stone)`} />
      <rect x="168" y="418" width="26" height="6" rx="1.5" fill="#d9c7a8" />
      <rect x="171" y="413" width="22" height="5" rx="1.5" fill={C.sage} />
      <path d="M212 424 Q206 400 214 392 Q222 400 218 408 Q230 398 228 414 Q224 424 212 424 Z" fill={C.cream} stroke="#e1d3bd" />

      {/* Side stool with lamp */}
      <Shadow id={id} cx={372} cy={414} rx={20} ry={5} />
      <rect x="360" y="380" width="26" height="34" rx="12" fill={`url(#${id}-wood)`} />
      <line x1="373" y1="380" x2="373" y2="352" stroke="#a8865c" strokeWidth="2" />
      <path d="M360 352 L366 336 H380 L386 352 Z" fill="#fffaf0" stroke="#eadcc3" />
      <circle cx="373" cy="346" r="26" fill={`url(#${id}-glow)`} />

      <rect width="400" height="500" fill={`url(#${id}-vignette)`} />
    </svg>
  )
}

function Living({ id }) {
  return (
    <>
      <Room id={id} w={400} h={300} floorY={218} />
      <rect x="0" y="0" width="400" height="18" fill="#fffaf0" />
      <ellipse cx="200" cy="18" rx="220" ry="14" fill={`url(#${id}-glow)`} />
      <path d="M26 218 V96 A50 50 0 0 1 126 96 V218 Z" fill={`url(#${id}-reveal)`} />
      <clipPath id={`${id}-win`}><path d="M36 218 V100 A40 40 0 0 1 116 100 V218 Z" /></clipPath>
      <g clipPath={`url(#${id}-win)`}><Garden id={id} x={36} y={58} w={80} h={160} /></g>
      <path d="M36 218 L116 218 L150 300 L10 300 Z" fill={`url(#${id}-beam)`} opacity="0.4" />
      {/* TV wall with fluted panel */}
      <rect x="160" y="56" width="150" height="130" rx="4" fill="#ece2d2" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (
        <line key={i} x1={166 + i * 11.5} y1="60" x2={166 + i * 11.5} y2="182" stroke="#dccdb6" strokeWidth="1.5" />
      ))}
      <rect x="186" y="84" width="98" height="54" rx="3" fill="#2b3a22" opacity="0.88" />
      <rect x="170" y="160" width="130" height="14" rx="3" fill={`url(#${id}-wood)`} />
      <circle cx="350" cy="80" r="44" fill={`url(#${id}-glow)`} />
      <Shadow id={id} cx={344} cy={232} rx={24} ry={5} />
      <Plant x={344} y={214} s={1.05} />
      {/* Sofa */}
      <Shadow id={id} cx={210} cy={262} rx={130} ry={9} opacity={0.4} />
      <path d="M96 240 Q96 200 150 196 H280 Q330 200 330 240 V258 H96 Z" fill={`url(#${id}-boucle)`} />
      <path d="M110 248 Q112 226 150 224 H280 Q316 226 318 248 V258 H110 Z" fill={C.cream} />
      <rect x="124" y="206" width="38" height="28" rx="11" fill={`url(#${id}-sage)`} />
      <rect x="168" y="210" width="32" height="24" rx="10" fill="#f2ebe0" stroke="#e5dacb" />
      <rect x="276" y="206" width="38" height="28" rx="11" fill={C.mint} />
      <ellipse cx="214" cy="282" rx="58" ry="10" fill="#f0e7d9" />
      <ellipse cx="214" cy="280" rx="58" ry="9" fill={`url(#${id}-stone)`} />
      <rect width="400" height="300" fill={`url(#${id}-vignette)`} />
    </>
  )
}

function Kitchen({ id }) {
  return (
    <>
      <Room id={id} w={400} h={300} floorY={232} />
      {/* Tall pantry and upper cabinets */}
      <rect x="0" y="20" width="400" height="92" fill="#eee5d6" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <g key={i}>
          <rect x={58 + i * 49} y="26" width="45" height="80" rx="3" fill="#f6efe3" />
          <line x1={58 + i * 49 + 39} y1="56" x2={58 + i * 49 + 39} y2="76" stroke="#cdb995" strokeWidth="2" strokeLinecap="round" />
        </g>
      ))}
      <rect x="6" y="20" width="46" height="208" rx="3" fill={`url(#${id}-wood)`} />
      <line x1="44" y1="110" x2="44" y2="140" stroke="#f3e6cf" strokeWidth="2" strokeLinecap="round" />
      {/* Under-cabinet light and backsplash */}
      <rect x="56" y="112" width="344" height="4" fill="#fff1c9" />
      <rect x="56" y="116" width="344" height="48" fill="#e7efdd" />
      <rect x="56" y="116" width="344" height="48" fill={`url(#${id}-beam)`} opacity="0.7" />
      {/* Counter and lower cabinets */}
      <rect x="56" y="164" width="344" height="9" fill={C.cream} />
      <rect x="56" y="172" width="344" height="2" fill="#d9ccb7" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <g key={i}>
          <rect x={58 + i * 49} y="176" width="45" height="52" rx="3" fill={`url(#${id}-wood)`} />
          <line x1={64 + i * 49} y1="182" x2={98 + i * 49} y2="182" stroke="#f0e0c4" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      ))}
      <Plant x={92} y={164} s={0.6} pot="plain" />
      <rect x="300" y="146" width="26" height="18" rx="3" fill="#ffffff" stroke="#e2d6c4" />
      {/* Island with pendants above */}
      <Shadow id={id} cx={200} cy={294} rx={120} ry={8} opacity={0.45} />
      <rect x="96" y="236" width="208" height="12" rx="2" fill={`url(#${id}-stone)`} />
      <rect x="104" y="248" width="192" height="52" fill="#ebe0cf" />
      {[0, 1, 2, 3].map((i) => (
        <line key={i} x1={128 + i * 48} y1="250" x2={128 + i * 48} y2="300" stroke="#dccfb9" strokeWidth="1.5" />
      ))}
      {[140, 200, 260].map((x) => (
        <g key={x}>
          <line x1={x} y1="0" x2={x} y2="196" stroke="#a99779" strokeWidth="1" />
          <path d={`M${x - 12} 206 Q${x} 188 ${x + 12} 206 Z`} fill={C.leafDark} />
          <ellipse cx={x} cy="214" rx="20" ry="12" fill={`url(#${id}-glow)`} />
        </g>
      ))}
      <rect width="400" height="300" fill={`url(#${id}-vignette)`} />
    </>
  )
}

function Bedroom({ id }) {
  return (
    <>
      <Room id={id} w={400} h={300} floorY={228} />
      {/* Upholstered headboard wall */}
      <rect x="84" y="48" width="232" height="168" rx="6" fill="#e9dfcf" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <rect key={i} x={92 + i * 22.4} y="70" width="20" height="104" rx="9" fill="#efe6d8" stroke="#ddcfba" />
      ))}
      {/* Window with sheer curtain and garden */}
      <clipPath id={`${id}-win`}><rect x="328" y="34" width="64" height="194" /></clipPath>
      <g clipPath={`url(#${id}-win)`}><Garden id={id} x={328} y={34} w={64} h={194} /></g>
      <path d="M322 30 Q342 130 326 230 H356 Q338 130 358 30 Z" fill="#ffffff" opacity="0.7" />
      <path d="M328 228 L392 228 L420 300 L300 300 Z" fill={`url(#${id}-beam)`} opacity="0.45" />
      {/* Bedside tables and lamps */}
      {[42, 318].map((x) => (
        <g key={x}>
          <circle cx={x + 18} cy="150" r="40" fill={`url(#${id}-glow)`} />
          <Shadow id={id} cx={x + 18} cy={232} rx={22} ry={4} />
          <rect x={x} y="190" width="38" height="40" rx="5" fill={`url(#${id}-wood)`} />
          <line x1={x + 4} y1="208" x2={x + 34} y2="208" stroke="#e8d6b8" />
          <path d={`M${x + 8} 168 L${x + 12} 150 H${x + 26} L${x + 30} 168 Z`} fill="#fffaf0" stroke="#eadcc3" />
          <rect x={x + 17} y="168" width="4" height="22" fill="#a8865c" />
        </g>
      ))}
      {/* Bed */}
      <Shadow id={id} cx={200} cy={262} rx={130} ry={9} opacity={0.4} />
      <rect x="96" y="176" width="208" height="64" rx="10" fill={C.cream} />
      <path d="M96 196 Q200 186 304 196 V240 H96 Z" fill="#f7f2ea" />
      <rect x="112" y="160" width="76" height="28" rx="11" fill="#f5efe5" stroke="#e5dacb" />
      <rect x="212" y="160" width="76" height="28" rx="11" fill="#f5efe5" stroke="#e5dacb" />
      <rect x="150" y="168" width="44" height="22" rx="9" fill={`url(#${id}-sage)`} />
      <rect x="96" y="214" width="208" height="26" rx="6" fill={`url(#${id}-sage)`} />
      <rect x="96" y="214" width="208" height="4" fill="#cfe3bd" />
      <ellipse cx="200" cy="276" rx="160" ry="20" fill="#f1e9dc" />
      <rect width="400" height="300" fill={`url(#${id}-vignette)`} />
    </>
  )
}

function Wardrobe({ id }) {
  return (
    <>
      <Room id={id} w={400} h={300} floorY={252} />
      <rect x="16" y="18" width="368" height="234" rx="4" fill="#e3d5bf" />
      {/* Wood doors, one open glass-lit section */}
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={24 + i * 90} y="26" width="84" height="218" rx="3" fill={i === 1 ? '#f8f1e3' : `url(#${id}-wood)`} />
          {i !== 1 ? (
            <>
              <line x1={i % 2 ? 30 + i * 90 : 100 + i * 90} y1="110" x2={i % 2 ? 30 + i * 90 : 100 + i * 90} y2="160" stroke="#f1e2c6" strokeWidth="2.5" strokeLinecap="round" />
              {[0, 1, 2, 3, 4, 5].map((g) => (
                <line key={g} x1={34 + i * 90 + g * 12} y1="30" x2={34 + i * 90 + g * 12} y2="240" stroke={C.woodDark} strokeOpacity="0.18" />
              ))}
            </>
          ) : null}
        </g>
      ))}
      <rect x="114" y="30" width="84" height="5" fill="#fff1c9" />
      <rect x="114" y="35" width="84" height="80" fill={`url(#${id}-beam)`} opacity="0.8" />
      <line x1="120" y1="60" x2="192" y2="60" stroke="#a8865c" strokeWidth="2" />
      {['#cfe3bd', '#f4ede2', C.lime, '#e2d5c1', C.sage, '#f8f4ec'].map((c, i) => (
        <rect key={i} x={122 + i * 12} y="62" width="10" height={74 + (i % 3) * 12} rx="3" fill={c} />
      ))}
      <rect x="114" y="164" width="84" height="4" fill="#d8bd96" />
      <rect x="114" y="204" width="84" height="4" fill="#d8bd96" />
      <rect x="122" y="174" width="26" height="28" rx="3" fill="#ffffff" />
      <rect x="152" y="180" width="38" height="22" rx="3" fill={C.leafDark} opacity="0.75" />
      <rect x="124" y="214" width="30" height="26" rx="4" fill="#efe6d8" />
      <rect x="158" y="214" width="32" height="26" rx="4" fill="#e0d2bc" />
      {/* Ottoman and plant */}
      <Shadow id={id} cx={210} cy={292} rx={60} ry={6} />
      <rect x="160" y="260" width="100" height="30" rx="14" fill={`url(#${id}-boucle)`} />
      <Shadow id={id} cx={350} cy={292} rx={20} ry={4} />
      <Plant x={350} y={272} s={0.7} />
      <rect width="400" height="300" fill={`url(#${id}-vignette)`} />
    </>
  )
}

function FullHome({ id }) {
  // A furnished floor plan: the brief for a full home starts from one.
  return (
    <>
      <rect width="400" height="300" fill="#f6f1e8" />
      <defs>
        <pattern id={`${id}-grid`} width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M16 0 H0 V16" fill="none" stroke="#e8dfd0" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="400" height="300" fill={`url(#${id}-grid)`} />
      <Shadow id={id} cx={200} cy={262} rx={160} ry={10} opacity={0.3} />
      <rect x="46" y="34" width="308" height="226" fill="#fbf8f2" />
      {/* Floors */}
      <rect x="50" y="38" width="138" height="108" fill="#efe3cf" />
      <rect x="192" y="38" width="158" height="108" fill="#f3ece0" />
      <rect x="50" y="150" width="138" height="106" fill="#efe3cf" />
      <rect x="192" y="150" width="66" height="106" fill="#e6efdc" />
      <rect x="262" y="150" width="88" height="106" fill="#f3ece0" />
      {/* Walls */}
      <rect x="46" y="34" width="308" height="226" fill="none" stroke={C.ink} strokeWidth="6" />
      <path d="M190 34 V120 M190 140 V260 M46 148 H140 M162 148 H354 M260 148 V200 M260 222 V260" stroke={C.ink} strokeWidth="4" />
      {/* Living: sofa, table, rug */}
      <rect x="208" y="52" width="120" height="30" rx="10" fill={C.sage} />
      <rect x="208" y="82" width="22" height="34" rx="7" fill={C.sage} />
      <circle cx="270" cy="110" r="14" fill="#e4d7c3" stroke="#cbb99e" />
      <circle cx="336" cy="128" r="8" fill={C.leaf} />
      {/* Bedroom 1 */}
      <rect x="66" y="56" width="64" height="74" rx="6" fill="#ffffff" stroke="#d9ccb7" />
      <rect x="66" y="56" width="64" height="16" rx="5" fill={C.mint} />
      <rect x="140" y="56" width="40" height="12" rx="2" fill={C.wood} />
      {/* Bedroom 2 */}
      <rect x="66" y="172" width="58" height="66" rx="6" fill="#ffffff" stroke="#d9ccb7" />
      <rect x="66" y="172" width="58" height="14" rx="5" fill={C.lime} opacity="0.7" />
      <rect x="140" y="168" width="40" height="12" rx="2" fill={C.wood} />
      {/* Kitchen */}
      <rect x="196" y="154" width="58" height="14" fill={C.wood} />
      <rect x="196" y="154" width="14" height="96" fill={C.wood} />
      <rect x="222" y="196" width="26" height="34" rx="3" fill="#f6efe3" stroke="#d9ccb7" />
      {/* Dining */}
      <circle cx="306" cy="204" r="22" fill="#efe3cf" stroke="#cbb99e" />
      {[[306, 176], [306, 232], [278, 204], [334, 204]].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="6" fill={C.sage} />
      ))}
      {/* Doors */}
      <path d="M190 120 A20 20 0 0 1 170 140" fill="none" stroke={C.leaf} strokeWidth="2" />
      <path d="M140 148 A22 22 0 0 0 162 170" fill="none" stroke={C.leaf} strokeWidth="2" />
      <path d="M260 200 A22 22 0 0 1 282 222" fill="none" stroke={C.leaf} strokeWidth="2" />
    </>
  )
}

const SCENES = {
  living: { Scene: Living, label: 'Illustration of a living room with a fluted TV wall' },
  kitchen: { Scene: Kitchen, label: 'Illustration of a modular kitchen with an island' },
  bedroom: { Scene: Bedroom, label: 'Illustration of a bedroom with an upholstered headboard wall' },
  wardrobe: { Scene: Wardrobe, label: 'Illustration of wardrobes and storage' },
  home: { Scene: FullHome, label: 'Illustration of a furnished home floor plan' },
}

export function RoomArt({ kind, uid = kind }) {
  const { Scene, label } = SCENES[kind]
  const id = `gh-${uid}`
  return (
    <svg viewBox="0 0 400 300" role="img" aria-label={label} className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
      <Defs id={id} />
      <Scene id={id} />
    </svg>
  )
}

// A photo slot with the illustration as fallback. The parent must be
// position: relative and sized (the arch and cards already are).
export function HomePicture({ slot, sizes, hero = false, uid }) {
  const photo = homePhoto(slot)
  if (photo) {
    return (
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes={sizes}
        className="object-cover"
        {...(hero ? { loading: 'eager', fetchPriority: 'high' } : {})}
      />
    )
  }
  return hero ? <ArchHeroArt /> : <RoomArt kind={slot} uid={uid} />
}
