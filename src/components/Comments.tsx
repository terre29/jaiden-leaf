import { useId, useState, type SubmitEvent } from 'react'
import type { Comment } from '../hooks/useComments'
import { supabase } from '../lib/supabase'

// Same limits as the database (supabase/schema.sql), so the form stops people BEFORE the database says no.
const MAX_NAME = 50
const MAX_BODY = 2000

// The visitor's name is remembered, so they don't retype it on every post.
const NAME_KEY = 'comment-name'

function readSavedName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? ''
  } catch {
    return ''
  }
}

// "2026-11-30T09:12:00Z" -> "Nov 30, 2026"
function formatCommentDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Shared look for the name field and the comment box ("extract repeated patterns").
//   focus:ring-2 ring-leaf/30 -> a soft green glow while typing
//   placeholder:text-muted    -> styles the grey hint text inside the field
const fieldClass =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink placeholder:text-muted/70 ' +
  'transition-colors focus:border-leaf focus:outline-none focus:ring-2 focus:ring-leaf/30'

// The placeholder profile photo: a person silhouette in a circle.
// Everyone gets the same one for now (comments have no real photos).
//   size-10 shrink-0 -> always 2.5rem, never squashed by a long name
//   overflow-hidden  -> the body of the silhouette is cut off by the circle, like a real avatar
//   aria-hidden      -> purely decoration, the name next to it says who it is
function Avatar() {
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-end justify-center overflow-hidden rounded-full border border-line bg-surface text-muted"
    >
      <svg viewBox="0 0 24 24" className="size-8 translate-y-1 fill-current">
        <circle cx="12" cy="8" r="4.5" />
        <path d="M3 23c0-5 4-9 9-9s9 4 9 9Z" />
      </svg>
    </span>
  )
}

// What the form is doing right now. One value instead of several true/false flags,
// so impossible combinations (sending AND sent) can't happen. Like a Swift enum.
type Status = 'idle' | 'sending' | 'sent' | 'error'

// The comments are loaded by the post page (useComments) and passed in,
// because the page also shows their COUNT at the top.
type CommentsProps = {
  slug: string
  comments: Comment[] | null // null = still loading
  loadFailed: boolean
}

