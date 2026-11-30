import { pillClass, pillIdleClass } from './pillClass'

// The chat bubble + number at the top of a post. Tapping it jumps down to the comments.
//
// It's a LINK (<a href="#comments">), not a button, because it takes you somewhere on the page.
// The browser does the jump by itself: it finds the element with id="comments".
// It glides instead of jumping thanks to `scroll-behavior: smooth` in index.css,
// and the comments section's scroll-mt-24 stops it just below the sticky header.
export default function CommentCountLink({ count }: { count: number | null }) {
  const label =
    count === null ? 'Go to comments' : `${count} ${count === 1 ? 'comment' : 'comments'}, go to comments`

  return (
    <a href="#comments" aria-label={label} className={`${pillClass} ${pillIdleClass}`}>
      {/* Chat bubble icon. group-active:scale-90 -> the same little "press" as the heart */}
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-5 fill-none transition-transform group-active:scale-90"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
      </svg>
      <span className="tabular-nums">{count ?? '–'}</span>
    </a>
  )
}
