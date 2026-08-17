import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import useCartStore from "../../../store/cartStore";
import { useStorefrontBranding } from "../../../context/StorefrontBrandingContext";
import ProductDetailPreview, {
  getProductDetailAvailability,
} from "../../../components/product/ProductDetailPreview";
import { buildBrandsamaThemeStyle } from "../utils/brandsamaThemeStyle";
import { parseBrandsamaVitrineConfig } from "../utils/parseVitrineConfig";
import {
  needsPdfBeforeCart,
  requestAddProductToCart,
  requestToggleProductInCart,
} from "../../../utils/productCartFlow";

export default function BrandsamaProductDetailModal({ product, onClose }) {
  const { displayName, vitrineConfig } = useStorefrontBranding();
  const themeStyle = useMemo(
    () =>
      buildBrandsamaThemeStyle(
        parseBrandsamaVitrineConfig(vitrineConfig, { displayName }),
      ),
    [vitrineConfig, displayName],
  );
  const isProductInCart = useCartStore((state) => state.isProductInCart);
  const items = useCartStore((state) => state.items);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("bs-modal-open");
    return () => {
      document.body.style.overflow = prev;
      document.body.classList.remove("bs-modal-open");
    };
  }, []);

  if (!product) return null;

  const { canPurchase, isArchived, isRuptureOnly } = getProductDetailAvailability(product);
  const requiresPdf = needsPdfBeforeCart(product);
  const isInCart = !requiresPdf && isProductInCart(product.id);
  const pdfLinesInCart = requiresPdf
    ? items.filter((item) => item.id === product.id && item.hasPdfCustomization).length
    : 0;

  const handleAddToCart = (e) => {
    e.stopPropagation();
    if (!canPurchase) return;
    if (requiresPdf) {
      requestAddProductToCart(product);
      return;
    }
    const result = requestToggleProductInCart(product);
    if (result === "added") toast.success("✓ Produit ajouté ! Vérifiez votre panier");
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const cartButton = canPurchase ? (
    <button
      type="button"
      onClick={handleAddToCart}
      className={`w-full py-3 rounded-lg font-bold transition flex items-center justify-center text-sm sm:text-base ${
        isInCart ? "bg-green-500 text-white" : ""
      }`}
      style={
        !isInCart
          ? { backgroundColor: "var(--primary)", color: "var(--secondary)" }
          : {}
      }
    >
      {isInCart ? (
        <>
          <i className="fas fa-check mr-2" aria-hidden />
          Produit au panier
        </>
      ) : requiresPdf ? (
        <>
          <i className="fas fa-file-alt mr-2" aria-hidden />
          Remplir le formulaire
          {pdfLinesInCart > 0 ? ` (${pdfLinesInCart} au panier)` : ""}
        </>
      ) : (
        <>
          <i className="fas fa-cart-plus mr-2" aria-hidden />
          Ajouter au panier
        </>
      )}
    </button>
  ) : (
    <button
      type="button"
      className="w-full bg-gray-400 text-white py-3 rounded-lg font-bold cursor-not-allowed text-sm sm:text-base"
      disabled
    >
      <i className="fas fa-times mr-2" aria-hidden />
      {isArchived
        ? "Produit archivé"
        : isRuptureOnly
          ? "Rupture de stock"
          : "Non disponible"}
    </button>
  );

  const modal = (
    <div
      id="bs-details-modal"
      className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm"
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bs-product-detail-title"
    >
      <div
        className="vitrine-brandsama w-full sm:max-w-2xl"
        style={themeStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-3 pb-1 shrink-0 bg-white rounded-t-2xl">
          <div className="w-10 h-1 bg-gray-300 rounded-full" aria-hidden />
        </div>
        <ProductDetailPreview
          product={product}
          titleId="bs-product-detail-title"
          cartButton={cartButton}
          categoryBadgeStyle={{
            backgroundColor: "rgba(88, 97, 242, 0.15)",
            color: "var(--primary)",
          }}
          panelClassName="bs-details-panel product-detail-modal bg-white w-full rounded-t-2xl sm:rounded-lg max-h-[92vh] sm:max-h-[90vh] flex flex-col shadow-xl"
          bodyClassName="product-detail-modal__body overflow-y-auto px-4 sm:px-6 pb-6 min-h-0"
          gridClassName="product-detail-modal__grid grid sm:grid-cols-2 gap-4 sm:gap-6 min-w-0"
          headerActions={
            <button
              type="button"
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 shrink-0 p-1"
              aria-label="Fermer"
            >
              <i className="fas fa-times text-xl" aria-hidden />
            </button>
          }
        />
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
