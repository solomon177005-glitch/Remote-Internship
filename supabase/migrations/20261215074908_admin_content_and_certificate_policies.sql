/*
# Allow admins to revoke certificates and manage content

1. Security changes
- Add UPDATE policy on certificates for admins (revoke / re-issue from the admin area).
- Admin UPDATEs on weeks were already granted to service_role only; grant authenticated
  admins UPDATE on weeks, quiz_bank, and project_ideas so the in-app content manager works.
- admin_notes: grant admins INSERT (they write resubmission notes) and SELECT is already open.

2. Notes
- RLS predicates still verify profiles.role = 'admin', so only admins gain these rights.
- Students' own-row policies are unchanged.
*/

DROP POLICY IF EXISTS "certificates_admin_update" ON public.certificates;
CREATE POLICY "certificates_admin_update"
ON public.certificates FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

GRANT SELECT, INSERT, UPDATE ON public.admin_notes TO authenticated;

DROP POLICY IF EXISTS "admin_notes_admin_insert" ON public.admin_notes;
CREATE POLICY "admin_notes_admin_insert"
ON public.admin_notes FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

GRANT UPDATE ON public.weeks TO authenticated;
DROP POLICY IF EXISTS "weeks_admin_update" ON public.weeks;
CREATE POLICY "weeks_admin_update"
ON public.weeks FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_bank TO authenticated;
DROP POLICY IF EXISTS "quiz_bank_admin_write" ON public.quiz_bank;
CREATE POLICY "quiz_bank_admin_write"
ON public.quiz_bank FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_ideas TO authenticated;
DROP POLICY IF EXISTS "project_ideas_admin_write" ON public.project_ideas;
CREATE POLICY "project_ideas_admin_write"
ON public.project_ideas FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));
