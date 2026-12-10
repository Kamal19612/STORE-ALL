-- Restrictions d'options AcroForm (listes déroulantes) au niveau produit.
-- Null / JSON vide = toutes les options du PDF (« tout afficher »).
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS pdf_dropdown_allowed_options TEXT;

COMMENT ON COLUMN products.pdf_dropdown_allowed_options IS
    'JSON { nomChampPDF: [options autorisées] }. Null ou {} = toutes les options du PDF.';
