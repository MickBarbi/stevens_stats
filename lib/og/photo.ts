// An athlete's photo for a share card: the Cloudinary URL, cropped to the
// face, if the photo exists (else null, and the card shows initials).
// Shared by lib/ogCard.ts and the Compare share functions.
import photoRev from "@/data/photo_rev.json";

const PHOTO_REV = (photoRev as { rev: number }).rev;
const CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

/** @param publicId the Cloudinary public id (image_path, else the TFRRS id) */
export async function ogPhotoUrlFor(publicId: string, w: number, h: number): Promise<string | null> {
  if (!CLOUD) return null;
  const url = `https://res.cloudinary.com/${CLOUD}/image/upload/c_fill,g_face,w_${w},h_${h},f_jpg/${publicId}?v=${PHOTO_REV}`;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch(url, { signal: ctrl.signal, cache: "force-cache" });
    clearTimeout(t);
    return r.ok ? url : null;
  } catch {
    return null;
  }
}
