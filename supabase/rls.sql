-- ============================================================
-- Sutarya Rugs — Supabase Row Level Security (spec Section H)
--
-- Run ONCE in the Supabase SQL editor after `prisma migrate deploy`.
--
-- Model: ALL data access happens through server-side code (Prisma,
-- connecting as the `postgres` role, which bypasses RLS by ownership).
-- The anon/authenticated API keys must NOT be able to read or write any
-- application table directly. Therefore: enable RLS on every table and
-- add NO permissive policies. With RLS enabled and no policies, the
-- anon key gets zero rows on every table (deny by default).
--
-- The service role key bypasses RLS and is used only inside server-only
-- modules (storage uploads).
-- ============================================================

-- 1. Deny direct API access on every application table.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'Profile','Address','Collection','Product','ProductVariant','ProductImage',
    'Cart','CartItem','WishlistItem','Order','OrderItem','Payment','OrderEvent',
    'Review','Coupon','Enquiry','BlogPost','SitePage','SiteSetting','AuditLog',
    'RateLimitBucket'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- 2. Revoke default grants from anon/authenticated on the public schema.
REVOKE ALL ON SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- 3. Storage buckets for images.
--    'products'   — product/collection/blog images (public read, admin-only
--                   write via service role from server code).
--    'enquiries'  — custom-order/wholesale attachments (public read via
--                   random file names, written only by the validated server
--                   upload route).
INSERT INTO storage.buckets (id, name, public)
VALUES ('products', 'products', true), ('enquiries', 'enquiries', true)
ON CONFLICT (id) DO NOTHING;

-- Storage object policies: only the service role (server code) may write.
-- The public may read objects in these two buckets only.
DROP POLICY IF EXISTS "public read products bucket" ON storage.objects;
CREATE POLICY "public read products bucket" ON storage.objects
  FOR SELECT USING (bucket_id = 'products');
DROP POLICY IF EXISTS "public read enquiries bucket" ON storage.objects;
CREATE POLICY "public read enquiries bucket" ON storage.objects
  FOR SELECT USING (bucket_id = 'enquiries');

-- 4. Verification: every application table must report rls_enabled = true.
--    (_prisma_migrations is Prisma's internal bookkeeping table — it holds
--    no user data and anon cannot reach it after the REVOKE above.)
SELECT tablename, rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename <> '_prisma_migrations'
ORDER BY tablename;