export default function Comments({ slug, comments, loadFailed }: CommentsProps) {
  const [name, setName] = useState(readSavedName)
  const [body, setBody] = useState('')
  const [website, setWebsite] = useState('') // the bot trap, see the form below
  const [status, setStatus] = useState<Status>('idle')

  // useId -> unique ids that connect each <label> to its field (htmlFor = id).
  // Clicking the label then focuses the field, and screen readers read the label.
  const nameId = useId()
  const bodyId = useId()

  if (!supabase) return null
  const db = supabase

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault() // stop the browser from reloading the page (the old-school form behaviour)

    const cleanName = name.trim()
    const cleanBody = body.trim()
    if (!cleanName || !cleanBody || status === 'sending') return

    // Bot trap: real people never see the "website" field, bots fill in every field they find.
    // Pretend it worked, so the bot doesn't learn anything, but save nothing.
    if (website) {
      setStatus('sent')
      setBody('')
      return
    }

    setStatus('sending')
    // No .select() after insert: visitors can't READ unapproved comments (RLS),
    // so asking for the new row back would fail. We only need "did it save?".
    const { error } = await db.from('comments').insert({ post_slug: slug, name: cleanName, body: cleanBody })

    if (error) {
      console.error('Could not send comment', error)
      setStatus('error')
      return
    }

    try {
      localStorage.setItem(NAME_KEY, cleanName)
    } catch {
      // not remembered, no problem
    }
    setBody('')
    setStatus('sent')
  }

  return (
    /*
      aria-labelledby -> the section is named by its heading, for screen readers' "landmarks" list
      scroll-mt-24    -> if someone links to #comments, stop below the sticky header
    */
    <section id="comments" aria-labelledby="comments-heading" className="mt-16 scroll-mt-24">
      <h2 id="comments-heading" className="text-2xl font-bold tracking-tight">
        Comments
        {/* The number only once loaded, e.g. "Comments 3" with the 3 faded */}
        {comments && comments.length > 0 && (
          <span className="ml-2 font-normal text-muted tabular-nums">{comments.length}</span>
        )}
      </h2>

      {/* ---------- The list ---------- */}
      {comments === null ? (
        <p className="mt-6 text-muted">Loading comments…</p>
      ) : loadFailed ? (
        <p className="mt-6 text-muted">Comments couldn't be loaded right now.</p>
      ) : comments.length === 0 ? (
        <p className="mt-6 text-muted">No comments yet. Be the first!</p>
      ) : (
        /* divide-y -> a thin line between comments (same trick as the post list) */
        <ol className="mt-6 divide-y divide-line">
          {comments.map((comment) => (
            /*
              flex gap-3 -> photo on the left, the comment on the right, 0.75rem apart
              items-start -> the photo stays at the top, even for a long comment
            */
            <li key={comment.id} className="flex items-start gap-3 py-5">
              <Avatar />

              {/*
                min-w-0 -> a flex child normally refuses to get narrower than its longest word.
                           This allows it, so wrap-break-word below can actually wrap long URLs.
                flex-1  -> take all the remaining width
              */}
              <div className="min-w-0 flex-1">
                {/* flex-wrap -> on a narrow phone the date drops under the name instead of squashing */}
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <p className="font-semibold">{comment.name}</p>
                  <time dateTime={comment.created_at} className="text-sm text-muted">
                    {formatCommentDate(comment.created_at)}
                  </time>
                </div>
                {/*
                  The comment is shown as PLAIN TEXT: React escapes it, so nobody can inject HTML or scripts.
                  whitespace-pre-line -> keep the line breaks the person typed
                  wrap-break-word     -> a very long word or URL wraps instead of overflowing on phones
                                         (Tailwind v4's name for the old break-words)
                */}
                <p className="mt-1 leading-relaxed wrap-break-word whitespace-pre-line">{comment.body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}

      {/* ---------- The form ---------- */}
      <form onSubmit={handleSubmit} className="mt-10 rounded-xl border border-line p-5 md:p-6">
        <h3 className="font-semibold">Leave a comment</h3>

        <div className="mt-4">
          <label htmlFor={nameId} className="block text-sm font-medium">
            Name
          </label>
          <input
            id={nameId}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME}
            required
            autoComplete="name"
            className={`mt-1 ${fieldClass}`}
          />
        </div>

        <div className="mt-4">
          <label htmlFor={bodyId} className="block text-sm font-medium">
            Comment
          </label>
          {/* resize-y -> can be made taller, but not wider (wider would break the layout) */}
          <textarea
            id={bodyId}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={MAX_BODY}
            required
            rows={4}
            className={`mt-1 resize-y ${fieldClass}`}
          />
          {/* Character counter, only once they're getting close */}
          {body.length > MAX_BODY - 200 && (
            <p className="mt-1 text-right text-xs text-muted tabular-nums">
              {body.length} / {MAX_BODY}
            </p>
          )}
        </div>

        {/*
          The bot trap ("honeypot"). Hidden from people in every way:
            sr-only        -> visually hidden
            aria-hidden    -> screen readers skip it
            tabIndex={-1}  -> Tab skips it
            autoComplete="off" -> password managers don't fill it
          Bots read the HTML, see a field, and fill it in. That's how we catch them.
        */}
        <div aria-hidden="true" className="sr-only">
          <label>
            Website
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </label>
        </div>

        {/* flex-wrap gap -> button and message side by side, stacked if there isn't room */}
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="submit"
            disabled={status === 'sending'}
            className="cursor-pointer rounded-full bg-leaf px-5 py-2 text-sm font-semibold text-bg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf disabled:cursor-default disabled:opacity-50"
          >
            {status === 'sending' ? 'Sending…' : 'Post comment'}
          </button>

          {/* role="status" -> screen readers announce this message when it appears */}
          <p role="status" className="text-sm">
            {status === 'sent' && (
              <span className="text-leaf">Thanks! Your comment will appear after it's reviewed.</span>
            )}
            {status === 'error' && (
              <span className="text-red-600 dark:text-red-400">Something went wrong. Please try again.</span>
            )}
          </p>
        </div>
      </form>
    </section>
  )
}
