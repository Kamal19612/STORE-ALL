/**
 * Restrictions d'options de listes déroulantes AcroForm, au niveau produit.
 * Carte vide / liste vide = toutes les options du PDF (« tout afficher »).
 */

export function visiblePdfDropdownOptions(pdfOptions, allowedForField) {
  const options = Array.isArray(pdfOptions) ? pdfOptions.map((o) => String(o)) : [];
  if (!Array.isArray(allowedForField) || allowedForField.length === 0) {
    return options;
  }
  const allow = new Set(allowedForField.map((o) => String(o)));
  const filtered = options.filter((o) => allow.has(o));
  return filtered.length > 0 ? filtered : options;
}

export function compactPdfDropdownAllowedOptions(dropdownFields, checkedByField) {
  const out = {};
  for (const field of dropdownFields || []) {
    const name = field?.name;
    if (!name) continue;
    const options = Array.isArray(field.options) ? field.options.map((o) => String(o)) : [];
    const checked = Array.isArray(checkedByField?.[name])
      ? checkedByField[name].map((o) => String(o))
      : [];
    const selected = options.filter((o) => checked.includes(o));
    if (selected.length === 0 || selected.length === options.length) {
      continue;
    }
    out[name] = selected;
  }
  return out;
}

export function initialCheckedOptions(field, storedAllowed) {
  const options = Array.isArray(field?.options) ? field.options.map((o) => String(o)) : [];
  const allowed = storedAllowed?.[field?.name];
  if (!Array.isArray(allowed) || allowed.length === 0) {
    return options;
  }
  const keep = options.filter((o) => allowed.map(String).includes(o));
  return keep.length > 0 ? keep : options;
}

export function applyPdfDropdownFilters(fields, allowedMap) {
  const allowed = allowedMap && typeof allowedMap === "object" ? allowedMap : {};
  return (fields || []).map((field) => {
    if (field?.kind !== "dropdown") return field;
    return {
      ...field,
      options: visiblePdfDropdownOptions(field.options, allowed[field.name]),
    };
  });
}

export function dropdownFieldsFromExtracted(fields) {
  return (fields || []).filter((f) => f?.kind === "dropdown" && Array.isArray(f.options) && f.options.length > 0);
}

export function allowedOptionsMapsEqual(a, b) {
  const left = a && typeof a === "object" ? a : {};
  const right = b && typeof b === "object" ? b : {};
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    const la = Array.isArray(left[key]) ? left[key].map(String) : [];
    const ra = Array.isArray(right[key]) ? right[key].map(String) : [];
    if (la.length !== ra.length) return false;
    if (la.some((v, i) => v !== ra[i])) return false;
  }
  return true;
}
