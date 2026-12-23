import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ShareButton from "@/components/ui/ShareButton";
import { blogPosts, getPost } from "@/lib/data";
import { OG_IMAGE, SITE_NAME } from "@/lib/site";
import Card from "@/components/ui/Card";

// A static export must build at least one page per route, and there may be
// no posts at all (there are none now). Then it builds one placeholder,
// /home/0, which isn't a post and so renders the 404 page. Post ids start
// at 1, and the sitemap lists only real posts.
export function generateStaticParams() {
  if (!blogPosts.length) return [{ post_id: "0" }];
  return blogPosts.map((p) => ({ post_id: String(p.post_id) }));
}

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ post_id: string }>;
}): Promise<Metadata> {
  const post = getPost(Number((await params).post_id));
  if (!post) return {};
  const description = post.subheading || post.body.slice(0, 155);
  return {
    title: post.title,
    description,
    alternates: { canonical: `/home/${post.post_id}` },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      title: post.title,
      description,
      url: `/home/${post.post_id}`,
      images: [OG_IMAGE],
      publishedTime: new Date(post.created_on).toISOString(),
      authors: post.author ? [post.author] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description,
      images: [OG_IMAGE],
    },
  };
}

export default async function PostPage({
  params,
}: {
  params: Promise<{ post_id: string }>;
}) {
  const { post_id } = await params;
  const post = getPost(Number(post_id));
  if (!post) notFound();

  return (
    <Card as="article" className="mx-auto max-w-3xl p-6 sm:p-8">
      <div className="flex items-start justify-between gap-3">
        <h1 className="page-title">{post.title}</h1>
        <ShareButton title={`${post.title} — Stevens Stats`} />
      </div>
      {post.subheading && <p className="mt-2 text-lg text-fg-muted">{post.subheading}</p>}
      <p className="mt-3 text-sm text-fg-subtle">
        {new Date(post.created_on).toLocaleDateString()}
        {post.author ? ` · ${post.author}` : ""}
      </p>
      <div className="mt-6 whitespace-pre-line text-[1.05rem] leading-8 text-fg">
        {post.body}
      </div>
    </Card>
  );
}
