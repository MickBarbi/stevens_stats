import NextLink from "next/link";
import type { ComponentProps } from "react";

/** next/link without automatic prefetching. By default Next fetches a page's
 *  data as soon as a link to it scrolls into view; on a roster, a top-10
 *  board or a meet page that is hundreds of fetches per visit, and on Vercel
 *  each uncached one counts against the plan's ISR reads. Without it, a page's
 *  data loads on click instead (still a static file, so still quick).
 *  Pass `prefetch` to opt back in. The header, bottom tabs and footer use
 *  next/link directly: a few links to the main pages, worth prefetching. */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
