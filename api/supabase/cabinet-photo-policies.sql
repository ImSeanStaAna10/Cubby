-- Run against the Supabase project after applying the cabinet decorations migration.
BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('cabinet-photos', 'cabinet-photos', false, 5242880, ARRAY['image/webp'])
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'cabinet-photos'
      AND public = false
      AND file_size_limit = 5242880
      AND allowed_mime_types = ARRAY['image/webp']
  ) THEN
    RAISE EXCEPTION 'Configure cabinet-photos as a private 5 MiB WebP bucket.';
  END IF;
END
$$;

DROP POLICY IF EXISTS "Cabinet photo owner can read" ON storage.objects;
CREATE POLICY "Cabinet photo owner can read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'cabinet-photos'
  AND owner_id = (SELECT auth.uid())::text
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "Cabinet photo owner can upload" ON storage.objects;
CREATE POLICY "Cabinet photo owner can upload"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'cabinet-photos'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND storage.extension(name) = 'webp'
);

DROP POLICY IF EXISTS "Cabinet photo owner can remove" ON storage.objects;
CREATE POLICY "Cabinet photo owner can remove"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'cabinet-photos'
  AND owner_id = (SELECT auth.uid())::text
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

COMMIT;
