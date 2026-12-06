CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS fuzzystrmatch WITH SCHEMA extensions;

-- 1. Product aliases / tags and a maintained search document
ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS search_tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS search_document text NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION public.menu_item_search_document(_name text, _description text, _tags text[], _options jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT lower(btrim(regexp_replace(
    coalesce(_name,'') || ' ' || coalesce(_description,'') || ' ' || coalesce(array_to_string(_tags,' '),'') || ' ' ||
    coalesce((SELECT string_agg(o->>'label',' ') FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_options)='array' THEN _options ELSE '[]'::jsonb END) o),''),
    '\s+',' ','g')))
$$;

CREATE OR REPLACE FUNCTION public.set_menu_item_search_document()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  NEW.search_tags := coalesce((SELECT array_agg(DISTINCT t) FROM (SELECT lower(btrim(x)) t FROM unnest(coalesce(NEW.search_tags,'{}')) x) s WHERE length(t) BETWEEN 1 AND 60), '{}');
  IF array_length(NEW.search_tags,1) > 40 THEN NEW.search_tags := NEW.search_tags[1:40]; END IF;
  NEW.search_document := public.menu_item_search_document(NEW.name, NEW.description, NEW.search_tags, NEW.quantity_options);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_menu_item_search_document ON public.menu_items;
CREATE TRIGGER trg_menu_item_search_document BEFORE INSERT OR UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.set_menu_item_search_document();

ALTER TABLE public.menu_items DISABLE TRIGGER update_menu_items_updated_at;
UPDATE public.menu_items SET search_document = public.menu_item_search_document(name, description, search_tags, quantity_options);
ALTER TABLE public.menu_items ENABLE TRIGGER update_menu_items_updated_at;

CREATE INDEX IF NOT EXISTS idx_menu_items_search_document_trgm ON public.menu_items USING gin (search_document extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant_available ON public.menu_items (restaurant_id, available);

-- 2. Shared Hinglish / Hindi / misspelling dictionary
CREATE TABLE IF NOT EXISTS public.search_synonyms (
  term text PRIMARY KEY,
  canonical text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.search_synonyms TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.search_synonyms TO authenticated;
GRANT ALL ON public.search_synonyms TO service_role;
ALTER TABLE public.search_synonyms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read search synonyms" ON public.search_synonyms FOR SELECT USING (true);
CREATE POLICY "Admins can add search synonyms" ON public.search_synonyms FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'admin'::app_role));
CREATE POLICY "Admins can edit search synonyms" ON public.search_synonyms FOR UPDATE TO authenticated USING (has_role(auth.uid(),'admin'::app_role)) WITH CHECK (has_role(auth.uid(),'admin'::app_role));
CREATE POLICY "Admins can delete search synonyms" ON public.search_synonyms FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'::app_role));
CREATE INDEX IF NOT EXISTS idx_search_synonyms_term_trgm ON public.search_synonyms USING gin (term extensions.gin_trgm_ops);

