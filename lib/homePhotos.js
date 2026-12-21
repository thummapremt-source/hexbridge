// Real photos for the homepage. Every slot is null, which shows the drawn
// illustration. To add a photo:
//   1. Use only a photo HexBridge owns or holds a licence for (your own
//      shoot, a designer's photo with written permission, or a stock photo
//      under a licence that allows website use). Never hotlink.
//   2. Save it in public/home/ as WebP (see docs/homepage-photos.md for
//      sizes), e.g. public/home/living.webp.
//   3. Fill the slot: { src: '/home/living.webp', alt: 'What the photo shows', credit: 'Owner or licence' }.
//      `credit` is for our records and is not shown on the page.
// A photo of a real HexBridge project needs the homeowner's and designer's
// permission and must not be captioned with invented names, prices or
// timelines.

export const HOME_PHOTOS = {
  hero: null,
  living: null,
  kitchen: null,
  bedroom: null,
  wardrobe: null,
  home: null,
}

export function homePhoto(slot) {
  const photo = HOME_PHOTOS[slot]
  return photo && photo.src && photo.alt ? photo : null
}

export const HAS_HOME_PHOTOS = Object.keys(HOME_PHOTOS).some((slot) => homePhoto(slot))
