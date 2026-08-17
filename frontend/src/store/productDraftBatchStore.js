import { create } from "zustand";
import { createEmptyProductDraft, slugifyProductName } from "../components/admin/product-editor/productDraft";
import { groupProductImagesByFilename, MAX_BATCH_FILES } from "../utils/groupProductImagesByFilename";
import {
  clearDraftBatchMeta,
  idbClearFilesAsync,
  idbDeleteFileAsync,
  idbGetFileAsync,
  idbPutFile,
  loadDraftBatchMeta,
  newDraftId,
  newFileId,
  saveDraftBatchMeta,
} from "../utils/productDraftBatchStorage";

function toMeta(draft) {
  return {
    id: draft.id,
    groupKey: draft.groupKey,
    status: draft.status,
    form: draft.form,
    mainFileId: draft.mainFileId,
    secondaryFileIds: draft.secondaryFileIds || [],
    truncated: Boolean(draft.truncated),
    createdAt: draft.createdAt,
  };
}

function persistMeta(get) {
  saveDraftBatchMeta(get().drafts.map(toMeta));
}

/**
 * Brouillons locaux (session + IndexedDB pour les fichiers image).
 */
const useProductDraftBatchStore = create((set, get) => ({
  drafts: [],
  hydrated: false,
  hydrating: false,

  hydrate: async () => {
    if (get().hydrated || get().hydrating) return;
    set({ hydrating: true });
    try {
      const metas = loadDraftBatchMeta();
      const drafts = [];
      for (const meta of metas) {
        const mainFile = meta.mainFileId ? await idbGetFileAsync(meta.mainFileId) : null;
        const secondaryFiles = [];
        for (const fid of meta.secondaryFileIds || []) {
          const f = await idbGetFileAsync(fid);
          if (f) secondaryFiles.push(f);
        }
        if (!mainFile && secondaryFiles.length === 0) {
          // fichiers perdus — ignorer ce brouillon
          continue;
        }
        drafts.push({
          id: meta.id,
          groupKey: meta.groupKey,
          status: meta.status || "incomplete",
          form: { ...createEmptyProductDraft(), ...(meta.form || {}) },
          mainFileId: meta.mainFileId,
          secondaryFileIds: meta.secondaryFileIds || [],
          mainFile,
          secondaryFiles,
          truncated: Boolean(meta.truncated),
          createdAt: meta.createdAt || Date.now(),
        });
      }
      set({ drafts, hydrated: true, hydrating: false });
    } catch (e) {
      console.error(e);
      set({ drafts: [], hydrated: true, hydrating: false });
    }
  },

  /**
   * Ajoute des brouillons à partir d'un nouvel upload, sans effacer ceux déjà présents.
   * @param {File[]} files
   * @param {{ defaultProductTypeId?: string }} [options]
   */
  createFromFiles: async (files, options = {}) => {
    const existing = get().drafts;
    const existingFileCount = existing.reduce(
      (n, d) => n + (d.mainFile ? 1 : 0) + (d.secondaryFiles?.length || 0),
      0,
    );
    const remainingSlots = Math.max(0, MAX_BATCH_FILES - existingFileCount);
    const fileList = Array.from(files || []);
    const capOverflow = remainingSlots < fileList.length ? fileList.slice(remainingSlots) : [];
    const filesToProcess = fileList.slice(0, remainingSlots);

    const { groups, rejected, overflow } = groupProductImagesByFilename(filesToProcess);

    const added = [];
    for (const g of groups) {
      const id = newDraftId();
      const mainFileId = newFileId("main");
      await idbPutFile(mainFileId, g.mainFile);
      const secondaryFileIds = [];
      for (const sf of g.secondaryFiles) {
        const fid = newFileId("sec");
        await idbPutFile(fid, sf);
        secondaryFileIds.push(fid);
      }

      const form = {
        ...createEmptyProductDraft(),
        name: g.name,
        slug: slugifyProductName(g.name),
        stock: 0,
        productTypeId: options.defaultProductTypeId
          ? String(options.defaultProductTypeId)
          : "",
      };

      added.push({
        id,
        groupKey: g.groupKey,
        status: "incomplete",
        form,
        mainFileId,
        secondaryFileIds,
        mainFile: g.mainFile,
        secondaryFiles: g.secondaryFiles,
        truncated: g.truncated,
        createdAt: Date.now(),
      });
    }

    const drafts = [...existing, ...added];
    set({ drafts, hydrated: true });
    persistMeta(get);
    return {
      drafts,
      rejected,
      overflow: [...overflow, ...capOverflow],
      groupCount: added.length,
    };
  },

  updateDraftForm: (draftId, partialForm) => {
    set((state) => ({
      drafts: state.drafts.map((d) =>
        d.id === draftId
          ? {
              ...d,
              form: { ...d.form, ...partialForm },
              status: d.status === "ready" ? "incomplete" : d.status,
            }
          : d,
      ),
    }));
    persistMeta(get);
  },

  markDraftReady: (draftId) => {
    set((state) => ({
      drafts: state.drafts.map((d) =>
        d.id === draftId ? { ...d, status: "ready" } : d,
      ),
    }));
    persistMeta(get);
  },

  /**
   * Met à jour formulaire + fichiers d'un brouillon (après wizard Compléter).
   */
  updateDraftContent: async (draftId, { form, mainFile, secondaryFiles }) => {
    const draft = get().drafts.find((d) => d.id === draftId);
    if (!draft) return;

    // Nettoyer anciens fichiers IDB
    if (draft.mainFileId) await idbDeleteFileAsync(draft.mainFileId);
    for (const fid of draft.secondaryFileIds || []) {
      await idbDeleteFileAsync(fid);
    }

    const mainFileId = mainFile ? newFileId("main") : null;
    if (mainFile) await idbPutFile(mainFileId, mainFile);

    const secondaryFileIds = [];
    const secs = secondaryFiles || [];
    for (const sf of secs) {
      const fid = newFileId("sec");
      await idbPutFile(fid, sf);
      secondaryFileIds.push(fid);
    }

    set((state) => ({
      drafts: state.drafts.map((d) =>
        d.id === draftId
          ? {
              ...d,
              form: { ...createEmptyProductDraft(), ...form },
              mainFileId,
              secondaryFileIds,
              mainFile: mainFile || null,
              secondaryFiles: secs,
              status: "ready",
            }
          : d,
      ),
    }));
    persistMeta(get);
  },

  removeDraft: async (draftId) => {
    const draft = get().drafts.find((d) => d.id === draftId);
    if (draft) {
      if (draft.mainFileId) await idbDeleteFileAsync(draft.mainFileId);
      for (const fid of draft.secondaryFileIds || []) {
        await idbDeleteFileAsync(fid);
      }
    }
    set((state) => ({ drafts: state.drafts.filter((d) => d.id !== draftId) }));
    persistMeta(get);
  },

  setMainFromSecondary: async (draftId, secondaryIndex) => {
    const draft = get().drafts.find((d) => d.id === draftId);
    if (!draft) return;
    const secs = [...(draft.secondaryFiles || [])];
    const secIds = [...(draft.secondaryFileIds || [])];
    if (secondaryIndex < 0 || secondaryIndex >= secs.length) return;

    const newMain = secs[secondaryIndex];
    const newMainId = secIds[secondaryIndex];
    const oldMain = draft.mainFile;
    const oldMainId = draft.mainFileId;

    secs.splice(secondaryIndex, 1);
    secIds.splice(secondaryIndex, 1);
    if (oldMain) {
      secs.unshift(oldMain);
      secIds.unshift(oldMainId);
    }

    set((state) => ({
      drafts: state.drafts.map((d) =>
        d.id === draftId
          ? {
              ...d,
              mainFile: newMain,
              mainFileId: newMainId,
              secondaryFiles: secs,
              secondaryFileIds: secIds,
            }
          : d,
      ),
    }));
    persistMeta(get);
  },

  clearAll: async () => {
    await idbClearFilesAsync();
    clearDraftBatchMeta();
    set({ drafts: [] });
  },

  getDraft: (draftId) => get().drafts.find((d) => d.id === draftId) || null,
}));

export default useProductDraftBatchStore;