INSERT INTO public.search_synonyms (term, canonical) VALUES
 ('pyaaz','onion'),('pyaz','onion'),('pyaj','onion'),('piyaz','onion'),('kanda','onion'),('प्याज','onion'),('onian','onion'),
 ('doodh','milk'),('dudh','milk'),('dood','milk'),('दूध','milk'),
 ('panner','paneer'),('paner','paneer'),('pneer','paneer'),('पनीर','paneer'),
 ('aloo','potato'),('alu','potato'),('batata','potato'),('आलू','potato'),
 ('tamatar','tomato'),('tamater','tomato'),('टमाटर','tomato'),
 ('chiken','chicken'),('chikan','chicken'),('chicken','chicken'),('murgh','chicken'),('murga','chicken'),('चिकन','chicken'),
 ('biryni','biryani'),('biriyani','biryani'),('briyani','biryani'),('biriani','biryani'),('बिरयानी','biryani'),
 ('chawal','rice'),('chaawal','rice'),('चावल','rice'),
 ('aata','atta'),('आटा','atta'),
 ('anda','egg'),('ande','egg'),('अंडा','egg'),
 ('chai','tea'),('chay','tea'),('चाय','tea'),
 ('pani','water'),('paani','water'),('पानी','water'),
 ('namak','salt'),('नमक','salt'),
 ('cheeni','sugar'),('chini','sugar'),('shakkar','sugar'),('चीनी','sugar'),
 ('dahi','curd'),('दही','curd'),
 ('makhan','butter'),('makkhan','butter'),('मक्खन','butter'),
 ('mirch','chilli'),('mirchi','chilli'),('मिर्च','chilli'),
 ('adrak','ginger'),('अदरक','ginger'),
 ('lahsun','garlic'),('lehsun','garlic'),('लहसुन','garlic'),
 ('dhaniya','coriander'),('धनिया','coriander'),
 ('nimbu','lemon'),('neembu','lemon'),('नींबू','lemon'),
 ('kela','banana'),('केला','banana'),
 ('seb','apple'),('सेब','apple'),
 ('sabzi','vegetable'),('sabji','vegetable'),('सब्जी','vegetable'),
 ('biskut','biscuit'),('buiscuit','biscuit'),('biscut','biscuit'),('बिस्किट','biscuit'),
 ('dal','dal'),('daal','dal'),('दाल','dal'),
 ('tel','oil'),('तेल','oil'),
 ('sandwhich','sandwich'),('sandwitch','sandwich'),
 ('piza','pizza'),('pizaa','pizza'),('पिज़्ज़ा','pizza'),
 ('burgur','burger'),('barger','burger'),('बर्गर','burger'),
 ('cofee','coffee'),('coffe','coffee'),('kaafi','coffee'),('कॉफी','coffee'),
 ('noodle','noodles'),('nudles','noodles'),
 ('cold drink','soft drink'),('colddrink','soft drink')
ON CONFLICT (term) DO NOTHING;

-- 3. Outlet-scoped smart search
CREATE OR REPLACE FUNCTION public.smart_food_search(_restaurant_id uuid, _q text, _limit integer DEFAULT 30, _offset integer DEFAULT 0)
RETURNS TABLE(item_id uuid, score real, match_type text, corrected_query text, total_count bigint)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO 'public', 'extensions'
AS $$
#variable_conflict use_column
DECLARE
  q text; t text; c text; exp_q text; corrected text;
  exp_toks text[] := '{}'; cor_toks text[] := '{}'; phrases text[];
  lim int; off int; tsq tsquery;
