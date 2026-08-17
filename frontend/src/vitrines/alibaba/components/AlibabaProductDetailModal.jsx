import { X } from "lucide-react";
import { toast } from "react-toastify";
import useCartStore from "../../../store/cartStore";
import ProductDetailPreview, {
  getProductDetailAvailability,
} from "../../../components/product/ProductDetailPreview";
import {
  needsPdfBeforeCart,
  requestAddProductToCart,
  requestToggleProductInCart,
} from "../../../utils/productCartFlow";

export default function AlibabaProductDetailModal({ product, onClose }) {
  const isProductInCart = useCartStore((state) => state.isProductInCart);

  if (!product) return null;

  const { canPurchase, isArchived, isRuptureOnly } = getProductDetailAvailability(product);
  const requiresPdf = needsPdfBeforeCart(product);
  const isInCart = !requiresPdf && isProductInCart(product.id);

  const handleAddToCart = (e) => {
    e.stopPropagation();
    if (!canPurchase) return;
    if (requiresPdf) {
      requestAddProductToCart(product);
      return;
    }
    const result = requestToggleProductInCart(product);
    if (result === "added") toast.success("Produit ajouté au panier");
  };

  const cartButton = canPurchase ? (
    <button type="button" onClick={handleAddToCart} className="ali-btn-primary w-full !rounded-full">
      {isInCart ? "Retirer du panier" : requiresPdf ? "Remplir le formulaire" : "Ajouter au panier"}
    </button>
  ) : (
    <button type="button" disabled className="ali-btn-primary w-full !rounded-full opacity-60">
      {isArchived ? "Produit archivé" : isRuptureOnly ? "Rupture de stock" : "Non disponible"}
    </button>
  );

  // Alibaba garde son shell visuel ; le contenu métier reste aligné via ProductDetailPreview.
  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <ProductDetailPreview
        product={product}
        cartButton={cartButton}
        panelClassName="ali-modal-panel product-detail-modal w-full max-w-[600px] max-h-[90vh] flex flex-col overflow-hidden"
        bodyClassName="product-detail-modal__body overflow-y-auto px-6 pb-6 pt-4 min-h-0"
        gridClassName="product-detail-modal__grid grid grid-cols-2 gap-6 min-w-0"
        categoryBadgeStyle={{ color: "var(--ali-brand, var(--primary))" }}
        headerActions={
          <button type="button" onClick={onClose} className="ali-btn-ghost shrink-0" aria-label="Fermer">
            <X className="h-5 w-5" />
          </button>
        }
      />
    </div>
  );
}
