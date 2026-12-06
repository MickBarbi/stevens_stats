// Cloudinary roster photo URL. The public_id is the athlete's TFRRS id (the
// number at the end of their profile URL), e.g.
//   https://res.cloudinary.com/<cloud>/image/upload/8327859.webp?v=<rev>
// `image_path`, when set, overrides that with an explicit public_id.
// next/image handles resizing/format, so no Cloudinary transform is applied.
//
// The `?v=<rev>` is a cache-buster. Cloudinary serves overwritten photos under
// the SAME url and with a 30-day `Cache-Control`, so next/image (and browsers)
// would keep showing the old picture for weeks after a re-upload. `rev` is
// bumped by scraper/photos_upload.py on every batch, which changes the url and
// forces a refetch. Cloudinary ignores the unknown query param.

import photoRev from "@/data/photo_rev.json";

const REV = (photoRev as { rev: number }).rev;

export const athletePhotoUrl = (a: {
  athlete_id: number;
  image_path: string | null;
}): string =>
  `https://res.cloudinary.com/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}` +
  `/image/upload/${a.image_path ?? a.athlete_id}.webp?v=${REV}`;

// next/image loader: have Cloudinary do the resizing instead of Vercel's Image
// Optimization, whose free tier is 5,000 transformations/month (≈ athletes ×
// display widths × every `rev` bump — we blew through it in Dec 2026, after
// which un-cached photos fail to load). Cloudinary's free tier covers this, and
// its CDN caches each width. `c_limit` never upscales; `q_auto` picks quality.
// Format stays .webp from the url (every supported browser handles it).
export const cloudinaryLoader = ({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string =>
  src.replace(
    "/image/upload/",
    `/image/upload/c_limit,w_${width},q_${quality ?? "auto"}/`,
  );
