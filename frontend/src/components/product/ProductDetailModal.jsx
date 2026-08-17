import { useEffect } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import useCartStore from "../../store/cartStore";
import ProductDetailPreview, {
  getProductDetailAvailability,
} from "./ProductDetailPreview";
import {
  needsPdfBeforeCart,
  requestAddProductToCart,
  requestToggleProductInCart,
} from "../../utils/productCartFlow";

const ProductDetailModal = ({ product, onClose }) => {
  const isProductInCart = useCartStore((state) => state.isProductInCart);
  const items = useCartStore((state) => state.items);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("product-detail-modal-open");
    return () => {
      document.body.style.overflow = prev;
      document.body.classList.remove("product-detail-modal-open");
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
    if (result === "added") {
      toast.success("✓ Produit ajouté ! Vérifiez votre panier");
    }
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
      className={`w-full py-3 rounded-lg font-bold transition flex items-center justify-center text-base ${isInCart ? "bg-green-500 text-white" : ""}`}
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
  );

  return createPortal(
    <div
      id="details-modal"
      className="fixed inset-0 bg-black/50 z-[300] flex items-center justify-center p-4 backdrop-blur-sm"
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
    >
      <ProductDetailPreview
        product={product}
        cartButton={cartButton}
        headerActions={
          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 shrink-0"
            aria-label="Fermer"
          >
            <i className="fas fa-times text-xl" aria-hidden />
          </button>
        }
      />
    </div>,
    document.body,
  );
};

export default ProductDetailModal;
