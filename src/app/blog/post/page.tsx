import Markdown from 'react-markdown'
import { Link, useParams } from 'react-router'
import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import CommentCountLink from '../../../components/CommentCountLink'
import Comments from '../../../components/Comments'
import LikeButton from '../../../components/LikeButton'
import MarkdownImage from '../../../components/MarkdownImage'
import ShareButton from '../../../components/ShareButton'
import Tag from '../../../components/Tag'
import TableOfContents from '../../../components/TableOfContents'
import { useActiveHeading } from '../../../hooks/useActiveHeading'
import { useComments } from '../../../hooks/useComments'
import { useLikes } from '../../../hooks/useLikes'
import { supabase } from '../../../lib/supabase'
import { formatDate, getHeadings, sortedPosts, tagUrl, type Post } from '../../../posts'

export default function PostPage() {
  // The :slug part of the URL, e.g. /blog/learning-tailwind-css -> "learning-tailwind-css"
  const { slug } = useParams()
  const post = sortedPosts.find((p) => p.slug === slug)

  if (!post) {
    return (
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl font-bold">Post not found 🍂</h1>
        <Link to="/blog" className="mt-4 inline-block text-leaf hover:underline">
          ← Back to the blog
        </Link>
      </div>
    )
  }

  // key={post.slug} -> going from one post to another gives a FRESH PostView,
  // so likes, comments and the form start clean for each post.
  return <PostView key={post.slug} post={post} />
}

// The page for one post. Split out of PostPage because hooks (useLikes, useComments)
// can't run after the "not found" early return above, and here `post` is always there.
function PostView({ post }: { post: Post }) {
  const headings = getHeadings(post.content)
  const activeId = useActiveHeading(headings.map((h) => h.id))

  // Loaded ONCE here, then shared: top AND bottom like buttons use `likes`,
  // the top count and the comment list both use `comments`.
  const likes = useLikes(post.slug)
  const { comments, loadFailed } = useComments(post.slug)

  return (
    /*
      TWO-COLUMN LAYOUT (only on large screens):
      xl:grid                          -> turn on grid from 1024px wide
      xl:grid-cols-[minmax(0,1fr)_13rem] -> article takes the rest, sidebar is 13rem
                                          (minmax(0,1fr) stops wide code blocks from stretching the column)
      xl:gap-12                        -> 3rem between them
    */
    <div className="mx-auto max-w-5xl xl:grid xl:grid-cols-[minmax(0,1fr)_13rem] xl:gap-12">
      <article>
        {/* ---------- Post header ---------- */}
        <Link to="/blog" className="text-sm text-muted hover:text-leaf">
          ← All posts
        </Link>

        <header className="mt-6 border-b border-line pb-8">
          {/* Date · reading time, e.g. "Nov 30, 2026 · 4 min read" */}
          <p className="text-sm text-muted">
            <time dateTime={post.date}>{formatDate(post.date)}</time>
            {/* aria-hidden -> screen readers skip the dot, it's only a visual separator */}
            <span aria-hidden="true"> · </span>
            {post.readingMinutes} min read
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-balance md:text-4xl">
            {post.title}
          </h1>
          <div className="mt-4 flex flex-wrap gap-2">
            {/* Each tag links to the blog, filtered to that tag */}
            {post.tags.map((tag) => (
              <Tag key={tag} name={tag} to={tagUrl(tag)} />
            ))}
          </div>

          {/*
            Reactions: like + comment count + share.
            Like and comments need Supabase, so they hide when it isn't set up. Share always works.
            flex-wrap -> on a very narrow phone the pills wrap to a second line instead of overflowing
          */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {supabase && (
              <>
                <LikeButton likes={likes} />
                <CommentCountLink count={comments?.length ?? null} />
              </>
            )}
            <ShareButton title={post.title} path={`/blog/${post.slug}`} />
          </div>
        </header>

        {/* ---------- Table of contents for PHONES ----------
            lg:hidden -> only shown below 1024px. <details> is a built-in
            HTML element that opens and closes when you tap its <summary>. */}
        {headings.length > 0 && (
          <details className="mt-8 rounded-lg border border-line bg-surface p-4 xl:hidden">
            <summary className="cursor-pointer font-semibold">On this page</summary>
            <div className="mt-4">
              <TableOfContents headings={headings} activeId={activeId} />
            </div>
          </details>
        )}

        {/* ---------- The Markdown content ----------
            prose            -> typography plugin styles everything inside
            prose-leaf       -> our colours (defined in index.css)
            md:prose-lg      -> slightly bigger text on wider screens
            max-w-none       -> let the grid decide the width, not prose
            prose-headings:scroll-mt-24 -> when jumping to a heading, stop 6rem below
                                           the top so the sticky header doesn't cover it */}
        <div className="prose prose-leaf mt-8 max-w-none md:prose-lg prose-headings:scroll-mt-24 prose-a:no-underline hover:prose-a:underline">
          <Markdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeSlug]}
            components={{ img: MarkdownImage }} // images: lazy loading, Supabase paths, captions
          >
            {post.content}
          </Markdown>
        </div>

        {/* flex justify-between -> like button on the left (like social media), back link on the right */}
        <footer className="mt-16 flex items-center justify-between border-t border-line pt-8">
          {/* The same `likes` as the top button, so both always match */}
          {supabase ? <LikeButton likes={likes} /> : <span />}
          <Link to="/blog" className="text-sm text-muted hover:text-leaf">
            ← Back to all posts
          </Link>
        </footer>
        <Comments slug={post.slug} comments={comments} loadFailed={loadFailed} />
      </article>

      {/* ---------- Table of contents for DESKTOP ----------
          hidden lg:block -> hidden on phones, shown from 1024px
          sticky top-24   -> stays in view while you scroll (6rem from the top, below the header) */}
      {headings.length > 0 && (
        <aside className="hidden xl:block">
          <nav className="sticky top-12">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
              On this page
            </p>
            <TableOfContents headings={headings} activeId={activeId} />
          </nav>
        </aside>
      )}
    </div>
  )
}
