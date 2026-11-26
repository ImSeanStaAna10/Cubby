-- Create a private profile-avatars bucket in Supabase Storage before running this file.
-- The API uploads normalized WebP images with the verified account's access token.
BEGIN;

DROP POLICY IF EXISTS "Profile avatar owner can read" ON storage.objects;
CREATE POLICY "Profile avatar owner can read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'profile-avatars'
  AND owner_id = (SELECT auth.uid())::text
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "Profile avatar owner can upload" ON storage.objects;
CREATE POLICY "Profile avatar owner can upload"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'profile-avatars'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND storage.extension(name) = 'webp'
);

DROP POLICY IF EXISTS "Profile avatar owner can remove" ON storage.objects;
CREATE POLICY "Profile avatar owner can remove"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'profile-avatars'
  AND owner_id = (SELECT auth.uid())::text
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

COMMIT;
