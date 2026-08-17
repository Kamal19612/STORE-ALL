-- Cloisonnement multi-boutique : rattacher outbox / push client à stores.
ALTER TABLE notification_outbox ADD COLUMN IF NOT EXISTS store_id BIGINT;
ALTER TABLE customer_push_subscriptions ADD COLUMN IF NOT EXISTS store_id BIGINT;

UPDATE notification_outbox n
SET store_id = o.store_id
FROM orders o
WHERE n.order_id = o.id
  AND n.store_id IS NULL
  AND o.store_id IS NOT NULL;

UPDATE customer_push_subscriptions c
SET store_id = o.store_id
FROM orders o
WHERE c.order_number = o.order_number
  AND c.store_id IS NULL
  AND o.store_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notif_outbox_store_id ON notification_outbox (store_id);
CREATE INDEX IF NOT EXISTS idx_customer_push_store_id ON customer_push_subscriptions (store_id);
CREATE INDEX IF NOT EXISTS idx_customer_push_order_number ON customer_push_subscriptions (order_number);
