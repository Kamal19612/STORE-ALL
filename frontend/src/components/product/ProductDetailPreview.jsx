import ProductImageCarousel from "./ProductImageCarousel";
import { getProductCopySections } from "../../utils/productCopy";

export function formatProductDetailPrice(price) {
  const n = price != null && price !== "" ? Number(price) : NaN;
  if (!Number.isFinite(n)) return "— FCFA";
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
}

export function getProductDetailAvailability(product) {
  const isArchived = product?.active === false;
  const stockNum = Number(product?.stock) || 0;
  const purchaseAllowed = product?.purchaseAllowed !== false;
  const isPurchasable =
    typeof product?.available === "boolean"
      ? product.available
      : !isArchived && purchaseAllowed && stockNum > 0;
  return {
    isArchived,
    stockNum,
    purchaseAllowed,
    isPurchasable,
    canPurchase: isPurchasable,
    isRuptureOnly: !isArchived && purchaseAllowed && stockNum === 0 && !isPurchasable,
  };
}

function zoneClass(mode, activeField, fieldKey) {
  if (mode !== "edit") return "";
  const base = "rounded-md transition-all text-left w-full";
  if (activeField === fieldKey) return `${base} ring-2 ring-primary bg-primary/5`;
  return `${base} hover:ring-1 hover:ring-primary/40 hover:bg-gray-50/80 dark:hover:bg-white/5 cursor-pointer`;
}

/**
 * Layout partagé de la fiche produit (popup public + aperçu admin).
 *
 * mode="readonly" : affichage boutique
 * mode="edit"     : zones cliquables ; fieldEditors[key] remplace la zone active (édition inline)
 */
