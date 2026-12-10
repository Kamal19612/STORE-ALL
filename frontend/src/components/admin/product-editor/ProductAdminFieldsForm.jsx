import ProductPdfTemplateField from "../ProductPdfTemplateField";
import PdfDropdownOptionsPicker from "./PdfDropdownOptionsPicker";
import { allowedOptionsMapsEqual } from "../../../utils/pdfDropdownOptions";

/**
 * Étape 2 — champs admin absents du popup détail produit.
 * Pas d'ancien prix.
 */
export default function ProductAdminFieldsForm({
  draft,
  onChangeDraft,
  productTypes = [],
  templatePdfFile,
  existingTemplateName,
  removeTemplatePdf,
  onPdfChange,
  disabled = false,
  managerStoreId,
  existingProductSlug,
}) {
  const selectedType = productTypes.find((t) => String(t.id) === String(draft.productTypeId));
  const isCustomType = selectedType?.kind === "CUSTOM";

  const patch = (partial) =>
    onChangeDraft((prev) => ({ ...(prev || draft), ...partial }));

  return (
    <div className="bg-white dark:bg-[#242021] p-4 sm:p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-white/10 space-y-6 max-w-3xl mx-auto">
      <div>
        <h2 className="text-lg font-bold text-gray-800 dark:text-white">
          Réglages boutique
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Type, stock, PDF et visibilité — l’aperçu ci-dessus se met à jour (badges, bouton
          panier).
        </p>
      </div>

      <div>
        <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">
          Type de produit
        </label>
        <select
          name="productTypeId"
          required
          disabled={disabled}
          value={draft.productTypeId}
          onChange={(e) =>
            patch({ productTypeId: e.target.value, pdfDropdownAllowedOptions: {} })
          }
          className="w-full px-4 py-3 border border-gray-200 dark:border-white/20 rounded-xl focus:ring-2 focus:ring-primary outline-none bg-white dark:bg-[#1c191a] dark:text-white shadow-sm"
        >
          <option value="">Choisir un type…</option>
          {productTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.kind === "CUSTOM" ? "Personnalisé · AcroForm" : "Standard"})
            </option>
          ))}
        </select>
        {productTypes.length === 0 && (
          <p className="mt-1 text-xs text-amber-600">
            Aucun type assigné à cette boutique. Demandez au super-admin d’en assigner.
          </p>
        )}
        {isCustomType && (
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Formulaire AcroForm du type : {selectedType?.templatePdfName || "défini sur le type"}.
            Le client le remplira avant achat.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">
            Slug (URL)
          </label>
          <input
            type="text"
            name="slug"
            required
            disabled={disabled}
            value={draft.slug}
            onChange={(e) => patch({ slug: e.target.value })}
            className="w-full px-4 py-3 border border-gray-200 dark:border-white/20 rounded-xl bg-gray-50 dark:bg-[#1c191a]/50 text-gray-500 dark:text-gray-400 focus:bg-white dark:focus:bg-[#1c191a] focus:ring-2 focus:ring-primary outline-none shadow-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">
            Stock (inventaire)
          </label>
          <input
            type="number"
            name="stock"
            required
            min="0"
            disabled={disabled}
            value={draft.stock}
            onChange={(e) => patch({ stock: e.target.value })}
            className="w-full px-4 py-3 border border-gray-200 dark:border-white/20 rounded-xl focus:ring-2 focus:ring-primary outline-none bg-white dark:bg-[#1c191a] dark:text-white shadow-sm"
          />
          <p className="mt-1 text-xs text-gray-500">
            Distinct du volume/poids affiché sur la fiche client.
          </p>
        </div>
      </div>

      {isCustomType ? (
        <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/80 dark:bg-amber-950/20 p-4 text-sm text-amber-900 dark:text-amber-100">
          <p className="font-semibold">Formulaire AcroForm (type personnalisé)</p>
          <p className="mt-1 opacity-90">
            Ce produit utilise le PDF du type « {selectedType?.name} »
            {selectedType?.templatePdfName ? ` (${selectedType.templatePdfName})` : ""}. Aucun PDF
            à uploader ici — le super-admin le gère sur le type.
          </p>
        </div>
      ) : (
        <ProductPdfTemplateField
          disabled={disabled}
          templatePdfFile={templatePdfFile}
          existingTemplateName={existingTemplateName}
          removeTemplatePdf={removeTemplatePdf}
          onChange={onPdfChange}
        />
      )}

      <PdfDropdownOptionsPicker
        selectedType={selectedType}
        managerStoreId={managerStoreId}
        existingProductSlug={existingProductSlug}
        templatePdfFile={isCustomType ? null : templatePdfFile}
        existingTemplateName={isCustomType ? null : existingTemplateName}
        removeTemplatePdf={!isCustomType && removeTemplatePdf}
        storedAllowedOptions={draft.pdfDropdownAllowedOptions}
        onChangeAllowedOptions={(next) =>
          onChangeDraft((prev) => {
            const current = prev?.pdfDropdownAllowedOptions;
            if (allowedOptionsMapsEqual(current, next)) return prev;
            return { ...prev, pdfDropdownAllowedOptions: next };
          })
        }
        disabled={disabled}
      />

      <div className="flex items-center gap-3 pt-4 border-t border-gray-100 dark:border-white/10">
        <input
          type="checkbox"
          id="active"
          name="active"
          disabled={disabled}
          checked={draft.active}
          onChange={(e) => patch({ active: e.target.checked })}
          className="w-5 h-5 text-primary border-gray-300 dark:border-gray-600 rounded focus:ring-primary bg-white dark:bg-[#1c191a]"
        />
        <label
          htmlFor="active"
          className="text-sm font-bold text-gray-700 dark:text-gray-300 select-none cursor-pointer"
        >
          Produit Actif (Visible sur la boutique) ?
        </label>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <input
          type="checkbox"
          id="purchaseAllowed"
          name="purchaseAllowed"
          disabled={disabled}
          checked={draft.purchaseAllowed}
          onChange={(e) => patch({ purchaseAllowed: e.target.checked })}
          className="w-5 h-5 text-primary border-gray-300 dark:border-gray-600 rounded focus:ring-primary bg-white dark:bg-[#1c191a]"
        />
        <label
          htmlFor="purchaseAllowed"
          className="text-sm font-bold text-gray-700 dark:text-gray-300 select-none cursor-pointer"
        >
          Autorisé à la vente (panier) — décocher pour bloquer l’achat sans retirer la fiche
        </label>
      </div>

    </div>
  );
}
