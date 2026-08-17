/**
 * Regroupe des fichiers image en brouillons produit selon le nom de fichier.
 *
 * Règles :
 * 1. Extension retirée
 * 2. Normalisation (casse, accents, séparateurs)
 * 3. Suffixes courants retirés (-2, _2, (1), -a, -main, -cover…)
 * 4. Le reste = clé de groupe = nom produit proposé
 * 5. Principale = sans suffixe, sinon -main/-cover, sinon premier ordre d’upload
 * 6. Cap : 1 principale + MAX_SECONDARY secondaires
 */

export const MAX_PRODUCT_IMAGES = 6; // 1 main + 5 secondary
export const MAX_SECONDARY_IMAGES = 5;
export const MAX_BATCH_FILES = 30;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/jpg"]);

const SUFFIX_PATTERNS = [
  /[\s_-]+(?:main|cover|principale?|primary)$/i,
  /[\s_-]+\d+$/i,
  /\(\d+\)$/i,
  /[\s_-]+[a-z]$/i,
];

/** Enlève accents / diacritiques. */
export function stripDiacritics(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * @returns {{ baseName: string, hadExplicitMainHint: boolean, hadNumericOrLetterSuffix: boolean }}
 */
export function parseImageFilename(filename) {
  const raw = String(filename || "").trim();
  const withoutExt = raw.replace(/\.[^.]+$/, "");
  let working = withoutExt.trim();
  let hadExplicitMainHint = false;
  let hadNumericOrLetterSuffix = false;

  const mainHint = /[\s_-]+(?:main|cover|principale?|primary)$/i;
  if (mainHint.test(working)) {
    hadExplicitMainHint = true;
    working = working.replace(mainHint, "");
  }

  for (const pattern of SUFFIX_PATTERNS) {
    if (pattern === mainHint) continue;
    if (pattern.test(working)) {
      hadNumericOrLetterSuffix = true;
      working = working.replace(pattern, "");
    }
  }

  // Nettoyage final des séparateurs en queue
  working = working.replace(/[\s_-]+$/g, "").trim();

  return {
    baseName: working || withoutExt || "produit",
    hadExplicitMainHint,
    hadNumericOrLetterSuffix,
  };
}

export function normalizeGroupKey(baseName) {
  return stripDiacritics(baseName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

export function displayNameFromBase(baseName) {
  const cleaned = String(baseName || "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Produit";
  return cleaned
    .split(" ")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

export function validateImageFile(file) {
  if (!file) return { ok: false, reason: "Fichier manquant" };
  const type = file.type || "";
  if (!ALLOWED_IMAGE_TYPES.has(type) && !/\.(jpe?g|png)$/i.test(file.name || "")) {
    return { ok: false, reason: "Formats autorisés: JPG, PNG" };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, reason: `Taille max: 2MB (${file.name})` };
  }
  return { ok: true };
}

/**
 * @param {File[]} files
 * @returns {{
 *   groups: Array<{
 *     groupKey: string,
 *     name: string,
 *     mainFile: File,
 *     secondaryFiles: File[],
 *     allFiles: File[],
 *     truncated: boolean,
 *   }>,
 *   rejected: Array<{ file: File, reason: string }>,
 *   overflow: File[],
 * }}
 */
export function groupProductImagesByFilename(files) {
  const list = Array.from(files || []);
  const overflow = list.length > MAX_BATCH_FILES ? list.slice(MAX_BATCH_FILES) : [];
  const accepted = list.slice(0, MAX_BATCH_FILES);

  const rejected = [];
  const valid = [];

  for (const file of accepted) {
    const v = validateImageFile(file);
    if (!v.ok) {
      rejected.push({ file, reason: v.reason });
      continue;
    }
    valid.push(file);
  }

  /** @type {Map<string, { baseName: string, items: Array<{ file: File, meta: ReturnType<typeof parseImageFilename>, order: number }> }>} */
  const map = new Map();

  valid.forEach((file, order) => {
    const meta = parseImageFilename(file.name);
    const groupKey = normalizeGroupKey(meta.baseName) || `produit-${order + 1}`;
    if (!map.has(groupKey)) {
      map.set(groupKey, { baseName: meta.baseName, items: [] });
    }
    map.get(groupKey).items.push({ file, meta, order });
  });

  const groups = [];

  for (const [groupKey, bucket] of map.entries()) {
    const items = [...bucket.items].sort((a, b) => {
      // Priorité principale : hint main/cover, puis fichier sans suffixe, puis ordre d'upload
      const score = (it) => {
        if (it.meta.hadExplicitMainHint) return 0;
        if (!it.meta.hadNumericOrLetterSuffix) return 1;
        return 2;
      };
      const d = score(a) - score(b);
      if (d !== 0) return d;
      return a.order - b.order;
    });

    const allSortedFiles = items.map((it) => it.file);
    const truncated = allSortedFiles.length > MAX_PRODUCT_IMAGES;
    const kept = allSortedFiles.slice(0, MAX_PRODUCT_IMAGES);
    const mainFile = kept[0];
    const secondaryFiles = kept.slice(1);

    groups.push({
      groupKey,
      name: displayNameFromBase(bucket.baseName),
      mainFile,
      secondaryFiles,
      allFiles: kept,
      truncated,
    });
  }

  // Ordre stable : premier fichier rencontré dans l'upload
  groups.sort((a, b) => {
    const ao = valid.findIndex((f) => f === a.mainFile || a.allFiles.includes(f));
    const bo = valid.findIndex((f) => f === b.mainFile || b.allFiles.includes(f));
    return ao - bo;
  });

  return { groups, rejected, overflow };
}
