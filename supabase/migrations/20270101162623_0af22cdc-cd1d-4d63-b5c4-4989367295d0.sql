ALTER TYPE public.coin_type ADD VALUE IF NOT EXISTS 'reversal';
ALTER TYPE public.coin_type ADD VALUE IF NOT EXISTS 'funding';
ALTER TYPE public.coin_type ADD VALUE IF NOT EXISTS 'settlement';

CREATE TABLE public.coin_program_settings (
  id boolean PRIMARY KEY DEFAULT true,
  food_reward_rate numeric NOT NULL DEFAULT 0.03,
  grocery_reward_rate numeric NOT NULL DEFAULT 0.01,
  same_outlet_coin_value numeric NOT NULL DEFAULT 1,
  cross_outlet_coin_value numeric NOT NULL DEFAULT 0.5,
  redemption_cap_percent numeric NOT NULL DEFAULT 50,
  grocery_merchant_funding_percent numeric,
  updated_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT coin_program_settings_single_row CHECK (id),
  CONSTRAINT coin_program_food_rate_valid CHECK (food_reward_rate >= 0 AND food_reward_rate <= 1),
  CONSTRAINT coin_program_grocery_rate_valid CHECK (grocery_reward_rate >= 0 AND grocery_reward_rate <= 1),
  CONSTRAINT coin_program_same_value_valid CHECK (same_outlet_coin_value > 0),
  CONSTRAINT coin_program_cross_value_valid CHECK (cross_outlet_coin_value > 0),
  CONSTRAINT coin_program_cap_valid CHECK (redemption_cap_percent > 0 AND redemption_cap_percent <= 100),
  CONSTRAINT coin_program_funding_valid CHECK (grocery_merchant_funding_percent IS NULL OR (grocery_merchant_funding_percent > 0 AND grocery_merchant_funding_percent < 100))
);
GRANT SELECT ON public.coin_program_settings TO authenticated;
GRANT ALL ON public.coin_program_settings TO service_role;
ALTER TABLE public.coin_program_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can read Coin rules" ON public.coin_program_settings
  FOR SELECT TO authenticated USING (true);
INSERT INTO public.coin_program_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
CREATE TRIGGER update_coin_program_settings_updated_at BEFORE UPDATE ON public.coin_program_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.coin_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  source_transaction_id uuid NOT NULL UNIQUE REFERENCES public.coin_transactions(id) ON DELETE RESTRICT,
  origin_transaction_id uuid REFERENCES public.coin_transactions(id) ON DELETE RESTRICT,
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  original_coins numeric NOT NULL,
  remaining_coins numeric NOT NULL,
  is_legacy boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT coin_lots_original_valid CHECK (original_coins >= 0),
  CONSTRAINT coin_lots_remaining_valid CHECK (remaining_coins >= 0 AND remaining_coins <= original_coins)
);
GRANT SELECT ON public.coin_lots TO authenticated;
GRANT ALL ON public.coin_lots TO service_role;
ALTER TABLE public.coin_lots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own Coin lots" ON public.coin_lots
  FOR SELECT TO authenticated USING (auth.uid() = owner_id);
CREATE POLICY "Admins can view Coin lots" ON public.coin_lots
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE INDEX coin_lots_owner_created_idx ON public.coin_lots (owner_id, created_at, id);
CREATE INDEX coin_lots_restaurant_idx ON public.coin_lots (restaurant_id);

CREATE TABLE public.coin_lot_consumptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  lot_id uuid NOT NULL REFERENCES public.coin_lots(id) ON DELETE RESTRICT,
  transaction_id uuid NOT NULL REFERENCES public.coin_transactions(id) ON DELETE RESTRICT,
  coins numeric NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT coin_lot_consumptions_unique UNIQUE (lot_id, transaction_id),
  CONSTRAINT coin_lot_consumptions_positive CHECK (coins > 0)
);
GRANT SELECT ON public.coin_lot_consumptions TO authenticated;
GRANT ALL ON public.coin_lot_consumptions TO service_role;
ALTER TABLE public.coin_lot_consumptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own Coin usage" ON public.coin_lot_consumptions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins can view Coin usage" ON public.coin_lot_consumptions
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE INDEX coin_lot_consumptions_user_idx ON public.coin_lot_consumptions (user_id, created_at);
CREATE INDEX coin_lot_consumptions_transaction_idx ON public.coin_lot_consumptions (transaction_id);

