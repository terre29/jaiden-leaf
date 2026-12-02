import { useEffect, useState } from 'react'
import { pillClass, pillIdleClass } from './pillClass'

// Share a post.
//   Phones (and browsers that support it): the system share sheet -> AirDrop, WhatsApp, Messages...
//     This is the Web Share API, the web's version of iOS's UIActivityViewController.
//   Everywhere else: copy the link and show "Copied" for 2 seconds.
export default function ShareButton({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false)

  // Hide "Copied" again after 2 seconds.
  // The cleanup (return) cancels the timer if the button disappears first.
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  async function share() {
    // The full address, e.g. https://yoursite.com/blog/my-post
    // (built from `path`, not the current URL, so a "#comments" at the end isn't shared)
    const url = window.location.origin + path

    // Does this browser have a share sheet? Desktop Firefox, for example, doesn't.
    // (TypeScript's types assume every browser has it, so we check at runtime with typeof.)
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url })
      } catch (error) {
        // AbortError = the visitor closed the share sheet. That's fine, not an error.
        if (error instanceof DOMException && error.name === 'AbortError') return
        console.error('Could not share', error)
      }
      return
    }

    // No share sheet: copy the link instead.
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch (error) {
      console.error('Could not copy link', error)
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      aria-label="Share this post"
      className={`${pillClass} ${copied ? 'border-leaf bg-leaf-soft text-leaf' : pillIdleClass}`}
    >
      {copied ? (
        // Check mark while "Copied" is showing
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-5 fill-none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      ) : (
        // Share icon: a box with an arrow going up out of it (the iOS share symbol)
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-5 fill-none transition-transform group-active:scale-90"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3v12" />
          <path d="m8 7 4-4 4 4" />
          <path d="M8 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-2" />
        </svg>
      )}
      {/* aria-live -> screen readers announce "Copied" when it appears */}
      <span aria-live="polite">{copied ? 'Copied' : 'Share'}</span>
    </button>
  )
}
