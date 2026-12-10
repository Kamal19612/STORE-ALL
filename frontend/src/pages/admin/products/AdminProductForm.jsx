import { useState, useEffect, useCallback, useMemo } from "react";
import { Link, useNavigate, useParams, useLocation } from "react-router-dom";
import { ArrowLeft, Save } from "lucide-react";
import { toast } from "react-toastify";
import adminProductService from "../../../services/adminProductService";
import productService from "../../../services/productService";
import { listManagerProductTypes } from "../../../services/adminProductTypeService";
import ProductCanvasEditor from "../../../components/admin/product-editor/ProductCanvasEditor";
import {
  createEmptyProductDraft,
  validateAdminStep,
  validateCanvasStep,
} from "../../../components/admin/product-editor/productDraft";
import useAuthStore from "../../../store/authStore";
import { useStaffBasePath } from "../../../hooks/useStaffBasePath";
import useProductDraftBatchStore from "../../../store/productDraftBatchStore";

const AdminProductForm = () => {
  const staffBase = useStaffBasePath();
  const { id, draftId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const managerStoreId = location.state?.managerStoreId ?? user?.storeId;
  const isEditMode = !!id && !draftId;
  const isDraftMode = !!draftId;

  const hydrateBatch = useProductDraftBatchStore((s) => s.hydrate);
  const getDraft = useProductDraftBatchStore((s) => s.getDraft);
  const updateDraftContent = useProductDraftBatchStore((s) => s.updateDraftContent);

  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState([]);
  const [productTypes, setProductTypes] = useState([]);

  const [draft, setDraft] = useState(createEmptyProductDraft);
  const [media, setMedia] = useState({
    mainImageFile: null,
    existingMainImageUrl: null,
    secondaryImageFiles: [],
    existingSecondaryImages: [],
  });
  const [templatePdfFile, setTemplatePdfFile] = useState(null);
  const [existingTemplateName, setExistingTemplateName] = useState(null);
  const [removeTemplatePdf, setRemoveTemplatePdf] = useState(false);
  const [existingProductSlug, setExistingProductSlug] = useState(null);

  const selectedType = useMemo(
    () => productTypes.find((t) => String(t.id) === String(draft.productTypeId)),
    [productTypes, draft.productTypeId],
  );
  const isCustomType = selectedType?.kind === "CUSTOM";

  useEffect(() => {
    const loadCategories = async () => {
      try {
        const data = await productService.getCategories();
        setCategories(data);
      } catch {
        toast.error("Erreur chargement catégories");
      }
    };

    const loadTypes = async () => {
      if (managerStoreId == null) return;
      try {
        const list = await listManagerProductTypes(managerStoreId);
        setProductTypes(Array.isArray(list) ? list : []);
      } catch {
        toast.error("Erreur chargement types de produits");
      }
    };

    loadCategories();
    loadTypes();
  }, [managerStoreId]);

  useEffect(() => {
    if (isEditMode || isDraftMode || draft.productTypeId || productTypes.length === 0) return;
    const standard = productTypes.find((t) => t.code === "standard") || productTypes[0];
    if (standard) {
      setDraft((prev) => ({ ...prev, productTypeId: String(standard.id) }));
    }
  }, [productTypes, draft.productTypeId, isEditMode, isDraftMode]);

  useEffect(() => {
    if (!isDraftMode || !draftId) return;
    let cancelled = false;
    (async () => {
      await hydrateBatch();
      if (cancelled) return;
      const batchDraft = getDraft(draftId);
      if (!batchDraft) {
        toast.error("Brouillon introuvable");
        navigate(`${staffBase}/products/new`);
        return;
      }
      setDraft({ ...createEmptyProductDraft(), ...batchDraft.form });
      setMedia({
        mainImageFile: batchDraft.mainFile || null,
        existingMainImageUrl: null,
        secondaryImageFiles: batchDraft.secondaryFiles || [],
        existingSecondaryImages: [],
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [isDraftMode, draftId, hydrateBatch, getDraft, navigate, staffBase]);

  useEffect(() => {
    if (!isEditMode || !id) return;

    adminProductService
      .getProductById(id, managerStoreId)
      .then((product) => {
        const priceStr =
          product.price != null && product.price !== ""
            ? String(product.price).replace(",", ".")
            : "";
        setDraft({
          ...createEmptyProductDraft(),
          name: product.name ?? "",
          slug: product.slug ?? "",
          categoryName: product.categoryName ?? "",
          price: priceStr,
          stock: product.stock ?? 0,
          shortDescription: product.shortDescription ?? "",
          description: product.description ?? "",
          volumeWeight: product.volumeWeight ?? "",
          imageUrl: "",
          active: Boolean(product.active),
          purchaseAllowed: product.purchaseAllowed !== false,
          requiresPdfForm: Boolean(product.requiresPdfForm),
          removeTemplatePdf: false,
          productTypeId: product.productTypeId != null ? String(product.productTypeId) : "",
          pdfDropdownAllowedOptions:
            product.pdfDropdownAllowedOptions &&
            typeof product.pdfDropdownAllowedOptions === "object"
              ? product.pdfDropdownAllowedOptions
              : {},
        });
        setMedia({
          mainImageFile: null,
          existingMainImageUrl: product.mainImage || null,
          secondaryImageFiles: [],
          existingSecondaryImages: Array.isArray(product.secondaryImages)
            ? product.secondaryImages
            : [],
        });
        setExistingTemplateName(product.templatePdfName || null);
        setExistingProductSlug(product.slug || null);
        setTemplatePdfFile(null);
        setRemoveTemplatePdf(false);
      })
      .catch((e) => {
        console.error(e);
        toast.error("Erreur chargement produit");
      });
  }, [isEditMode, id, managerStoreId]);

  const handlePdfTemplateChange = useCallback((next) => {
    if (next.error) {
      toast.error(next.error);
      return;
    }
    if (next.templatePdfFile !== undefined) {
      setTemplatePdfFile(next.templatePdfFile);
      if (next.templatePdfFile) {
        setRemoveTemplatePdf(false);
        setDraft((prev) => ({ ...prev, removeTemplatePdf: false }));
      }
    }
    if (next.removeTemplatePdf) {
      setTemplatePdfFile(null);
      setExistingTemplateName(null);
      setRemoveTemplatePdf(true);
      setDraft((prev) => ({ ...prev, removeTemplatePdf: true }));
      return;
    }
    if (next.removeTemplatePdf === false) {
      setRemoveTemplatePdf(false);
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const canvasErrors = validateCanvasStep(draft, media);
    if (canvasErrors.length) {
      toast.error(canvasErrors[0]);
      return;
    }
    const adminErrors = validateAdminStep(draft);
    if (adminErrors.length) {
      toast.error(adminErrors[0]);
      return;
    }

    setLoading(true);
    try {
      if (isDraftMode) {
        await updateDraftContent(draftId, {
          form: draft,
          mainFile: media.mainImageFile,
          secondaryFiles: media.secondaryImageFiles || [],
        });
        toast.success("Brouillon validé — retour à la liste");
        navigate(`${staffBase}/products/new`);
        return;
      }

      const payload = {
        name: draft.name,
        slug: draft.slug,
        categoryName: draft.categoryName,
        categoryId: null,
        price: parseFloat(draft.price),
        stock: parseInt(draft.stock, 10),
        shortDescription: draft.shortDescription,
        description: draft.description,
        volumeWeight: draft.volumeWeight,
        imageUrl: draft.imageUrl,
        active: draft.active,
        purchaseAllowed: draft.purchaseAllowed,
        requiresPdfForm: draft.requiresPdfForm,
        productTypeId: Number(draft.productTypeId),
        pdfDropdownAllowedOptions: draft.pdfDropdownAllowedOptions || {},
        mainImageFile: media.mainImageFile,
        secondaryImageFiles: media.secondaryImageFiles,
        templatePdfFile: isCustomType ? null : templatePdfFile,
        removeTemplatePdf: isCustomType ? false : removeTemplatePdf,
        secondaryImages: media.existingSecondaryImages,
      };

      if (isEditMode) {
        await adminProductService.updateProduct(id, payload, managerStoreId);
        toast.success("Produit modifié avec succès");
      } else {
        await adminProductService.createProduct(payload, managerStoreId);
        toast.success("Produit créé avec succès");
      }
      navigate(`${staffBase}/products`);
    } catch (error) {
      console.error(error);
      const serverMsg = error?.response?.data?.message;
      toast.error(serverMsg || "Erreur lors de l'enregistrement");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-6">
      <div className="flex items-center gap-3 sm:gap-4 mb-5 sm:mb-8">
        <Link
          to={isDraftMode ? `${staffBase}/products/new` : `${staffBase}/products`}
          className="p-2 bg-white dark:bg-[#242021] rounded-full border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors shrink-0"
        >
          <ArrowLeft className="h-5 w-5 text-gray-500 dark:text-gray-400" />
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-white truncate">
            {isEditMode
              ? "Modifier le Produit"
              : isDraftMode
                ? "Compléter le brouillon"
                : "Nouveau Produit"}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Fiche boutique — aperçu live
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-8 pb-24">
        <ProductCanvasEditor
          draft={draft}
          onChangeDraft={setDraft}
          media={media}
          onChangeMedia={setMedia}
          categories={categories}
          disabled={loading}
          productTypes={productTypes}
          templatePdfFile={templatePdfFile}
          existingTemplateName={existingTemplateName}
          removeTemplatePdf={removeTemplatePdf}
          onPdfChange={handlePdfTemplateChange}
          managerStoreId={managerStoreId}
          existingProductSlug={isEditMode ? existingProductSlug : null}
        />

        <div className="sticky bottom-0 z-20 -mx-3 sm:-mx-6 px-3 sm:px-6 py-3 bg-gray-50/95 dark:bg-[#1c191a]/90 backdrop-blur border-t border-gray-200/60 dark:border-white/10">
          <div className="flex flex-col sm:flex-row sm:justify-between gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() =>
                navigate(isDraftMode ? `${staffBase}/products/new` : `${staffBase}/products`)
              }
              className="px-6 py-3 rounded-xl border border-gray-300 dark:border-white/10 text-gray-700 dark:text-gray-300 font-bold hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
            >
              Annuler
            </button>

            <button
              type="submit"
              disabled={loading}
              className="px-8 py-3 rounded-xl bg-primary text-white font-bold hover:bg-primary-dark shadow-lg shadow-primary/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && (
                <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full" />
              )}
              <Save className="h-5 w-5" />
              {isEditMode
                ? "Enregistrer les modifications"
                : isDraftMode
                  ? "Valider le brouillon"
                  : "Enregistrer"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default AdminProductForm;
