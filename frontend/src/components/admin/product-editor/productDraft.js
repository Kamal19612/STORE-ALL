/**
 * État brouillon partagé entre étape canvas (popup) et formulaire admin.
 * Pas d'ancien prix (oldPrice) — retiré du parcours de création/édition.
 */

export function createEmptyProductDraft() {
  return {
    name: "",
    slug: "",
    categoryName: "",
    price: "",
    stock: 0,
    shortDescription: "",
    description: "",
    volumeWeight: "",
    imageUrl: "",
    active: true,
    purchaseAllowed: true,
    requiresPdfForm: false,
    removeTemplatePdf: false,
    productTypeId: "",
    pdfDropdownAllowedOptions: {},
  };
}

export function slugifyProductName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

/** Convertit un lien Google Drive « fichier » en URL visualisable directe. */
export function normalizeDriveImageUrl(value) {
  const driveRegex = /https:\/\/drive\.google\.com\/file\/d\/([^/]+)/;
  const match = String(value || "").match(driveRegex);
  if (match?.[1]) {
    return `https://drive.google.com/uc?export=view&id=${match[1]}`;
  }
  return value;
}

export function formatPricePreview(price) {
  const n = price != null && price !== "" ? Number(price) : NaN;
  if (!Number.isFinite(n)) return "— FCFA";
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
}

export const CANVAS_FIELDS = [
  "name",
  "images",
  "categoryName",
  "shortDescription",
  "description",
  "volumeWeight",
  "price",
];

export function validateCanvasStep(draft, media) {
  const errors = [];
  if (!String(draft.name || "").trim()) errors.push("Le nom du produit est obligatoire.");
  if (!String(draft.categoryName || "").trim()) errors.push("La catégorie est obligatoire.");
  if (draft.price === "" || draft.price == null || Number.isNaN(Number(draft.price))) {
    errors.push("Le prix est obligatoire.");
  } else if (Number(draft.price) < 0) {
    errors.push("Le prix doit être positif ou nul.");
  }
  const hasMainImage =
    !!media.mainImageFile ||
    !!String(draft.imageUrl || "").trim() ||
    !!media.existingMainImageUrl;
  if (!hasMainImage) {
    errors.push("Image principale obligatoire (URL ou fichier).");
  }
  return errors;
}

export function validateAdminStep(draft) {
  const errors = [];
  if (!draft.productTypeId) errors.push("Choisissez un type de produit.");
  if (!String(draft.slug || "").trim()) errors.push("Le slug (URL) est obligatoire.");
  const stock = Number(draft.stock);
  if (!Number.isFinite(stock) || stock < 0) errors.push("Le stock doit être un entier ≥ 0.");
  return errors;
}
