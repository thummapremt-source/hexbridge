import Image from 'next/image'
import { homePhoto } from '../lib/homePhotos'

// Pictures for the homepage. Each slot shows a licensed photo from
// lib/homePhotos.js when one is set, otherwise a drawn inline-SVG
// illustration (no third-party request). Neither is presented as a real
// HexBridge project.

const WALL = ['#f4eee3', '#e6dccb']
const FLOOR = ['#dccab0', '#c8b391']

function Base({ id, w, h, floorY }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={WALL[0]} />
          <stop offset="1" stopColor={WALL[1]} />
        </linearGradient>
        <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={FLOOR[0]} />
          <stop offset="1" stopColor={FLOOR[1]} />
        </linearGradient>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4fbec" />
          <stop offset="0.55" stopColor="#bce29f" />
          <stop offset="1" stopColor="#6fb245" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff8e6" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fff8e6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-sofa`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf8f3" />
          <stop offset="1" stopColor="#e7ddce" />
        </linearGradient>
        <linearGradient id={`${id}-wood`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d8bd96" />
          <stop offset="1" stopColor="#bf9f74" />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#${id}-wall)`} />
      <rect y={floorY} width={w} height={h - floorY} fill={`url(#${id}-floor)`} />
      <rect y={floorY - 2} width={w} height="3" fill="#ffffff" opacity="0.7" />
    </>
  )
}

function Plant({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g fill="#57a02b">
        <ellipse cx="0" cy="-34" rx="7" ry="26" transform="rotate(-20 0 -34)" />
        <ellipse cx="10" cy="-40" rx="7" ry="30" transform="rotate(14 10 -40)" />
        <ellipse cx="-10" cy="-26" rx="6" ry="20" transform="rotate(-44 -10 -26)" />
      </g>
      <g fill="#3b6e1d">
        <ellipse cx="18" cy="-26" rx="6" ry="20" transform="rotate(40 18 -26)" />
        <ellipse cx="4" cy="-22" rx="5" ry="16" transform="rotate(4 4 -22)" />
      </g>
      <path d="M-12 -6 H24 L20 22 H-8 Z" fill="#efe7da" stroke="#e0d4c2" />
    </g>
  )
}

// Hero: a calm, warm living room inside an arch.
export function ArchHeroArt() {
  const id = 'gh-hero'
  return (
    <svg viewBox="0 0 400 500" role="img" aria-label="Illustration of a warm living room with arched doorways" className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
      <Base id={id} w={400} h={500} floorY={360} />
      {/* Arched doorways to a garden room */}
      <path d="M36 360 V170 A54 54 0 0 1 144 170 V360 Z" fill="#d8c9b2" />
      <path d="M46 360 V174 A44 44 0 0 1 134 174 V360 Z" fill={`url(#${id}-sky)`} />
      <Plant x={80} y={356} s={1.5} />
      <path d="M256 360 V170 A54 54 0 0 1 364 170 V360 Z" fill="#d8c9b2" />
      <path d="M266 360 V174 A44 44 0 0 1 354 174 V360 Z" fill={`url(#${id}-sky)`} opacity="0.85" />
      <rect x="266" y="300" width="88" height="60" fill="#efe6d7" />
      <rect x="276" y="276" width="20" height="24" rx="4" fill="#d8bd96" />
      {/* Wall glow and pendant */}
      <circle cx="200" cy="150" r="90" fill={`url(#${id}-glow)`} />
      <line x1="200" y1="0" x2="200" y2="96" stroke="#c9b9a0" strokeWidth="1.5" />
      <path d="M176 110 Q200 84 224 110 Z" fill="#fbf6ec" stroke="#e5d7c0" />
      {/* Rug */}
      <ellipse cx="200" cy="452" rx="178" ry="34" fill="#efe7da" />
      <ellipse cx="200" cy="452" rx="150" ry="25" fill="none" stroke="#ffffff" strokeOpacity="0.8" />
      {/* Curved sofa */}
      <ellipse cx="200" cy="428" rx="170" ry="12" fill="#b9a58a" opacity="0.35" />
      <path d="M40 380 Q40 316 120 310 H280 Q360 316 360 380 V404 Q360 420 340 420 H60 Q40 420 40 404 Z" fill={`url(#${id}-sofa)`} stroke="#d6c7b1" />
      <path d="M62 392 Q66 352 128 350 H272 Q334 352 338 392 V412 H62 Z" fill="#fdfbf7" stroke="#ebe2d4" />
      <rect x="92" y="326" width="46" height="34" rx="13" fill="#9cbf86" />
      <rect x="146" y="330" width="40" height="30" rx="12" fill="#f3ede3" stroke="#e7ddce" />
      <rect x="262" y="326" width="46" height="34" rx="13" fill="#bce29f" />
      {/* Round stone table with sculpture */}
      <ellipse cx="200" cy="430" rx="62" ry="13" fill="#e9dfcf" stroke="#dacdb8" />
      <path d="M176 431 Q172 462 180 470 H220 Q228 462 224 431 Z" fill="#e2d5c1" />
      <path d="M194 426 Q188 404 196 396 Q204 404 200 412 Q212 402 210 418 Q206 426 194 426 Z" fill="#f7f1e6" stroke="#e3d6c2" />
      <circle cx="232" cy="424" r="6" fill="#57a02b" opacity="0.8" />
    </svg>
  )
}

