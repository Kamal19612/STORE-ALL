import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Upload,
  Image as ImageIcon,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  Save,
  Star,
  Loader2,
} from "lucide-react";
import { toast } from "react-toastify";
import { useStaffBasePath } from "../../../hooks/useStaffBasePath";
import useProductDraftBatchStore from "../../../store/productDraftBatchStore";
import { listManagerProductTypes } from "../../../services/adminProductTypeService";
import adminProductService from "../../../services/adminProductService";
import {
  MAX_BATCH_FILES,
  MAX_PRODUCT_IMAGES,
} from "../../../utils/groupProductImagesByFilename";
import {
  validateAdminStep,
  validateCanvasStep,
} from "../../../components/admin/product-editor/productDraft";

function DraftThumb({ file }) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!file) {
      setUrl("");
      return undefined;
    }
    // Créer l'URL dans l'effet (pas useMemo) pour éviter ERR_FILE_NOT_FOUND
    // en Strict Mode : le cleanup révoque l'URL, puis le remount doit en créer une neuve.
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (!url) {
    return (
      <div className="h-16 w-16 rounded-lg bg-gray-100 dark:bg-white/5 flex items-center justify-center">
        <ImageIcon className="h-5 w-5 text-gray-400" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      className="h-16 w-16 rounded-lg object-cover"
      onError={(e) => {
        e.currentTarget.style.visibility = "hidden";
      }}
    />
  );
}

/**
 * Flux « Nouveau produit » : upload multi-photos → brouillons → complétion → enregistrement.
 */
