-- Types de produits (plateforme) + assignation boutique + FK produits.
CREATE TABLE IF NOT EXISTS product_types (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(120) NOT NULL,
    kind VARCHAR(20) NOT NULL,
    description TEXT,
    template_pdf_url VARCHAR(2048),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP,
    updated_at TIMESTAMP,
    CONSTRAINT ux_product_types_code UNIQUE (code)
);

CREATE INDEX IF NOT EXISTS idx_product_types_kind ON product_types (kind);
CREATE INDEX IF NOT EXISTS idx_product_types_active ON product_types (active);

CREATE TABLE IF NOT EXISTS store_product_types (
    id BIGSERIAL PRIMARY KEY,
    store_id BIGINT NOT NULL REFERENCES stores (id),
    product_type_id BIGINT NOT NULL REFERENCES product_types (id),
    created_at TIMESTAMP,
    CONSTRAINT ux_store_product_types UNIQUE (store_id, product_type_id)
);

CREATE INDEX IF NOT EXISTS idx_store_product_types_store ON store_product_types (store_id);
CREATE INDEX IF NOT EXISTS idx_store_product_types_type ON store_product_types (product_type_id);

ALTER TABLE products ADD COLUMN IF NOT EXISTS product_type_id BIGINT;

-- Seed type standard
INSERT INTO product_types (code, name, kind, description, active, created_at, updated_at)
SELECT 'standard', 'Produit standard', 'STANDARD',
       'Champs classiques : nom, catégorie, stock, prix, description, images. PDF optionnel au niveau produit.',
       TRUE, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM product_types WHERE code = 'standard');

-- Assigner « standard » à toutes les boutiques
INSERT INTO store_product_types (store_id, product_type_id, created_at)
SELECT s.id, pt.id, NOW()
FROM stores s
CROSS JOIN product_types pt
WHERE pt.code = 'standard'
  AND NOT EXISTS (
      SELECT 1 FROM store_product_types spt
      WHERE spt.store_id = s.id AND spt.product_type_id = pt.id
  );

-- Backfill produits sans type → standard
UPDATE products p
SET product_type_id = pt.id
FROM product_types pt
WHERE pt.code = 'standard'
  AND p.product_type_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_products_product_type_id ON products (product_type_id);