function Living({ id }) {
  return (
    <>
      <Base id={id} w={400} h={300} floorY={220} />
      <path d="M30 220 V96 A50 50 0 0 1 130 96 V220 Z" fill="#e4d9c8" />
      <path d="M40 220 V100 A40 40 0 0 1 120 100 V220 Z" fill={`url(#${id}-sky)`} />
      <Plant x={330} y={226} s={1.6} />
      <circle cx="250" cy="70" r="60" fill={`url(#${id}-glow)`} />
      <line x1="250" y1="0" x2="250" y2="48" stroke="#c9b9a0" />
      <circle cx="250" cy="56" r="10" fill="#fbf6ec" stroke="#e5d7c0" />
      <rect x="170" y="88" width="54" height="70" rx="4" fill="#f0e8db" stroke="#e1d4c1" />
      <path d="M180 140 Q197 104 214 140 Z" fill="#9cbf86" opacity="0.7" />
      <path d="M120 246 Q120 196 180 192 H300 Q340 196 340 240 V256 H120 Z" fill={`url(#${id}-sofa)`} stroke="#e3d8c8" />
      <rect x="150" y="204" width="40" height="28" rx="10" fill="#9cbf86" />
      <rect x="270" y="204" width="40" height="28" rx="10" fill="#bce29f" />
      <ellipse cx="200" cy="276" rx="56" ry="10" fill="#e9dfcf" stroke="#dacdb8" />
    </>
  )
}

function Kitchen({ id }) {
  return (
    <>
      <Base id={id} w={400} h={300} floorY={230} />
      <rect x="0" y="40" width="400" height="74" fill="#efe7da" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <rect key={i} x={8 + i * 49} y="46" width="44" height="62" rx="3" fill="#f6f0e6" stroke="#e2d6c4" />
      ))}
      <rect x="0" y="114" width="400" height="6" fill="#fff4d6" opacity="0.9" />
      <rect x="0" y="120" width="400" height="44" fill="#e6eedc" />
      <rect x="0" y="164" width="400" height="8" fill="#fbf9f4" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <rect key={i} x={8 + i * 49} y="174" width="44" height="52" rx="3" fill={`url(#${id}-wood)`} opacity="0.92" />
      ))}
      <Plant x={52} y={164} s={0.9} />
      <line x1="150" y1="0" x2="150" y2="22" stroke="#c9b9a0" />
      <line x1="250" y1="0" x2="250" y2="22" stroke="#c9b9a0" />
      <path d="M138 30 Q150 18 162 30 Z" fill="#3b6e1d" />
      <path d="M238 30 Q250 18 262 30 Z" fill="#3b6e1d" />
      <rect x="110" y="236" width="180" height="12" rx="3" fill="#fbf9f4" stroke="#e5dccd" />
      <rect x="118" y="248" width="164" height="52" fill="#e8ddcc" />
    </>
  )
}

function Bedroom({ id }) {
  return (
    <>
      <Base id={id} w={400} h={300} floorY={226} />
      <rect x="96" y="60" width="208" height="150" rx="6" fill="#e6dccd" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <line key={i} x1={112 + i * 22} y1="68" x2={112 + i * 22} y2="204" stroke="#d9ccb8" strokeWidth="2" />
      ))}
      <rect x="320" y="40" width="70" height="186" fill={`url(#${id}-sky)`} opacity="0.85" />
      <path d="M318 40 Q336 130 322 226 H350 Q334 130 350 40 Z" fill="#ffffff" opacity="0.6" />
      <circle cx="70" cy="150" r="40" fill={`url(#${id}-glow)`} />
      <rect x="50" y="170" width="40" height="40" rx="5" fill={`url(#${id}-wood)`} />
      <path d="M58 170 L64 148 H76 L82 170 Z" fill="#fbf6ec" />
      <rect x="110" y="170" width="180" height="60" rx="10" fill="#fdfbf7" stroke="#e8dfd1" />
      <rect x="124" y="156" width="66" height="26" rx="10" fill="#f6f1e8" stroke="#e5dccd" />
      <rect x="210" y="156" width="66" height="26" rx="10" fill="#f6f1e8" stroke="#e5dccd" />
      <rect x="110" y="206" width="180" height="24" rx="6" fill="#9cbf86" />
      <ellipse cx="200" cy="270" rx="150" ry="22" fill="#efe7da" />
    </>
  )
}

