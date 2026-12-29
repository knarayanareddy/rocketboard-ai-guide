-- Enable Row Level Security on tables that have policies defined in earlier
-- migrations but were created without RLS enabled (historical stubs).
-- ALTER TABLE ... ENABLE ROW LEVEL SECURITY is idempotent; existing policies
-- are left untouched.
--
-- learner_xp has no SELECT policy in earlier migrations, so with RLS enabled
-- every direct read would return zero rows. Add read policies that mirror
-- learner_badges: users can read their own XP, and pack members can read
-- XP rows for their packs (analytics reads by pack_id).

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_xp ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'learner_xp') THEN
    DROP POLICY IF EXISTS "Users can view their own XP" ON public.learner_xp;
    CREATE POLICY "Users can view their own XP"
      ON public.learner_xp FOR SELECT TO authenticated
      USING (auth.uid() = user_id);

    DROP POLICY IF EXISTS "Pack members can view members' XP" ON public.learner_xp;
    CREATE POLICY "Pack members can view members' XP"
      ON public.learner_xp FOR SELECT TO authenticated
      USING (public.is_pack_member(auth.uid(), pack_id));
  END IF;
END $$;
