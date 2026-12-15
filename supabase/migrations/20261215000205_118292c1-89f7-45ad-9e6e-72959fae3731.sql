CREATE OR REPLACE FUNCTION public.guard_restaurant_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.is_active IS DISTINCT FROM OLD.is_active
     AND NEW.is_active
     AND NULLIF(BTRIM(COALESCE(NEW.photo_url, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Add an outlet photo or logo before going online';
  END IF;

  IF auth.uid() IS NULL OR has_role(auth.uid(), 'admin'::app_role) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.verification_status := 'draft';
    NEW.is_active := false;
    RETURN NEW;
  END IF;
  IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
     AND NOT (OLD.verification_status IN ('draft','rejected') AND NEW.verification_status = 'pending') THEN
    RAISE EXCEPTION 'Only admins can change verification status';
  END IF;
  IF NEW.is_active IS DISTINCT FROM OLD.is_active AND NEW.is_active AND NEW.verification_status <> 'verified' THEN
    RAISE EXCEPTION 'Outlet must be verified before going online';
  END IF;
  RETURN NEW;
END
$function$;