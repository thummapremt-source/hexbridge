# Homepage photos: plan

The homepage (`app/page.js`) has six photo slots. Each one shows a drawn
illustration until a licensed photo is added in `lib/homePhotos.js`, so the
page never breaks and nothing is hotlinked.

## Shot list

| Slot | Where it shows | Shape | Minimum size | What to show |
|---|---|---|---|---|
| `hero` | Inside the big arch at the top | Portrait 4:5 | 1200 × 1500 | A warm, calm living room. Keep the main furniture in the centre: the arch crops the top corners and sides. |
| `living` | "Living room" card, and the first brief card | 4:3 (also cropped to 16:10) | 1200 × 900 | Sofa wall, TV unit or false ceiling. |
| `kitchen` | "Modular kitchen" card, and the second brief card | 4:3 (also cropped to 16:10) | 1200 × 900 | A modular kitchen: cabinets and counter. |
| `bedroom` | "Bedroom" card, and the third brief card | 4:3 (also cropped to 16:10) | 1200 × 900 | Bed wall, wardrobes or lighting. |
| `wardrobe` | "Wardrobes & storage" card | 4:3 | 1200 × 900 | A wardrobe or storage unit. |
| `home` | "Full home" card | 4:3 | 1200 × 900 | A wide view across rooms, or a clean floor plan. |

All six should feel like one set: daylight, warm neutrals, some greenery,
which suits the green palette. Indian homes are preferred.

## Rules for every photo

- **Rights first.** Use only a photo HexBridge owns or holds a licence for:
  - Prem's own design work, photographed by him or with the photographer's OK
  - a designer's photo, with their written permission
  - a stock photo under a licence that allows website use
  Keep the proof. The `credit` field in `lib/homePhotos.js` records the owner or licence; it is not shown on the page.
- **No hotlinking.** Download the file and save it in `public/home/`.
- **No people's faces, no brand logos and no text in the picture**, unless there is a signed release.
- **No invented captions.** The page says pictures are for inspiration, not HexBridge projects. Do not add names, prices, cities or timelines to a photo. A real HexBridge project needs the homeowner's and designer's permission, and its caption must state only facts they confirm.
- **AI-generated images** are possible, but they must stay labelled as illustrations, and they must never be presented as real homes or projects.

## File format

- WebP at quality around 80. Aim for under 300 KB each, and under 400 KB for the hero.
- Plain file names, with no query strings: `public/home/hero.webp`, `living.webp`, `kitchen.webp`, `bedroom.webp`, `wardrobe.webp`, `home.webp`.
- Next.js (`next/image`) makes smaller copies for phones automatically. The hero loads first; the others load lazily as you scroll.

## How a photo goes live

1. Prem sends the photo and its licence or permission. Not by chat if it contains anyone's personal details.
2. Claude adds the file to `public/home/` and fills the slot. For example: `living: { src: '/home/living.webp', alt: 'Living room with a curved sofa and arched window', credit: 'Prem, own project, 2025' }`.
3. The change goes on a branch and draft PR. Prem checks the preview on desktop and mobile.
4. Prem approves the merge.

To go back to the drawings, set the slot to `null` again.
