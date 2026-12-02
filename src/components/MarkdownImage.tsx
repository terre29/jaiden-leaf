import type { ComponentProps } from 'react'
import type { ExtraProps } from 'react-markdown'

// Where post images live: the public "post-images" bucket in Supabase Storage (see supabase/storage.sql).
const BUCKET_URL = import.meta.env.VITE_SUPABASE_URL
  ? `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/post-images`
  : null

// Turns a short image path from a post into a full URL:
//   "managing-emotion/cover.webp" -> "https://<project>.supabase.co/storage/v1/object/public/post-images/managing-emotion/cover.webp"
// Full URLs ("https://...") and site paths ("/projects/x.png") are left alone.
function imageUrl(src: string) {
  if (!BUCKET_URL || /^(https?:)?\/\//.test(src) || src.startsWith('/') || src.startsWith('data:')) {
    return src
  }
  return `${BUCKET_URL}/${src.replace(/^\.?\//, '')}`
}

// Used by react-markdown for every ![alt](src "caption") in a post.
// react-markdown puts images inside a <p>, and a <figure> isn't allowed in a <p>,
// so the caption wrapper is a <span> styled as a block instead.
// `node` is react-markdown's internal data about the image; we don't pass it on to <img>.
export default function MarkdownImage({ src, alt, title, width, height }: ComponentProps<'img'> & ExtraProps) {
  const img = (
    <img
      width={width}
      height={height}
      src={typeof src === 'string' ? imageUrl(src) : src}
      alt={alt ?? ''}
      loading="lazy" // only download when the reader scrolls near it
      decoding="async" // don't block the page while the image decodes
      className="mx-auto h-auto max-w-full rounded-lg"
    />
  )

  // No "caption" in the Markdown -> just the image.
  if (!title) return img

  return (
    <span className="my-8 block">
      {img}
      <span className="mt-2 block text-center text-sm text-muted">{title}</span>
    </span>
  )
}
