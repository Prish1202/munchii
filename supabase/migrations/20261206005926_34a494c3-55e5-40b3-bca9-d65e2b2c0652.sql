CREATE OR REPLACE FUNCTION public.smart_food_search(_restaurant_id uuid, _q text, _limit integer DEFAULT 30, _offset integer DEFAULT 0)
 RETURNS TABLE(item_id uuid, score real, match_type text, corrected_query text, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
  SELECT s.id, s.sc::real, s.kind, corrected, count(*) OVER ()
  FROM scored s ORDER BY s.sc DESC, s.nm LIMIT lim OFFSET off;
END $function$;