ALTER TABLE public.restaurants
  ADD COLUMN coin_name text NOT NULL DEFAULT 'Munchii Coins',
  ADD COLUMN coin_color text NOT NULL DEFAULT 'coin',
  ADD COLUMN coin_icon text NOT NULL DEFAULT 'coins',
  ADD COLUMN coin_use_logo boolean NOT NULL DEFAULT false,
  ADD COLUMN cross_outlet_coins_enabled boolean NOT NULL DEFAULT true;

ALTER TABLE public.coin_transactions
  ADD COLUMN restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  ADD COLUMN direction text NOT NULL DEFAULT 'debit',
  ADD COLUMN value_amount numeric,
  ADD COLUMN related_transaction_id uuid REFERENCES public.coin_transactions(id) ON DELETE RESTRICT,
  ADD COLUMN transfer_id uuid,
  ADD COLUMN idempotency_key text,
  ADD COLUMN funding_source text,
  ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.coin_transactions
  ADD CONSTRAINT coin_transactions_direction_valid CHECK (direction IN ('credit', 'debit')),
  ADD CONSTRAINT coin_transactions_value_valid CHECK (value_amount IS NULL OR value_amount >= 0),
  ADD CONSTRAINT coin_transactions_funding_source_valid CHECK (funding_source IS NULL OR funding_source IN ('merchant', 'platform', 'pending'));

UPDATE public.coin_transactions ct
SET restaurant_id = o.restaurant_id
FROM public.orders o
WHERE ct.order_id = o.id AND ct.restaurant_id IS NULL;

UPDATE public.coin_transactions
SET direction = CASE WHEN type = 'earn' THEN 'credit' ELSE 'debit' END;

UPDATE public.coin_transactions
SET value_amount = coins
WHERE type = 'redeem' AND value_amount IS NULL;

UPDATE public.coin_transactions
SET idempotency_key = 'legacy:' || id::text
WHERE idempotency_key IS NULL;

CREATE INDEX coin_transactions_user_created_idx ON public.coin_transactions (user_id, created_at DESC);
CREATE INDEX coin_transactions_order_idx ON public.coin_transactions (order_id);
CREATE INDEX coin_transactions_restaurant_idx ON public.coin_transactions (restaurant_id);
CREATE UNIQUE INDEX coin_transactions_idempotency_key_unique ON public.coin_transactions (idempotency_key) WHERE idempotency_key IS NOT NULL;

INSERT INTO public.coin_lots (owner_id, source_transaction_id, origin_transaction_id, restaurant_id, original_coins, remaining_coins, is_legacy)
SELECT ct.user_id, ct.id, ct.id, ct.restaurant_id, ct.coins, ct.coins, ct.order_id IS NULL
FROM public.coin_transactions ct
WHERE ct.type = 'earn' AND ct.direction = 'credit'
ON CONFLICT (source_transaction_id) DO NOTHING;

DO $$
DECLARE
  v_tx record;
  v_lot record;
  v_left numeric;
  v_take numeric;
BEGIN
  FOR v_tx IN
    SELECT id, user_id, coins
    FROM public.coin_transactions
    WHERE type IN ('redeem', 'transfer')
    ORDER BY created_at, id
  LOOP
    v_left := v_tx.coins;
    FOR v_lot IN
      SELECT id, remaining_coins
      FROM public.coin_lots
      WHERE owner_id = v_tx.user_id AND remaining_coins > 0
      ORDER BY created_at, id
      FOR UPDATE
    LOOP
      EXIT WHEN v_left <= 0;
      v_take := LEAST(v_left, v_lot.remaining_coins);
      UPDATE public.coin_lots SET remaining_coins = remaining_coins - v_take WHERE id = v_lot.id;
      INSERT INTO public.coin_lot_consumptions (user_id, lot_id, transaction_id, coins)
      VALUES (v_tx.user_id, v_lot.id, v_tx.id, v_take)
      ON CONFLICT (lot_id, transaction_id) DO NOTHING;
      v_left := v_left - v_take;
    END LOOP;
  END LOOP;
END $$;