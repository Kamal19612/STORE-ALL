import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Image as ImageIcon, Plus, Trash2 } from "lucide-react";
import { resolveProductImageList, resolveProductImageUrl } from "../../../utils/productMedia";
import { normalizeDriveImageUrl } from "./productDraft";

const MAX_SECONDARY = 5;
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/jpg"]);

const fallbackSvg =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='600'%3E%3Crect width='600' height='600' fill='none'/%3E%3C/svg%3E";

function validateImageFile(file) {
  if (!file) return { ok: false, reason: "Fichier manquant" };
  if (!ALLOWED_TYPES.has(file.type)) {
    return { ok: false, reason: "Formats autorisés: JPG, PNG" };
  }
  if (file.size > MAX_BYTES) {
    return { ok: false, reason: "Taille max: 2MB" };
  }
  return { ok: true };
}

/**
 * Carrousel fiche produit éditable — même rendu que la boutique, drop / + / suppression.
 */
export default function ProductImageCanvasCarousel({
  mainPreview,
  secondaryPreviewUrls = [],
  media,
  imageUrl = "",
  onChange,
  disabled = false,
  onError,
  alt = "Produit",
}) {
  const fileInputRef = useRef(null);
  const addInputRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [urlDraft, setUrlDraft] = useState(imageUrl || "");

  useEffect(() => {
    setUrlDraft(imageUrl || "");
  }, [imageUrl]);

  const images = useMemo(() => {
    const list = resolveProductImageList(
      [mainPreview, ...(secondaryPreviewUrls || [])].filter(Boolean).map((s) => String(s).trim()),
    );
    const seen = new Set();
    return list.filter((u) => (seen.has(u) ? false : (seen.add(u), true)));
  }, [mainPreview, secondaryPreviewUrls]);

  useEffect(() => {
    if (index >= images.length) setIndex(0);
  }, [images.length, index]);

  const active = images[index] || resolveProductImageUrl(mainPreview) || "";
  const hasMany = images.length > 1;
  const secondaryCount =
    (media.existingSecondaryImages?.length || 0) + (media.secondaryImageFiles?.length || 0);
  const canAddSecondary = secondaryCount < MAX_SECONDARY;

  const emit = (nextMedia, nextImageUrl) => {
    onChange({
      media: { ...media, ...nextMedia },
      imageUrl: nextImageUrl !== undefined ? nextImageUrl : imageUrl,
    });
  };

  const report = (res) => {
    if (!res?.ok && res?.reason) onError?.(res.reason);
    return res;
  };

  const pickMain = (file) => {
    const v = validateImageFile(file);
    if (!v.ok) return report(v);
    emit(
      { mainImageFile: file, existingMainImageUrl: media.existingMainImageUrl },
      "",
    );
    setIndex(0);
    return { ok: true };
  };

  const addSecondary = (files) => {
    const remaining = Math.max(0, MAX_SECONDARY - secondaryCount);
    const next = [];
    for (const f of files) {
      if (next.length >= remaining) break;
      const v = validateImageFile(f);
      if (v.ok) next.push(f);
    }
    if (next.length === 0) {
      return report({
        ok: false,
        reason:
          secondaryCount >= MAX_SECONDARY
            ? `Maximum ${MAX_SECONDARY} images secondaires`
            : "Aucune image valide (JPG/PNG, 2MB max)",
      });
    }
    emit({ secondaryImageFiles: [...(media.secondaryImageFiles || []), ...next] });
    setIndex(images.length); // nouvelle vignette en fin
    return { ok: true };
  };

  const addFiles = (files) => {
    if (!files.length) return;
    if (!images.length) {
      const v = validateImageFile(files[0]);
      if (!v.ok) return report(v);
      const extra = [];
      for (const f of files.slice(1)) {
        if (extra.length >= MAX_SECONDARY) break;
        if (validateImageFile(f).ok) extra.push(f);
      }
      emit(
        {
          mainImageFile: files[0],
          secondaryImageFiles: [...(media.secondaryImageFiles || []), ...extra],
        },
        "",
      );
      setIndex(0);
      return;
    }
    addSecondary(files);
  };

  const onDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (disabled) return;
    addFiles(Array.from(e.dataTransfer?.files || []));
  };

  const applyUrl = (raw) => {
    const cleaned = normalizeDriveImageUrl(String(raw || "").trim());
    setUrlDraft(cleaned);
    emit({ mainImageFile: null }, cleaned);
    setIndex(0);
  };

  const removeAt = (i) => {
    if (disabled) return;
    if (i === 0) {
      const existing = [...(media.existingSecondaryImages || [])];
      const files = [...(media.secondaryImageFiles || [])];
      if (existing.length) {
        const [first, ...rest] = existing;
        emit(
          {
            mainImageFile: null,
            existingMainImageUrl: first,
            existingSecondaryImages: rest,
          },
          "",
        );
      } else if (files.length) {
        const [first, ...rest] = files;
        emit(
          {
            mainImageFile: first,
            existingMainImageUrl: null,
            secondaryImageFiles: rest,
          },
          "",
        );
      } else {
        emit({ mainImageFile: null, existingMainImageUrl: null }, "");
      }
      setIndex(0);
      return;
    }
    const existingLen = media.existingSecondaryImages?.length || 0;
    if (i - 1 < existingLen) {
      const url = media.existingSecondaryImages[i - 1];
      emit({
        existingSecondaryImages: media.existingSecondaryImages.filter((u) => u !== url),
      });
    } else {
      const fileIndex = i - 1 - existingLen;
      const next = [...(media.secondaryImageFiles || [])];
      next.splice(fileIndex, 1);
      emit({ secondaryImageFiles: next });
    }
    setIndex((prev) => Math.max(0, Math.min(prev, images.length - 2)));
  };

  const openPicker = () => {
    if (disabled) return;
    if (!images.length) fileInputRef.current?.click();
    else if (canAddSecondary) addInputRef.current?.click();
  };

  return (
    <div className="product-image-carousel bg-transparent rounded-lg overflow-hidden">
      <div
        className={`product-image-carousel__stage relative aspect-square w-full bg-transparent flex items-center justify-center border-2 border-dashed rounded-lg transition-colors ${
          dragOver
            ? "border-primary bg-primary/5"
            : "border-transparent hover:border-primary/40"
        } ${disabled ? "opacity-60" : "cursor-pointer"}`}
        onClick={() => {
          if (!images.length) openPicker();
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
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
      >
        {active ? (
          <img
            src={active}
            alt={alt}
            className="w-full h-full object-cover rounded-lg"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 text-gray-400 px-4 text-center">
            <ImageIcon className="h-10 w-10" />
            <p className="text-sm font-semibold">Déposer une image ou cliquer</p>
            <p className="text-xs">JPG / PNG · 2 Mo max</p>
          </div>
        )}

        {hasMany && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIndex((i) => (i - 1 + images.length) % images.length);
              }}
              className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/80 hover:bg-white shadow transition-colors"
              aria-label="Image précédente"
            >
              <ChevronLeft className="h-5 w-5 text-gray-800" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIndex((i) => (i + 1) % images.length);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/80 hover:bg-white shadow transition-colors"
              aria-label="Image suivante"
            >
              <ChevronRight className="h-5 w-5 text-gray-800" />
            </button>
          </>
        )}

        {active && !disabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              removeAt(index);
            }}
            className="absolute top-2 right-2 p-2 rounded-lg bg-black/60 text-white hover:bg-black/80"
            title="Supprimer cette image"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="p-3 bg-transparent space-y-2">
        <div className="flex gap-2 overflow-x-auto items-center">
          {images.map((url, i) => (
            <button
              key={`${url}:${i}`}
              type="button"
              onClick={() => setIndex(i)}
              className={`relative shrink-0 rounded-lg overflow-hidden border-2 transition-colors bg-transparent ${
                i === index ? "border-primary" : "border-transparent"
              }`}
              aria-label={`Voir image ${i + 1}`}
            >
              <img src={url || fallbackSvg} alt="" className="h-16 w-16 object-cover bg-transparent" />
            </button>
          ))}
          {!disabled && (canAddSecondary || !images.length) && (
            <button
              type="button"
              onClick={openPicker}
              className="shrink-0 h-16 w-16 rounded-lg border-2 border-dashed border-gray-300 dark:border-white/20 flex items-center justify-center text-gray-400 hover:border-primary hover:text-primary"
              title={images.length ? "Ajouter une image" : "Image principale"}
            >
              <Plus className="h-5 w-5" />
            </button>
          )}
        </div>
        <input
          value={urlDraft}
          disabled={disabled}
          onChange={(e) => setUrlDraft(e.target.value)}
          onBlur={() => {
            if (urlDraft.trim() !== (imageUrl || "")) applyUrl(urlDraft);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              applyUrl(urlDraft);
            }
          }}
          placeholder="Ou coller l’URL de l’image principale…"
          className="w-full px-3 py-2 text-xs border border-gray-200 dark:border-white/15 rounded-lg bg-white dark:bg-[#1c191a] dark:text-white outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        disabled={disabled}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) pickMain(file);
          e.target.value = "";
        }}
      />
      <input
        ref={addInputRef}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        disabled={disabled}
        className="hidden"
        onChange={(e) => {
          addFiles(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
    </div>
  );
}
