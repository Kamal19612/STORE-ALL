import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { FileType2, Plus, Trash2, Pencil, Store, X } from "lucide-react";
import {
  listProductTypes,
  createProductType,
  updateProductType,
  deleteProductType,
  listStoreProductTypes,
  assignStoreProductTypes,
} from "../../../services/adminProductTypeService";
import { listStores } from "../../../services/adminSupervisionService";

const card =
  "bg-white dark:bg-[#242021] rounded-xl border border-gray-100 dark:border-white/10 p-4 sm:p-6";
const glassBtn =
  "inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-all " +
  "bg-white/35 dark:bg-white/[0.07] hover:bg-white/55 dark:hover:bg-white/12 " +
  "border border-gray-400/35 dark:border-white/18 text-gray-900 dark:text-gray-100";

export default function SuperAdminProductTypes() {
  const [types, setTypes] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("types"); // types | assign

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState(true);
  const [pdfFile, setPdfFile] = useState(null);
  const [removePdf, setRemovePdf] = useState(false);
  const [saving, setSaving] = useState(false);

  const [assignStoreId, setAssignStoreId] = useState("");
  const [assignedIds, setAssignedIds] = useState([]);
  const [assignSaving, setAssignSaving] = useState(false);

  const loadTypes = useCallback(async () => {
    const list = await listProductTypes();
    setTypes(Array.isArray(list) ? list : []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [t, s] = await Promise.all([listProductTypes(), listStores()]);
      setTypes(Array.isArray(t) ? t : []);
      setStores(Array.isArray(s) ? s : []);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Chargement impossible");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setActive(true);
    setPdfFile(null);
    setRemovePdf(false);
    setFormOpen(true);
  };

  const openEdit = (t) => {
    setEditing(t);
    setName(t.name || "");
    setDescription(t.description || "");
    setActive(t.active !== false);
    setPdfFile(null);
    setRemovePdf(false);
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isStandard = editing?.code === "standard" || editing?.kind === "STANDARD";
      const payload = {
        name,
        description,
        active,
        removeTemplatePdf: isStandard ? false : removePdf,
      };
      if (editing) {
        await updateProductType(editing.id, payload, isStandard ? null : pdfFile);
        toast.success("Type mis à jour");
      } else {
        if (!pdfFile) {
          toast.error("Le formulaire AcroForm (PDF) est obligatoire pour un nouveau type.");
          return;
        }
        await createProductType(payload, pdfFile);
        toast.success("Type créé");
      }
      setFormOpen(false);
      await loadTypes();
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (t) => {
    if (t.code === "standard") {
      toast.error("Le type standard ne peut pas être supprimé");
      return;
    }
    if (!window.confirm(`Supprimer le type « ${t.name} » ?`)) return;
    try {
      await deleteProductType(t.id);
      toast.success("Type supprimé");
      await loadTypes();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Suppression impossible");
    }
  };

  const loadAssignment = async (storeId) => {
    setAssignStoreId(storeId);
    if (!storeId) {
      setAssignedIds([]);
      return;
    }
    try {
      const list = await listStoreProductTypes(storeId);
      setAssignedIds((Array.isArray(list) ? list : []).map((x) => x.id));
    } catch (err) {
      toast.error(err?.response?.data?.message || "Chargement assignation impossible");
    }
  };

  const toggleAssign = (typeId) => {
    const t = types.find((x) => x.id === typeId);
    if (t?.code === "standard") return;
    setAssignedIds((prev) =>
      prev.includes(typeId) ? prev.filter((id) => id !== typeId) : [...prev, typeId],
    );
  };

  const saveAssignment = async () => {
    if (!assignStoreId) return;
    setAssignSaving(true);
    try {
      const standard = types.find((t) => t.code === "standard");
      const ids = new Set(assignedIds);
      if (standard) ids.add(standard.id);
      await assignStoreProductTypes(Number(assignStoreId), [...ids]);
      toast.success("Types assignés à la boutique");
      await loadAssignment(assignStoreId);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Assignation impossible");
    } finally {
      setAssignSaving(false);
    }
  };

  const sortedTypes = useMemo(
    () => [...types].sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "fr")),
    [types],
  );

  return (
    <div className="space-y-6 p-3 sm:p-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <FileType2 className="h-6 w-6 text-primary" />
            Types de produits
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Créez des types personnalisés avec un formulaire AcroForm (PDF), puis assignez-les aux boutiques.
            Le type « Produit standard » est fourni par défaut.
          </p>
        </div>
        {tab === "types" && (
          <button type="button" className={glassBtn} onClick={openCreate}>
            <Plus className="h-4 w-4" /> Nouveau type
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          className={`${glassBtn} ${tab === "types" ? "ring-2 ring-primary/40" : ""}`}
          onClick={() => setTab("types")}
        >
          Catalogue
        </button>
        <button
          type="button"
          className={`${glassBtn} ${tab === "assign" ? "ring-2 ring-primary/40" : ""}`}
          onClick={() => setTab("assign")}
        >
          <Store className="h-4 w-4" /> Assigner aux boutiques
        </button>
      </div>

      {loading ? (
        <p className="text-gray-500">Chargement…</p>
      ) : tab === "types" ? (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-gray-500 border-b border-gray-100 dark:border-white/10">
              <tr>
                <th className="py-2 pr-3">Nom</th>
                <th className="py-2 pr-3">Nature</th>
                <th className="py-2 pr-3">AcroForm</th>
                <th className="py-2 pr-3">Actif</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {sortedTypes.map((t) => (
                <tr key={t.id} className="border-b border-gray-50 dark:border-white/5">
                  <td className="py-3 pr-3 font-medium text-gray-900 dark:text-white">{t.name}</td>
                  <td className="py-3 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        t.kind === "CUSTOM"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                          : "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-gray-200"
                      }`}
                    >
                      {t.kind === "CUSTOM" ? "Personnalisé" : "Standard"}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-gray-600 dark:text-gray-300">
                    {t.hasAcroFormTemplate ? t.templatePdfName || "PDF" : "—"}
                  </td>
                  <td className="py-3 pr-3">{t.active ? "Oui" : "Non"}</td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <button type="button" className="p-2 hover:bg-gray-100 dark:hover:bg-white/10 rounded-lg" onClick={() => openEdit(t)}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    {t.code !== "standard" && (
                      <button type="button" className="p-2 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg text-red-600" onClick={() => handleDelete(t)}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={`${card} space-y-4`}>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
            Boutique
            <select
              className="mt-1 w-full rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#1a1819] px-3 py-2"
              value={assignStoreId}
              onChange={(e) => loadAssignment(e.target.value)}
            >
              <option value="">Choisir…</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </label>
          {assignStoreId && (
            <>
              <p className="text-xs text-gray-500">
                Le type « standard » est toujours inclus. Cochez les types CUSTOM autorisés pour cette boutique.
              </p>
              <ul className="space-y-2">
                {sortedTypes.map((t) => {
                  const checked = assignedIds.includes(t.id);
                  const locked = t.code === "standard";
                  return (
                    <li key={t.id}>
                      <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 dark:border-white/10 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked || locked}
                          disabled={locked}
                          onChange={() => toggleAssign(t.id)}
                        />
                        <span className="font-medium text-gray-900 dark:text-white">{t.name}</span>
                        <span className="text-xs text-gray-500">
                          {t.kind === "CUSTOM" ? "Personnalisé" : "Standard"}
                        </span>
                        {locked && <span className="text-xs text-primary ml-auto">obligatoire</span>}
                      </label>
                    </li>
                  );
                })}
              </ul>
              <button type="button" className={glassBtn} disabled={assignSaving} onClick={saveAssignment}>
                {assignSaving ? "Enregistrement…" : "Enregistrer l’assignation"}
              </button>
            </>
          )}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => setFormOpen(false)}>
          <form
            className={`${card} w-full max-w-lg space-y-4 relative`}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSave}
          >
            <button type="button" className="absolute top-3 right-3 p-1" onClick={() => setFormOpen(false)}>
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              {editing ? "Modifier le type" : "Nouveau type personnalisé"}
            </h2>
            <label className="block text-sm">
              Nom du type
              <input
                required
                className="mt-1 w-full rounded-xl border px-3 py-2 dark:bg-[#1a1819] dark:border-white/10"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex. Chaussures"
              />
            </label>
            <label className="block text-sm">
              Description
              <textarea
                className="mt-1 w-full rounded-xl border px-3 py-2 dark:bg-[#1a1819] dark:border-white/10"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            {(editing == null || editing?.kind === "CUSTOM") && (
              <div className="space-y-2">
                <label className="block text-sm font-medium">
                  Formulaire AcroForm (PDF){editing == null ? " *" : ""}
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    required={editing == null}
                    className="mt-1 block w-full text-sm"
                    onChange={(e) => {
                      setPdfFile(e.target.files?.[0] || null);
                      setRemovePdf(false);
                    }}
                  />
                </label>
                {editing?.hasAcroFormTemplate && !pdfFile && !removePdf && (
                  <p className="text-xs text-gray-500">
                    PDF actuel : {editing.templatePdfName || "modèle"}{" "}
                    <button type="button" className="text-red-600 underline" onClick={() => setRemovePdf(true)}>
                      retirer
                    </button>
                  </p>
                )}
                {removePdf && (
                  <p className="text-xs text-amber-600">
                    Le PDF sera retiré à l’enregistrement (un type personnalisé exige un PDF).
                  </p>
                )}
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={active}
                disabled={editing?.code === "standard"}
                onChange={(e) => setActive(e.target.checked)}
              />
              Actif
            </label>
            <button type="submit" disabled={saving} className={`${glassBtn} w-full`}>
              {saving ? "…" : "Enregistrer"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