export default function AdminProductBatchNew({ managerStoreId }) {
  const staffBase = useStaffBasePath();
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [building, setBuilding] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [productTypes, setProductTypes] = useState([]);

  const drafts = useProductDraftBatchStore((s) => s.drafts);
  const hydrated = useProductDraftBatchStore((s) => s.hydrated);
  const hydrate = useProductDraftBatchStore((s) => s.hydrate);
  const createFromFiles = useProductDraftBatchStore((s) => s.createFromFiles);
  const removeDraft = useProductDraftBatchStore((s) => s.removeDraft);
  const clearAll = useProductDraftBatchStore((s) => s.clearAll);
  const setMainFromSecondary = useProductDraftBatchStore((s) => s.setMainFromSecondary);
  const updateDraftForm = useProductDraftBatchStore((s) => s.updateDraftForm);
  const markDraftReady = useProductDraftBatchStore((s) => s.markDraftReady);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (managerStoreId == null) return;
    listManagerProductTypes(managerStoreId)
      .then((list) => setProductTypes(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, [managerStoreId]);

  const defaultTypeId = useMemo(() => {
    const standard = productTypes.find((t) => t.code === "standard") || productTypes[0];
    return standard?.id != null ? String(standard.id) : "";
  }, [productTypes]);

  const readyCount = drafts.filter((d) => d.status === "ready").length;
  const incompleteCount = drafts.length - readyCount;

  const handleFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      setBuilding(true);
      try {
        const result = await createFromFiles(files, {
          defaultProductTypeId: defaultTypeId,
        });
        if (result.overflow?.length) {
          toast.warn(
            `${result.overflow.length} fichier(s) ignoré(s) (max ${MAX_BATCH_FILES}).`,
          );
        }
        if (result.rejected?.length) {
          toast.error(
            `${result.rejected.length} fichier(s) rejeté(s) (JPG/PNG, 2 Mo max).`,
          );
        }
        if (result.groupCount === 0) {
          if (!result.overflow?.length && !result.rejected?.length) {
            toast.error("Aucun produit détecté à partir des fichiers.");
          }
        } else {
          toast.success(
            `${result.groupCount} brouillon(s) ajouté(s) (max ${MAX_PRODUCT_IMAGES} images / produit).`,
          );
        }
      } catch (e) {
        console.error(e);
        toast.error("Échec du regroupement des photos.");
      } finally {
        setBuilding(false);
      }
    },
    [createFromFiles, defaultTypeId],
  );

  const isDraftReadyToSave = (draft) => {
    const media = {
      mainImageFile: draft.mainFile,
      existingMainImageUrl: null,
    };
    return (
      validateCanvasStep(draft.form, media).length === 0 &&
      validateAdminStep(draft.form).length === 0
    );
  };

  const saveOne = async (draft) => {
    const media = {
      mainImageFile: draft.mainFile,
      existingMainImageUrl: null,
    };
    const canvasErrors = validateCanvasStep(draft.form, media);
    const adminErrors = validateAdminStep(draft.form);
    const errors = [...canvasErrors, ...adminErrors];
    if (errors.length) {
      throw new Error(errors[0]);
    }

    const payload = {
      name: draft.form.name,
      slug: draft.form.slug,
      categoryName: draft.form.categoryName,
      categoryId: null,
      price: parseFloat(draft.form.price),
      stock: parseInt(draft.form.stock, 10) || 0,
      shortDescription: draft.form.shortDescription,
      description: draft.form.description,
      volumeWeight: draft.form.volumeWeight,
      imageUrl: draft.form.imageUrl || "",
      active: draft.form.active !== false,
      purchaseAllowed: draft.form.purchaseAllowed !== false,
      requiresPdfForm: Boolean(draft.form.requiresPdfForm),
      productTypeId: Number(draft.form.productTypeId),
      pdfDropdownAllowedOptions: draft.form.pdfDropdownAllowedOptions || {},
      mainImageFile: draft.mainFile,
      secondaryImageFiles: draft.secondaryFiles || [],
      templatePdfFile: null,
      removeTemplatePdf: false,
      secondaryImages: [],
    };

    await adminProductService.createProduct(payload, managerStoreId);
    await removeDraft(draft.id);
  };

  const handleSaveReady = async () => {
    const toSave = drafts.filter((d) => d.status === "ready" || isDraftReadyToSave(d));
    if (!toSave.length) {
      toast.info("Aucun brouillon prêt. Complétez les fiches d’abord.");
      return;
    }
    setSavingAll(true);
    let ok = 0;
    let fail = 0;
    for (const draft of toSave) {
      try {
        if (!isDraftReadyToSave(draft)) {
          fail += 1;
          continue;
        }
        await saveOne(draft);
        ok += 1;
      } catch (e) {
        fail += 1;
        console.error(e);
        toast.error(`${draft.form.name || "Produit"} : ${e.message || "erreur"}`);
      }
    }
    setSavingAll(false);
    if (ok) toast.success(`${ok} produit(s) enregistré(s).`);
    if (fail && !ok) toast.error("Aucun produit enregistré.");
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer?.files);
  };

  if (!hydrated) {
    return (
      <div className="flex items-center justify-center py-20 text-gray-500">
        <Loader2 className="h-6 w-6 animate-spin mr-2" />
        Chargement des brouillons…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-800 dark:text-white">
            Créer depuis des photos
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-2xl">
            Uploadez plusieurs images : le <strong>nom de fichier</strong> devient le nom du
            produit. Les fichiers au même nom (ex. <code>Huile-2.jpg</code>) forment un seul
            produit avec plusieurs photos.
          </p>
        </div>
        <Link
          to={`${staffBase}/products/new/single`}
          className="text-sm font-semibold text-primary hover:underline shrink-0"
        >
          Créer un produit seul →
        </Link>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        className="hidden"
        disabled={building}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Dropzone initiale — disparaît dès qu’il y a des brouillons */}
      {drafts.length === 0 ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => !building && inputRef.current?.click()}
          onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
          onDragEnter={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDragOver(false);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }}
          onDrop={onDrop}
          className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-colors cursor-pointer ${
            dragOver
              ? "border-primary bg-primary/5"
              : "border-gray-200 dark:border-white/15 bg-white dark:bg-[#242021]"
          }`}
        >
          <Upload className="h-10 w-10 mx-auto text-primary mb-3" />
          <p className="font-bold text-gray-800 dark:text-white">
            {building ? "Analyse des fichiers…" : "Glisser-déposer vos photos ici"}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            JPG/PNG · 2 Mo max · jusqu’à {MAX_BATCH_FILES} fichiers · {MAX_PRODUCT_IMAGES}{" "}
            images / produit
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-sm text-gray-600 dark:text-gray-300">
              <span className="font-bold">{drafts.length}</span> brouillon(s)
              {readyCount > 0 && (
                <span className="ml-2 text-emerald-600 dark:text-emerald-400">
                  · {readyCount} prêt(s)
                </span>
              )}
              {incompleteCount > 0 && (
                <span className="ml-2 text-amber-600 dark:text-amber-400">
                  · {incompleteCount} à compléter
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Supprimer tous les brouillons locaux ?")) {
                    clearAll();
                  }
                }}
                className="px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5"
              >
                Vider
              </button>
              <button
                type="button"
                disabled={savingAll}
                onClick={handleSaveReady}
                className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {savingAll ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Enregistrer les prêts
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {drafts.map((draft) => {
              const ready = draft.status === "ready" || isDraftReadyToSave(draft);
              return (
                <div
                  key={draft.id}
                  className="bg-white dark:bg-[#242021] rounded-2xl border border-gray-100 dark:border-white/10 p-4 flex flex-col gap-4"
                >
                  <div className="flex flex-col lg:flex-row gap-4">
                    <div className="flex gap-2 items-start">
                      <div className="relative">
                        <DraftThumb file={draft.mainFile} />
                        <span className="absolute -top-1 -left-1 bg-primary text-white text-[9px] font-bold px-1 rounded">
                          MAIN
                        </span>
                      </div>
                      <div className="flex gap-1 flex-wrap max-w-[220px]">
                        {(draft.secondaryFiles || []).map((f, idx) => (
                          <button
                            key={`${draft.id}-sec-${idx}`}
                            type="button"
                            title="Définir comme principale"
                            onClick={() => setMainFromSecondary(draft.id, idx)}
                            className="relative group"
                          >
                            <DraftThumb file={f} />
                            <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded-lg transition-opacity">
                              <Star className="h-4 w-4 text-white" />
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={draft.form.name}
                          onChange={(e) =>
                            updateDraftForm(draft.id, {
                              name: e.target.value,
                              slug: e.target.value
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, "-")
                                .replace(/(^-|-$)+/g, ""),
                            })
                          }
                          className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-gray-200 dark:border-white/20 bg-white dark:bg-[#1c191a] dark:text-white font-bold text-sm"
                        />
                        {ready ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                            <CheckCircle2 className="h-4 w-4" /> Prêt
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                            <AlertTriangle className="h-4 w-4" /> Incomplet
                          </span>
                        )}
                        {draft.truncated && (
                          <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/30 px-2 py-0.5 rounded">
                            Images limitées à {MAX_PRODUCT_IMAGES}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          placeholder="Catégorie *"
                          value={draft.form.categoryName}
                          onChange={(e) =>
                            updateDraftForm(draft.id, { categoryName: e.target.value })
                          }
                          className="px-3 py-2 rounded-xl border border-gray-200 dark:border-white/20 bg-white dark:bg-[#1c191a] dark:text-white text-sm"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Prix *"
                          value={draft.form.price}
                          onChange={(e) => updateDraftForm(draft.id, { price: e.target.value })}
                          className="px-3 py-2 rounded-xl border border-gray-200 dark:border-white/20 bg-white dark:bg-[#1c191a] dark:text-white text-sm"
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="Stock"
                          value={draft.form.stock}
                          onChange={(e) => updateDraftForm(draft.id, { stock: e.target.value })}
                          className="px-3 py-2 rounded-xl border border-gray-200 dark:border-white/20 bg-white dark:bg-[#1c191a] dark:text-white text-sm"
                        />
                      </div>

                      <select
                        value={draft.form.productTypeId}
                        onChange={(e) =>
                          updateDraftForm(draft.id, { productTypeId: e.target.value })
                        }
                        className="w-full sm:w-auto px-3 py-2 rounded-xl border border-gray-200 dark:border-white/20 bg-white dark:bg-[#1c191a] dark:text-white text-sm"
                      >
                        <option value="">Type de produit *</option>
                        {productTypes.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex lg:flex-col gap-2 shrink-0">
                      <Link
                        to={`${staffBase}/products/new/draft/${draft.id}`}
                        className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-primary/10 text-primary text-sm font-bold hover:bg-primary/15"
                      >
                        <Pencil className="h-4 w-4" />
                        Compléter
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          if (isDraftReadyToSave(draft)) markDraftReady(draft.id);
                          else toast.info("Renseignez catégorie, prix et type (ou Compléter).");
                        }}
                        className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 text-sm font-bold text-gray-700 dark:text-gray-200"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Marquer prêt
                      </button>
                      <button
                        type="button"
                        onClick={() => removeDraft(draft.id)}
                        className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-red-600 text-sm font-bold hover:bg-red-50 dark:hover:bg-red-950/20"
                      >
                        <Trash2 className="h-4 w-4" />
                        Retirer
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-center pt-1">
            <button
              type="button"
              disabled={building}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-dashed border-gray-300 dark:border-white/20 text-sm font-bold text-gray-700 dark:text-gray-200 hover:border-primary hover:text-primary hover:bg-primary/5 transition-colors disabled:opacity-60"
            >
              {building ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {building ? "Analyse des fichiers…" : "Ajouter d’autres photos"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
