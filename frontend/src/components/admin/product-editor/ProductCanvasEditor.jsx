import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import ProductDetailPreview from "../../product/ProductDetailPreview";
import ProductAdminFieldsForm from "./ProductAdminFieldsForm";
import ProductImageCanvasCarousel from "./ProductImageCanvasCarousel";
import { slugifyProductName } from "./productDraft";

const inlineInput =
  "w-full px-2 py-1.5 rounded-md bg-white dark:bg-[#1c191a] border border-primary/40 outline-none focus:ring-2 focus:ring-primary dark:text-white";

/**
 * Canvas unique : fiche produit boutique + édition inline + aperçu live.
 * Les réglages admin (type, stock, PDF…) sont sous la fiche.
 */
export default function ProductCanvasEditor({
  draft,
  onChangeDraft,
  media,
  onChangeMedia,
  categories = [],
  disabled = false,
  productTypes = [],
  templatePdfFile,
  existingTemplateName,
  removeTemplatePdf,
  onPdfChange,
  managerStoreId,
  existingProductSlug,
}) {
  const [activeField, setActiveField] = useState("name");

  const mainPreview = useMemo(() => {
    if (media.mainImageFile != null) return URL.createObjectURL(media.mainImageFile);
    return draft.imageUrl || media.existingMainImageUrl || "";
  }, [media.mainImageFile, draft.imageUrl, media.existingMainImageUrl]);

  useEffect(() => {
    if (!media.mainImageFile || !mainPreview.startsWith("blob:")) return undefined;
    return () => URL.revokeObjectURL(mainPreview);
  }, [media.mainImageFile, mainPreview]);

  const secondaryPreviewUrls = useMemo(() => {
    const existing = media.existingSecondaryImages || [];
    const news = (media.secondaryImageFiles || []).map((f) => URL.createObjectURL(f));
    return [...existing, ...news];
  }, [media.existingSecondaryImages, media.secondaryImageFiles]);

  useEffect(() => {
    const blobs = secondaryPreviewUrls.filter((u) => u.startsWith("blob:"));
    return () => blobs.forEach((u) => URL.revokeObjectURL(u));
  }, [secondaryPreviewUrls]);

  const previewProduct = useMemo(
    () => ({
      name: draft.name,
      categoryName: draft.categoryName,
      shortDescription: draft.shortDescription,
      description: draft.description,
      volumeWeight: draft.volumeWeight,
      price: draft.price,
      stock: draft.stock,
      active: draft.active,
      purchaseAllowed: draft.purchaseAllowed,
      mainImage: mainPreview,
      secondaryImages: secondaryPreviewUrls,
    }),
    [draft, mainPreview, secondaryPreviewUrls],
  );

  const patch = (partial) =>
    onChangeDraft((prev) => ({ ...prev, ...partial }));

  const handleNameChange = (value) => {
    const next = { name: value };
    if (!draft.slug || draft.slug === slugifyProductName(draft.name)) {
      next.slug = slugifyProductName(value);
    }
    patch(next);
  };

  const handleActivate = (field) => {
    if (!disabled) setActiveField(field);
  };

  const fieldEditors = {
    name: (
      <input
        type="text"
        disabled={disabled}
        value={draft.name}
        onChange={(e) => handleNameChange(e.target.value)}
        placeholder="Nom du produit"
        className={`${inlineInput} text-2xl font-bold`}
        style={{ color: "var(--secondary)" }}
        autoFocus
      />
    ),
    categoryName: (
      <>
        <input
          list="product-canvas-categories"
          disabled={disabled}
          value={draft.categoryName}
          onChange={(e) => patch({ categoryName: e.target.value })}
          placeholder="Catégorie…"
          className={`${inlineInput} text-xs font-semibold rounded-full`}
          style={{ color: "var(--primary)" }}
          autoComplete="off"
          autoFocus
        />
        <datalist id="product-canvas-categories">
          {categories.map((cat) => (
            <option key={cat.id} value={cat.name} />
          ))}
        </datalist>
      </>
    ),
    shortDescription: (
      <textarea
        disabled={disabled}
        rows={4}
        value={draft.shortDescription}
        onChange={(e) => patch({ shortDescription: e.target.value })}
        placeholder="Description catalogue…"
        className={`${inlineInput} text-sm leading-snug resize-y min-h-[5rem]`}
        autoFocus
      />
    ),
    description: (
      <textarea
        disabled={disabled}
        rows={5}
        value={draft.description}
        onChange={(e) => patch({ description: e.target.value })}
        placeholder="Mode d'emploi…"
        className={`${inlineInput} text-sm leading-snug resize-y min-h-[6rem]`}
        autoFocus
      />
    ),
    volumeWeight: (
      <input
        type="text"
        disabled={disabled}
        value={draft.volumeWeight}
        onChange={(e) => patch({ volumeWeight: e.target.value })}
        placeholder="50ml, 100g, 5 pièces…"
        className={`${inlineInput} text-sm`}
        autoFocus
      />
    ),
    price: (
      <div className="relative">
        <input
          type="number"
          min="0"
          step="0.01"
          disabled={disabled}
          value={draft.price}
          onChange={(e) => patch({ price: e.target.value })}
          placeholder="0"
          className={`${inlineInput} text-3xl font-bold pr-16`}
          style={{ color: "var(--primary)" }}
          autoFocus
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400">
          FCFA
        </span>
      </div>
    ),
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Cliquez sur une zone de la fiche pour la modifier. L’aperçu correspond au popup boutique.
      </p>

      <div className="mx-auto w-full max-w-2xl border border-gray-200 dark:border-white/10 rounded-lg overflow-hidden shadow-xl">
        <ProductDetailPreview
          product={previewProduct}
          mode="edit"
          activeField={activeField}
          onActivateField={handleActivate}
          fieldEditors={fieldEditors}
          showPlaceholders
          volumeFallbackToStock={false}
          panelClassName="product-detail-modal bg-white dark:bg-[#242021] w-full flex flex-col"
          bodyClassName="product-detail-modal__body overflow-y-auto px-4 sm:px-6 pb-6 min-h-0"
          gridClassName="product-detail-modal__grid grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 min-w-0"
          imageContent={
            <ProductImageCanvasCarousel
              mainPreview={mainPreview}
              secondaryPreviewUrls={secondaryPreviewUrls}
              media={media}
              imageUrl={draft.imageUrl}
              disabled={disabled}
              alt={draft.name || "Produit"}
              onError={(msg) => toast.error(msg)}
              onChange={({ media: nextMedia, imageUrl }) => {
                onChangeMedia(nextMedia);
                onChangeDraft((prev) =>
                  prev.imageUrl === imageUrl ? prev : { ...prev, imageUrl },
                );
              }}
            />
          }
        />
      </div>

      <ProductAdminFieldsForm
        draft={draft}
        onChangeDraft={onChangeDraft}
        productTypes={productTypes}
        templatePdfFile={templatePdfFile}
        existingTemplateName={existingTemplateName}
        removeTemplatePdf={removeTemplatePdf}
        onPdfChange={onPdfChange}
        disabled={disabled}
        managerStoreId={managerStoreId}
        existingProductSlug={existingProductSlug}
      />
    </div>
  );
}