function Wardrobe({ id }) {
  return (
    <>
      <Base id={id} w={400} h={300} floorY={250} />
      <rect x="20" y="24" width="360" height="226" rx="4" fill="#e8dcc9" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={28 + i * 88} y="32" width="80" height="210" rx="3" fill={i === 1 ? '#f8f1e3' : `url(#${id}-wood)`} />
      ))}
      <rect x="116" y="36" width="80" height="4" fill="#fff3d1" />
      <line x1="124" y1="66" x2="188" y2="66" stroke="#b79b72" strokeWidth="2" />
      {['#bce29f', '#f3ede3', '#86c65c', '#e2d5c1', '#9cbf86'].map((c, i) => (
        <rect key={c} x={126 + i * 12} y="68" width="10" height={70 + (i % 2) * 18} rx="3" fill={c} />
      ))}
      <rect x="120" y="170" width="72" height="4" fill="#d8bd96" />
      <rect x="120" y="206" width="72" height="4" fill="#d8bd96" />
      <rect x="128" y="180" width="22" height="24" rx="3" fill="#ffffff" />
      <rect x="156" y="186" width="28" height="18" rx="3" fill="#57a02b" opacity="0.7" />
      {[0, 2, 3].map((i) => (
        <rect key={i} x={98 + i * 88} y="120" width="3" height="40" rx="1.5" fill="#f6ead2" />
      ))}
      <rect x="150" y="262" width="100" height="26" rx="12" fill="#f6f1e8" stroke="#e5dccd" />
    </>
  )
}

function FullHome({ id }) {
  // A simple floor plan: the brief for a full home starts from one.
  return (
    <>
      <rect width="400" height="300" fill="#f6f1e8" />
      <defs>
        <pattern id={`${id}-grid`} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0 H0 V20" fill="none" stroke="#e6dccb" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="400" height="300" fill={`url(#${id}-grid)`} />
      <rect x="50" y="40" width="300" height="220" fill="#fbf8f2" stroke="#3b6e1d" strokeWidth="5" />
      <path d="M190 40 V150 M50 150 H260 M260 150 V260 M190 150 V260" stroke="#3b6e1d" strokeWidth="4" />
      <rect x="70" y="60" width="70" height="44" rx="6" fill="#bce29f" />
      <rect x="78" y="66" width="24" height="14" rx="4" fill="#ffffff" />
      <rect x="110" y="66" width="24" height="14" rx="4" fill="#ffffff" />
      <rect x="214" y="64" width="110" height="34" rx="10" fill="#e6dccd" />
      <rect x="214" y="98" width="20" height="30" rx="6" fill="#e6dccd" />
      <circle cx="268" cy="118" r="14" fill="#86c65c" opacity="0.7" />
      <rect x="66" y="166" width="110" height="16" rx="3" fill="#d8bd96" />
      <rect x="66" y="230" width="110" height="14" rx="3" fill="#d8bd96" />
      <rect x="204" y="170" width="44" height="56" rx="6" fill="#bce29f" />
      <rect x="276" y="170" width="58" height="70" rx="6" fill="#e6eedc" stroke="#9cbf86" />
      <path d="M190 128 A22 22 0 0 1 168 150" fill="none" stroke="#9cbf86" strokeWidth="2" />
      <path d="M260 196 A22 22 0 0 0 282 174" fill="none" stroke="#9cbf86" strokeWidth="2" />
    </>
  )
}

const SCENES = {
  living: { Scene: Living, label: 'Illustration of a living room' },
  kitchen: { Scene: Kitchen, label: 'Illustration of a modular kitchen' },
  bedroom: { Scene: Bedroom, label: 'Illustration of a bedroom' },
  wardrobe: { Scene: Wardrobe, label: 'Illustration of wardrobes and storage' },
  home: { Scene: FullHome, label: 'Illustration of a home floor plan' },
}

export function RoomArt({ kind, uid = kind }) {
  const { Scene, label } = SCENES[kind]
  return (
    <svg viewBox="0 0 400 300" role="img" aria-label={label} className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
      <Scene id={`gh-${uid}`} />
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