export default function ProductDetailPreview({
  product,
  mode = "readonly",
  activeField = null,
  onActivateField,
  fieldEditors = null,
  imageContent = null,
  cartButton = null,
  showCartButton = true,
  headerActions = null,
  titleId,
  panelClassName = "product-detail-modal bg-white w-full max-w-2xl max-h-[90vh] rounded-lg flex flex-col shadow-xl",
  bodyClassName = "product-detail-modal__body overflow-y-auto px-6 pb-6 min-h-0",
  gridClassName = "product-detail-modal__grid grid grid-cols-1 sm:grid-cols-2 gap-6 min-w-0",
  showPlaceholders = false,
  categoryBadgeStyle,
  volumeFallbackToStock = true,
}) {
  if (!product) return null;

  const isEdit = mode === "edit";
  const activate = (field) => {
    if (isEdit && onActivateField) onActivateField(field);
  };

  const editor = (field) =>
    isEdit && fieldEditors?.[field] && activeField === field ? fieldEditors[field] : null;

  const { catalogDescription, usageInstructions, showCatalog, showUsage } =
    getProductCopySections(product);
  const { isArchived, stockNum, canPurchase, isRuptureOnly } =
    getProductDetailAvailability(product);

  const showCatalogBlock = showCatalog || showPlaceholders;
  const showUsageBlock = showUsage || showPlaceholders;

  const volumeText =
    (product.volumeWeight && String(product.volumeWeight).trim()) ||
    (volumeFallbackToStock && !isEdit ? product.stock : null) ||
    (showPlaceholders ? null : "Non spécifié");

  const nameText = product.name?.trim();
  const categoryText = product.categoryName?.trim() || (showPlaceholders ? null : "Catégorie");

  const nameEditor = editor("name");
  const categoryEditor = editor("categoryName");
  const shortEditor = editor("shortDescription");
  const descEditor = editor("description");
  const volumeEditor = editor("volumeWeight");
  const priceEditor = editor("price");

  return (
    <div className={panelClassName} role={isEdit ? "region" : undefined} aria-label={isEdit ? "Aperçu fiche produit" : undefined}>
      <div className="flex justify-between items-start px-4 sm:px-6 pt-4 sm:pt-6 pb-3 shrink-0">
        {nameEditor ? (
          <div className="flex-1 pr-4 min-w-0">{nameEditor}</div>
        ) : isEdit ? (
          <button
            type="button"
            onClick={() => activate("name")}
            className={`text-2xl font-bold pr-4 leading-tight flex-1 ${zoneClass(mode, activeField, "name")}`}
            style={{ color: "var(--secondary)" }}
          >
            {nameText ||
              (showPlaceholders ? (
                <span className="text-gray-400 italic text-xl">Nom du produit…</span>
              ) : (
                "—"
              ))}
          </button>
        ) : (
          <h2
            id={titleId}
            className="text-2xl font-bold pr-4 leading-tight"
            style={{ color: "var(--secondary)" }}
          >
            {nameText || "—"}
          </h2>
        )}
        {headerActions}
      </div>

      <div className={bodyClassName}>
        <div className={gridClassName}>
          <div className="min-w-0">
            {imageContent != null ? (
              imageContent
            ) : (
              <ProductImageCarousel
                key={product.id || "preview"}
                mainImage={product.mainImage}
                secondaryImages={product.secondaryImages}
                alt={product.name || "Produit"}
              />
            )}
            <div className="mt-3">
              {categoryEditor ? (
                categoryEditor
              ) : isEdit ? (
                <button
                  type="button"
                  onClick={() => activate("categoryName")}
                  className={`text-xs font-semibold px-3 py-1 rounded-full inline-block bg-transparent ${zoneClass(mode, activeField, "categoryName")}`}
                  style={categoryBadgeStyle || { color: "var(--primary)" }}
                >
                  {categoryText || (
                    <span className="text-gray-400 italic">Catégorie…</span>
                  )}
                </button>
              ) : (
                <span
                  className="text-xs font-semibold px-3 py-1 rounded-full inline-block bg-transparent"
                  style={categoryBadgeStyle || { color: "var(--primary)" }}
                >
                  {categoryText}
                </span>
              )}
            </div>
          </div>

          <div className="min-w-0">
            {showCatalogBlock ? (
              <div className="mb-3">
                <h3 className="font-bold mb-1 text-base" style={{ color: "var(--secondary)" }}>
                  Description
                </h3>
                {shortEditor ? (
                  shortEditor
                ) : isEdit ? (
                  <button
                    type="button"
                    onClick={() => activate("shortDescription")}
                    className={`w-full ${zoneClass(mode, activeField, "shortDescription")}`}
                  >
                    <p className="text-gray-700 dark:text-gray-300 text-sm first-letter:uppercase lowercase leading-snug px-2 py-1.5">
                      {String(product.shortDescription || "").trim() ? (
                        catalogDescription || product.shortDescription
                      ) : (
                        <span className="text-gray-400 italic normal-case">Description catalogue…</span>
                      )}
                    </p>
                  </button>
                ) : (
                  <p className="text-gray-700 text-sm first-letter:uppercase lowercase leading-snug">
                    {catalogDescription}
                  </p>
                )}
              </div>
            ) : null}

            {showUsageBlock ? (
              <div className="mb-3">
                <h3 className="font-bold mb-1 text-base" style={{ color: "var(--secondary)" }}>
                  Mode d&apos;emploi
                </h3>
                {descEditor ? (
                  descEditor
                ) : isEdit ? (
                  <button
                    type="button"
                    onClick={() => activate("description")}
                    className={`w-full ${zoneClass(mode, activeField, "description")}`}
                  >
                    <p className="text-gray-700 dark:text-gray-300 text-sm first-letter:uppercase lowercase leading-snug px-2 py-1.5">
                      {String(product.description || "").trim() ? (
                        usageInstructions || product.description
                      ) : (
                        <span className="text-gray-400 italic normal-case">Mode d&apos;emploi…</span>
                      )}
                    </p>
                  </button>
                ) : (
                  <p className="text-gray-700 text-sm first-letter:uppercase lowercase leading-snug">
                    {usageInstructions}
                  </p>
                )}
              </div>
            ) : null}

            <div className="mb-3">
              <h3 className="font-bold mb-1 text-base" style={{ color: "var(--secondary)" }}>
                Volume / Poids
              </h3>
              {volumeEditor ? (
                volumeEditor
              ) : isEdit ? (
                <button
                  type="button"
                  onClick={() => activate("volumeWeight")}
                  className={`w-full ${zoneClass(mode, activeField, "volumeWeight")}`}
                >
                  <p className="text-gray-700 dark:text-gray-300 text-sm first-letter:uppercase lowercase px-2 py-1.5">
                    {volumeText || (
                      <span className="text-gray-400 italic normal-case">Ex: 50ml, 100g…</span>
                    )}
                  </p>
                </button>
              ) : (
                <p className="text-gray-700 text-sm first-letter:uppercase lowercase">
                  {volumeText}
                </p>
              )}
            </div>

            {(stockNum === 0 || isArchived) && (
              <div className="mb-4 flex flex-wrap gap-2">
                {stockNum === 0 && (
                  <span
                    className="text-xs font-semibold px-2 py-1 rounded text-white"
                    style={{ backgroundColor: "var(--secondary)" }}
                  >
                    Rupture de stock
                  </span>
                )}
                {isArchived && (
                  <span className="text-xs font-semibold px-2 py-1 rounded text-white bg-gray-700">
                    Produit archivé
                  </span>
                )}
              </div>
            )}

            <div className="mb-4">
              <h3 className="font-bold mb-1 text-base" style={{ color: "var(--secondary)" }}>
                Prix
              </h3>
              {priceEditor ? (
                priceEditor
              ) : isEdit ? (
                <button
                  type="button"
                  onClick={() => activate("price")}
                  className={`w-full ${zoneClass(mode, activeField, "price")}`}
                >
                  <p className="text-3xl font-bold px-2 py-1.5" style={{ color: "var(--primary)" }}>
                    {formatProductDetailPrice(product.price)}
                  </p>
                </button>
              ) : (
                <p className="text-3xl font-bold" style={{ color: "var(--primary)" }}>
                  {formatProductDetailPrice(product.price)}
                </p>
              )}
            </div>

            {showCartButton ? (
              cartButton != null ? (
                cartButton
              ) : canPurchase ? (
                <button
                  type="button"
                  className="w-full py-3 rounded-lg font-bold transition flex items-center justify-center text-base"
                  style={{ backgroundColor: "var(--primary)", color: "var(--secondary)" }}
                  disabled
                >
                  <i className="fas fa-cart-plus mr-2" aria-hidden />
                  Ajouter au panier
                </button>
              ) : (
                <button
                  type="button"
                  className="w-full bg-gray-400 text-white py-3 rounded-lg font-bold cursor-not-allowed text-base"
                  disabled
                >
                  <i className="fas fa-times mr-2" aria-hidden />
                  {isArchived
                    ? "Produit archivé"
                    : isRuptureOnly
                      ? "Rupture de stock"
                      : "Non disponible"}
                </button>
              )
            ) : null}

            {isEdit && showCartButton ? (
              <p className="text-[10px] text-gray-400 mt-1 text-center">
                Aperçu boutique — bouton non cliquable
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
