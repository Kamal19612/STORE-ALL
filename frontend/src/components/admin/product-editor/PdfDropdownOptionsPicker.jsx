import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Search } from "lucide-react";
import {
  compactPdfDropdownAllowedOptions,
  dropdownFieldsFromExtracted,
  initialCheckedOptions,
} from "../../../utils/pdfDropdownOptions";
import {
  extractPdfFormFields,
  fetchManagerProductTypePdfTemplate,
  fetchProductPdfTemplate,
} from "../../../utils/pdfFormUtils";

const CHIP_LIMIT = 6;
const LIST_PREVIEW_LIMIT = 80;

function OptionBubble({ label, selected, disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={label}
      aria-pressed={selected}
      className={`inline-flex max-w-[12rem] items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
        selected
          ? "border-primary bg-primary text-white shadow-sm"
          : "border-gray-200 dark:border-white/15 bg-white dark:bg-[#1c191a] text-gray-700 dark:text-gray-300 hover:border-primary/70 hover:bg-primary/5"
      }`}
    >
      {selected ? <Check className="h-3 w-3 shrink-0" strokeWidth={3} /> : null}
      <span className="truncate">{label}</span>
    </button>
  );
}

function FieldOptionsPanel({
  field,
  checked,
  disabled,
  expanded,
  onToggleExpanded,
  onToggleOption,
  onSetAll,
}) {
  const [query, setQuery] = useState("");
  const searchId = `pdf-opt-search-${String(field.name).replace(/[^a-zA-Z0-9_-]+/g, "_")}`;
  const options = field.options.map(String);
  const total = options.length;
  const checkedSet = useMemo(() => new Set((checked || []).map(String)), [checked]);
  const count = options.filter((opt) => checkedSet.has(opt)).length;
  const allOrNone = count === 0 || count === total;
  const selected = allOrNone ? [] : options.filter((opt) => checkedSet.has(opt));
  const visibleChips = selected.slice(0, CHIP_LIMIT);
  const extraChips = Math.max(0, selected.length - visibleChips.length);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.toLowerCase().includes(q));
  }, [options, query]);

  const qActive = Boolean(query.trim());
  const visibleOptions = qActive ? filtered : filtered.slice(0, LIST_PREVIEW_LIMIT);
  const hiddenCount = filtered.length - visibleOptions.length;

  return (
    <div className="rounded-xl border border-gray-200 dark:border-white/10 overflow-hidden">
      <button
        type="button"
        onClick={onToggleExpanded}
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-gray-50 dark:hover:bg-white/[0.04]"
        aria-expanded={expanded}
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-800 dark:text-white truncate">
            {field.label || field.name}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {allOrNone
              ? `Toutes les options (${total})`
              : `${count} / ${total} proposées au client`}
          </p>
        </div>
        <span
          className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full ${
            allOrNone
              ? "bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300"
              : "bg-primary/10 text-primary"
          }`}
        >
          {allOrNone ? total : `${count}/${total}`}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {!expanded && visibleChips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-3 pb-2.5">
          {visibleChips.map((opt) => (
            <span
              key={opt}
              className="max-w-[9rem] truncate rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"
              title={opt}
            >
              {opt}
            </span>
          ))}
          {extraChips > 0 && (
            <span className="rounded-full bg-gray-100 dark:bg-white/10 px-2 py-0.5 text-[11px] text-gray-500">
              +{extraChips}
            </span>
          )}
        </div>
      )}

      {expanded && (
        <div className="border-t border-gray-100 dark:border-white/10 px-3 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={searchId} className="sr-only">
              Filtrer les options de {field.label || field.name}
            </label>
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
              <input
                id={searchId}
                type="search"
                value={query}
                disabled={disabled}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Filtrer ${total} option${total > 1 ? "s" : ""}…`}
                className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 dark:border-white/20 rounded-lg bg-white dark:bg-[#1c191a] dark:text-white outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                disabled={disabled || allOrNone}
                onClick={() => onSetAll(true)}
                className="text-xs font-bold text-primary hover:underline disabled:opacity-50"
              >
                Tout afficher
              </button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="px-1 py-3 text-xs text-center text-gray-500">Aucun résultat.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto content-start">
              {visibleOptions.map((opt) => (
                <OptionBubble
                  key={`${field.name}-${opt}`}
                  label={opt}
                  selected={!allOrNone && checkedSet.has(opt)}
                  disabled={disabled}
                  onClick={() => onToggleOption(opt)}
                />
              ))}
              {hiddenCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-gray-100 dark:bg-white/10 px-2.5 py-1 text-[11px] text-gray-500">
                  {hiddenCount} autres… tapez pour affiner
                </span>
              )}
            </div>
          )}

          <p className="text-xs text-gray-500 dark:text-gray-400">
            {allOrNone
              ? "Toutes les options seront proposées au client."
              : `${count} option${count > 1 ? "s" : ""} sur ${total} pour ce produit.`}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Sélection des options de listes déroulantes AcroForm pour un produit.
 * Aucune / toutes les cases = tout afficher (rien n'est persisté pour ce champ).
 */
export default function PdfDropdownOptionsPicker({
  selectedType,
  managerStoreId,
  existingProductSlug,
  templatePdfFile,
  existingTemplateName,
  removeTemplatePdf,
  storedAllowedOptions,
  onChangeAllowedOptions,
  disabled = false,
}) {
  const [loading, setLoading] = useState(false);
  const [sourceReady, setSourceReady] = useState(false);
  const [error, setError] = useState(null);
  const [fields, setFields] = useState([]);
  const [checkedByField, setCheckedByField] = useState({});
  const [openFieldName, setOpenFieldName] = useState(null);
  const storedRef = useRef(storedAllowedOptions);
  storedRef.current = storedAllowedOptions;

  const isCustomType = selectedType?.kind === "CUSTOM";
  const typeId = selectedType?.id;
  const hasTypePdf = Boolean(selectedType?.hasAcroFormTemplate);
  const fileKey = templatePdfFile
    ? `${templatePdfFile.name}:${templatePdfFile.size}:${templatePdfFile.lastModified}`
    : "";
  const sourceKey = [
    isCustomType ? "custom" : "standard",
    typeId || "",
    hasTypePdf ? "1" : "0",
    String(managerStoreId ?? ""),
    fileKey,
    existingTemplateName || "",
    removeTemplatePdf ? "1" : "0",
    existingProductSlug || "",
  ].join("|");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setSourceReady(false);
      setLoading(true);
      setError(null);
      try {
        let buffer = null;
        if (isCustomType && hasTypePdf && typeId != null) {
          buffer = await fetchManagerProductTypePdfTemplate(typeId, managerStoreId);
        } else if (!isCustomType && templatePdfFile) {
          buffer = await templatePdfFile.arrayBuffer();
        } else if (
          !isCustomType &&
          existingProductSlug &&
          existingTemplateName &&
          !removeTemplatePdf
        ) {
          buffer = await fetchProductPdfTemplate(existingProductSlug);
        }

        if (cancelled) return;

        if (!buffer) {
          setFields([]);
          setCheckedByField({});
          return;
        }

        const extracted = await extractPdfFormFields(buffer);
        if (cancelled) return;
        setFields(extracted);
      } catch (err) {
        if (!cancelled) {
          setFields([]);
          setCheckedByField({});
          setError(
            err?.response?.data?.message ||
              err?.message ||
              "Impossible de lire les listes du formulaire PDF.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setSourceReady(true);
        }
      }
    };

    load();
    return () => {
      cancelled = true;
    };
    // sourceKey captures the PDF inputs; onChangeAllowedOptions is stable enough via parent setState.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  const dropdowns = useMemo(() => dropdownFieldsFromExtracted(fields), [fields]);

  useEffect(() => {
    if (!sourceReady || loading) return;
    if (!dropdowns.length) {
      setCheckedByField({});
      if (!error) {
        onChangeAllowedOptions({});
      }
      return;
    }
    const stored = storedRef.current || {};
    const nextChecked = {};
    for (const field of dropdowns) {
      nextChecked[field.name] = initialCheckedOptions(field, stored);
    }
    setCheckedByField(nextChecked);
    onChangeAllowedOptions(compactPdfDropdownAllowedOptions(dropdowns, nextChecked));
    const firstRestricted = dropdowns.find((field) => {
      const selected = nextChecked[field.name] || [];
      return selected.length > 0 && selected.length < (field.options || []).length;
    });
    setOpenFieldName(firstRestricted?.name ?? dropdowns[0]?.name ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dropdowns, loading, error, sourceReady]);

  const patchChecked = (nextChecked) => {
    setCheckedByField(nextChecked);
    const compacted = compactPdfDropdownAllowedOptions(dropdowns, nextChecked);
    onChangeAllowedOptions(compacted);
  };

  const toggleOption = (fieldName, option) => {
    const field = dropdowns.find((item) => item.name === fieldName);
    const allOptions = (field?.options || []).map(String);
    const currentList = (checkedByField[fieldName] || []).map(String);
    const selectedCount = allOptions.filter((item) => currentList.includes(item)).length;
    const unrestricted = selectedCount === 0 || selectedCount === allOptions.length;
    const value = String(option);

    if (unrestricted) {
      patchChecked({ ...checkedByField, [fieldName]: [value] });
      return;
    }

    const current = new Set(currentList);
    if (current.has(value)) current.delete(value);
    else current.add(value);
    patchChecked({ ...checkedByField, [fieldName]: [...current] });
  };

  const setAll = (field, checked) => {
    patchChecked({
      ...checkedByField,
      [field.name]: checked ? [...(field.options || [])].map(String) : [],
    });
  };

  if (!isCustomType && !templatePdfFile && !(existingTemplateName && !removeTemplatePdf)) {
    return null;
  }

  if (loading || !sourceReady) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 pt-2">
        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
        Lecture des listes du formulaire PDF…
      </div>
    );
  }

  if (error) {
    return (
      <p className="text-sm text-amber-700 dark:text-amber-300 pt-2">
        {error} Les listes déroulantes ne peuvent pas être restreintes tant que le PDF n&apos;est pas
        lisible.
      </p>
    );
  }

  if (!dropdowns.length) {
    return null;
  }

  return (
    <div className="space-y-3 pt-4 border-t border-gray-100 dark:border-white/10">
      <div>
        <p className="text-sm font-bold text-gray-700 dark:text-gray-300">
          Options des listes déroulantes
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Par défaut toutes les options du PDF. Cliquez sur les bulles pour limiter. Aucune
          sélection (ou toutes) = tout afficher.
        </p>
      </div>

      <div className="space-y-2">
        {dropdowns.map((field) => (
          <FieldOptionsPanel
            key={field.name}
            field={field}
            checked={checkedByField[field.name] || []}
            disabled={disabled}
            expanded={openFieldName === field.name}
            onToggleExpanded={() =>
              setOpenFieldName((current) => (current === field.name ? null : field.name))
            }
            onToggleOption={(option) => toggleOption(field.name, option)}
            onSetAll={(checked) => setAll(field, checked)}
          />
        ))}
      </div>
    </div>
  );
}
