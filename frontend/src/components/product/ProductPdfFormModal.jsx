import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import { toast } from "react-toastify";

import useCartStore from "../../store/cartStore";
import usePdfFormModalStore from "../../store/pdfFormModalStore";
import productService from "../../services/productService";
import { getProductCopySections } from "../../utils/productCopy";
import ProductImageCarousel from "./ProductImageCarousel";
import {
  extractPdfFormFields,
  fetchProductPdfTemplate,
  fillPdfTemplate,
  validatePdfFieldValues,
} from "../../utils/pdfFormUtils";
import { applyPdfDropdownFilters } from "../../utils/pdfDropdownOptions";

const formatPrice = (price) => {
  if (price == null || price === "") return "—";
  return `${String(price).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
};

const ProductPdfFormModal = () => {
  const product = usePdfFormModalStore((s) => s.product);
  const close = usePdfFormModalStore((s) => s.close);
  const addItem = useCartStore((s) => s.addItem);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fields, setFields] = useState([]);
  const [values, setValues] = useState({});
  const [templateBuffer, setTemplateBuffer] = useState(null);
  const [error, setError] = useState(null);
  const [resolvedProduct, setResolvedProduct] = useState(null);

  const productSlug = product?.slug;
  const productId = product?.id;

  useEffect(() => {
    if (!product) {
      setResolvedProduct(null);
      return undefined;
    }
    setResolvedProduct(product);

    let cancelled = false;
    if (product.slug) {
      productService
        .getProductBySlug(product.slug)
        .then((full) => {
          if (!cancelled && full) {
            setResolvedProduct({ ...product, ...full });
          }
        })
        .catch(() => {
          /* garder le produit catalogue */
        });
    }

    return () => {
      cancelled = true;
    };
  }, [product, productId, productSlug]);

  useEffect(() => {
    if (!productSlug) return undefined;

    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let cancelled = false;
    setLoading(true);
    setError(null);
    setFields([]);
    setValues({});
    setTemplateBuffer(null);

    (async () => {
      try {
        const buffer = await fetchProductPdfTemplate(productSlug);
        if (cancelled) return;
        const extracted = await extractPdfFormFields(buffer);
        if (cancelled) return;
        const initial = {};
        extracted.forEach((field) => {
          initial[field.name] = field.kind === "checkbox" ? false : "";
        });
        setTemplateBuffer(buffer);
        setFields(extracted);
        setValues(initial);
      } catch (err) {
        if (!cancelled) {
          const msg =
            err?.response?.data?.message ||
            err?.message ||
            "Impossible de charger le formulaire PDF.";
          setError(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      document.body.style.overflow = prev;
    };
  }, [productSlug, productId]);

  if (!product) return null;

  const displayProduct = resolvedProduct || product;
  const { catalogDescription, usageInstructions, showCatalog, showUsage } =
    getProductCopySections(displayProduct);
  const fieldsForUi = applyPdfDropdownFilters(
    fields,
    displayProduct?.pdfDropdownAllowedOptions,
  );

  const isArchived = displayProduct.active === false;
  const stockNum = Number(displayProduct.stock) || 0;
  const purchaseAllowed = displayProduct.purchaseAllowed !== false;

  const handleChange = (name, kind, raw) => {
    setValues((prev) => ({
      ...prev,
      [name]: kind === "checkbox" ? Boolean(raw) : raw,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!templateBuffer) return;

    try {
      validatePdfFieldValues(fieldsForUi, values);
    } catch (err) {
      toast.error(err.message);
      return;
    }

    setSubmitting(true);
    try {
      const filledPdfBlob = await fillPdfTemplate(templateBuffer, values);
      addItem(displayProduct, { pdfFieldValues: values, filledPdfBlob });
      toast.success("✓ Produit personnalisé ajouté au panier");
      close();
    } catch (err) {
      toast.error(err?.message || "Erreur lors de la génération du PDF.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget && !submitting) close();
  };

  const sectionTitleClass = "font-bold mb-1 text-sm text-gray-900";
  const sectionBodyClass = "text-gray-700 text-sm leading-snug";

  return createPortal(
    <div
      className="fixed inset-0 bg-black/55 z-[400] flex items-center justify-center p-4 backdrop-blur-sm"
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-form-modal-title"
    >
      <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-xl flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-3 border-b border-gray-100 shrink-0">
          <h2
            id="pdf-form-modal-title"
            className="text-xl sm:text-2xl font-bold leading-tight pr-2"
            style={{ color: "var(--secondary, #1f2937)" }}
          >
            {displayProduct.name}
          </h2>
          <button
            type="button"
            onClick={close}
            disabled={submitting}
            className="p-2 text-gray-400 hover:text-gray-600 rounded-lg shrink-0"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="overflow-y-auto px-5 sm:px-6 py-4 space-y-5 flex-1">
            {/* Infos produit (comme la fiche détail) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 min-w-0">
              <div className="min-w-0">
                <ProductImageCarousel
                  key={displayProduct.id}
                  mainImage={displayProduct.mainImage}
                  secondaryImages={displayProduct.secondaryImages}
                  alt={displayProduct.name}
                />
                <div className="mt-3">
                  <span
                    className="text-xs font-semibold px-3 py-1 rounded-full inline-block"
                    style={{ color: "var(--primary)" }}
                  >
                    {displayProduct.categoryName || "Catégorie"}
                  </span>
                </div>
              </div>

              <div className="min-w-0 space-y-3">
                {showCatalog ? (
                  <div>
                    <h3 className={sectionTitleClass} style={{ color: "var(--secondary, #111827)" }}>
                      Description
                    </h3>
                    <p className={sectionBodyClass}>{catalogDescription}</p>
                  </div>
                ) : null}

                {showUsage ? (
                  <div>
                    <h3 className={sectionTitleClass} style={{ color: "var(--secondary, #111827)" }}>
                      Mode d&apos;emploi
                    </h3>
                    <p className={sectionBodyClass}>{usageInstructions}</p>
                  </div>
                ) : null}

                <div>
                  <h3 className={sectionTitleClass} style={{ color: "var(--secondary, #111827)" }}>
                    Volume / Poids
                  </h3>
                  <p className={sectionBodyClass}>
                    {displayProduct.volumeWeight || "Non spécifié"}
                  </p>
                </div>

                <div>
                  <h3 className={sectionTitleClass} style={{ color: "var(--secondary, #111827)" }}>
                    Stock
                  </h3>
                  <p className={sectionBodyClass}>
                    {stockNum > 0 ? `${stockNum} disponible(s)` : "Rupture de stock"}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {stockNum === 0 && (
                    <span
                      className="text-xs font-semibold px-2 py-1 rounded text-white"
                      style={{ backgroundColor: "var(--secondary, #374151)" }}
                    >
                      Rupture de stock
                    </span>
                  )}
                  {isArchived && (
                    <span className="text-xs font-semibold px-2 py-1 rounded text-white bg-gray-700">
                      Produit archivé
                    </span>
                  )}
                  {!purchaseAllowed && (
                    <span className="text-xs font-semibold px-2 py-1 rounded text-white bg-gray-500">
                      Non disponible à la vente
                    </span>
                  )}
                </div>

                <div>
                  <h3 className={sectionTitleClass} style={{ color: "var(--secondary, #111827)" }}>
                    Prix
                  </h3>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <p className="text-2xl font-bold" style={{ color: "var(--primary)" }}>
                      {formatPrice(displayProduct.price)}
                    </p>
                    {displayProduct.oldPrice != null &&
                    Number(displayProduct.oldPrice) > Number(displayProduct.price) ? (
                      <p className="text-sm text-gray-400 line-through">
                        {formatPrice(displayProduct.oldPrice)}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            {/* Formulaire AcroForm */}
            <div className="border-t border-gray-100 pt-4 space-y-4">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-10 text-gray-500">
                  <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" />
                  <p className="text-sm">Chargement du formulaire…</p>
                </div>
              ) : null}

              {error ? (
                <div className="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              ) : null}

              {!loading && !error
                ? fieldsForUi.map((field, index) => (
                    <div key={`${field.name}-${index}`}>
                      {field.kind === "checkbox" ? (
                        <label className="flex items-center gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(values[field.name])}
                            onChange={(e) =>
                              handleChange(field.name, field.kind, e.target.checked)
                            }
                            className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary"
                          />
                          <span className="text-sm font-semibold text-gray-800">{field.label}</span>
                        </label>
                      ) : (
                        <>
                          <label
                            htmlFor={field.fieldId || `pdf-field-${index}`}
                            className="block text-sm font-bold text-gray-700 mb-1.5"
                          >
                            {field.label}
                          </label>
                          {(field.kind === "select" || field.kind === "dropdown") &&
                          field.options?.length > 0 ? (
                            <select
                              id={field.fieldId || `pdf-field-${index}`}
                              value={values[field.name] ?? ""}
                              onChange={(e) =>
                                handleChange(field.name, field.kind, e.target.value)
                              }
                              required
                              className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary outline-none"
                            >
                              <option value="">— Choisir —</option>
                              {field.options.map((opt) => (
                                <option key={`${field.name}-${opt}`} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              id={field.fieldId || `pdf-field-${index}`}
                              type={
                                field.kind === "text" &&
                                /exemplaire|quantit|nombre|qty/i.test(field.name)
                                  ? "number"
                                  : "text"
                              }
                              min={0}
                              value={values[field.name] ?? ""}
                              onChange={(e) =>
                                handleChange(field.name, field.kind, e.target.value)
                              }
                              required
                              className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary outline-none"
                            />
                          )}
                        </>
                      )}
                    </div>
                  ))
                : null}
            </div>
          </div>

          <div className="px-5 sm:px-6 py-4 border-t border-gray-100 bg-gray-50 shrink-0 flex gap-3">
            <button
              type="button"
              onClick={close}
              disabled={submitting}
              className="flex-1 py-3 rounded-lg border border-gray-200 text-gray-700 font-bold text-sm hover:bg-white transition-colors disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading || !!error || submitting}
              className="flex-1 py-3 rounded-lg font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              style={{ backgroundColor: "var(--primary)", color: "var(--secondary)" }}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Ajouter au panier
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};

export default ProductPdfFormModal;
