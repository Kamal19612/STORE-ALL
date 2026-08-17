-- Date/heure de livraison effective (figée à la validation livreur).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMP;

UPDATE orders o
SET delivered_at = o.updated_at
WHERE o.status = 'DELIVERED'
  AND o.delivered_at IS NULL
  AND o.updated_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_delivered_at ON orders (delivered_at);
