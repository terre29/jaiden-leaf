-- Image storage for blog posts.
-- Run this ONCE in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- (Kept in the repo so you always know how the bucket is set up.)

-- A "bucket" is a folder in Supabase Storage.
--   public = true      -> anyone can VIEW a file if they know its URL (needed for <img> on the blog)
--   file_size_limit    -> 3 MB max per file, so a huge photo can't sneak in by accident
--   allowed_mime_types -> images only
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-images',
  'post-images',
  true,
  3 * 1024 * 1024,
  array['image/webp', 'image/avif', 'image/jpeg', 'image/png', 'image/gif', 'image/svg+xml']
);

-- There are NO policies on storage.objects for this bucket, on purpose:
--   - viewing works anyway, because the bucket is public
--   - visitors can't upload, change, delete or even list files
--   - YOU upload from the Supabase dashboard, which is allowed to do everything