BEGIN
  q := left(lower(btrim(regexp_replace(coalesce(_q,''), '\s+', ' ', 'g'))), 80);
  IF _restaurant_id IS NULL OR length(q) < 1 THEN RETURN; END IF;
  lim := least(greatest(coalesce(_limit,30),1),50);
  off := least(greatest(coalesce(_offset,0),0),1000);

  -- synonym expansion (whole phrase, then per word with typo tolerance)
  SELECT s.canonical INTO c FROM search_synonyms s WHERE s.term = q;
  IF c IS NOT NULL THEN
    exp_toks := string_to_array(c, ' ');
  ELSE
    FOREACH t IN ARRAY string_to_array(q, ' ') LOOP
      c := NULL;
      SELECT s.canonical INTO c FROM search_synonyms s WHERE s.term = t;
      IF c IS NULL AND length(t) >= 4 THEN
        SELECT s.canonical INTO c FROM search_synonyms s
          WHERE s.term % t AND similarity(s.term, t) >= 0.45
          ORDER BY similarity(s.term, t) DESC LIMIT 1;
      END IF;
      exp_toks := exp_toks || coalesce(c, t);
    END LOOP;
  END IF;
  exp_q := array_to_string(exp_toks, ' ');

  -- spelling correction against this outlet's own vocabulary
  FOREACH t IN ARRAY string_to_array(exp_q, ' ') LOOP
    IF length(t) < 3 OR EXISTS (SELECT 1 FROM menu_items m WHERE m.restaurant_id = _restaurant_id AND m.available AND strpos(m.search_document, t) > 0) THEN
      cor_toks := cor_toks || t;
    ELSE
      c := NULL;
      SELECT v.w INTO c FROM (
        SELECT DISTINCT w FROM menu_items m, regexp_split_to_table(m.search_document, '[\s,.;:/()\-]+') w
        WHERE m.restaurant_id = _restaurant_id AND m.available AND length(w) >= 2 AND length(w) <= 40
      ) v
      WHERE similarity(v.w, t) >= 0.3
         OR levenshtein(v.w, t) <= CASE WHEN length(t) >= 7 THEN 2 ELSE 1 END
         OR (t ~ '^[a-z]{3,}$' AND v.w ~ '^[a-z]{3,}$' AND dmetaphone(v.w) = dmetaphone(t) AND abs(length(v.w) - length(t)) <= 2)
      ORDER BY levenshtein(v.w, t), similarity(v.w, t) DESC LIMIT 1;
      cor_toks := cor_toks || coalesce(c, t);
    END IF;
  END LOOP;
  corrected := array_to_string(cor_toks, ' ');
  phrases := ARRAY(SELECT DISTINCT x FROM unnest(ARRAY[q, exp_q, corrected]) x);

  BEGIN
    SELECT to_tsquery('simple', string_agg(regexp_replace(x, '[^[:alnum:]]', '', 'g') || ':*', ' & '))
      INTO tsq FROM unnest(cor_toks) x WHERE regexp_replace(x, '[^[:alnum:]]', '', 'g') <> '';
  EXCEPTION WHEN OTHERS THEN tsq := NULL;
  END;

  RETURN QUERY
  WITH items AS (
    SELECT m.id, lower(m.name) nm, m.search_document doc, lower(coalesce(mc.name,'')) cat,
           lower(array_to_string(m.search_tags,' ')) tags
    FROM menu_items m LEFT JOIN menu_categories mc ON mc.id = m.category_id
    WHERE m.restaurant_id = _restaurant_id AND m.available
  ), scored AS (
    SELECT i.id, i.nm, s.sc, s.kind
    FROM items i
    CROSS JOIN LATERAL (
      SELECT x.sc - CASE WHEN x.p = corrected AND x.p <> q AND x.p <> exp_q THEN 15 ELSE 0 END AS sc,
             CASE WHEN x.p = corrected AND x.p <> q AND x.p <> exp_q THEN 'corrected'
                  WHEN x.sc >= 75 THEN 'exact' WHEN x.sc >= 50 THEN 'related' ELSE 'similar' END AS kind
      FROM (
        SELECT p, (CASE
          WHEN i.nm = p THEN 100
          WHEN left(i.nm, length(p)) = p THEN 90
          WHEN strpos(i.nm, p) > 0 THEN 80
          WHEN (SELECT bool_and(strpos(i.nm, y) > 0) FROM unnest(string_to_array(p, ' ')) y) THEN 75
          WHEN strpos(i.tags, p) > 0 OR strpos(i.cat, p) > 0 THEN 62
          WHEN (SELECT bool_and(strpos(i.doc || ' ' || i.cat, y) > 0) FROM unnest(string_to_array(p, ' ')) y) THEN 55
          WHEN tsq IS NOT NULL AND to_tsvector('simple', i.doc || ' ' || i.cat) @@ tsq THEN 50
          WHEN length(p) >= 3 AND word_similarity(p, i.nm) >= 0.45 THEN 20 + 30 * word_similarity(p, i.nm)
          ELSE 0 END)::real AS sc
        FROM unnest(phrases) p
      ) x
      ORDER BY 1 DESC LIMIT 1
    ) s
    WHERE s.sc > 0
  )
  SELECT s.id, s.sc, s.kind, corrected, count(*) OVER ()
  FROM scored s ORDER BY s.sc DESC, s.nm LIMIT lim OFFSET off;
END $$;

REVOKE ALL ON FUNCTION public.smart_food_search(uuid, text, integer, integer) FROM public;
GRANT EXECUTE ON FUNCTION public.smart_food_search(uuid, text, integer, integer) TO anon, authenticated, service_role;