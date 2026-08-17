import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  Upload,
  Download,
  AlertTriangle,
} from "lucide-react";
import { toast } from "react-toastify";
import adminProductService from "../../../services/adminProductService";
import ImportProductModal from "../../../components/admin/ImportProductModal";
import BulkActionBar from "../../../components/admin/BulkActionBar";
import { useStaffBasePath } from "../../../hooks/useStaffBasePath";
import { useCatalogChanged } from "../../../hooks/useSilentCatalogSync";
import useProductDraftBatchStore from "../../../store/productDraftBatchStore";

const AdminProductList = () => {
  const staffBase = useStaffBasePath();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState("");
  const [clearLoading, setClearLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [sheetRisk, setSheetRisk] = useState({ hasSheet: false, syncEnabled: false });
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  const debounceTimer = useRef(null);

  const selectedCount = selectedIds.size;

  const navigate = useNavigate();
  const draftCount = useProductDraftBatchStore((s) => s.drafts.length);
  const hydrateDrafts = useProductDraftBatchStore((s) => s.hydrate);

  useEffect(() => {
    hydrateDrafts();
  }, [hydrateDrafts]);

  // Debounce : attend 400ms après la dernière frappe avant de lancer la recherche
  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearch(value);
    clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      setPage(0);
      setDebouncedSearch(value);
    }, 400);
  };

  const fetchProducts = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await adminProductService.getAllProducts(page, 10, debouncedSearch);
      setProducts(data.content || []);
      setTotalPages(data.totalPages || 0);
    } catch (error) {
      console.error("Erreur chargement produits:", error);
      if (!silent) toast.error("Impossible de charger les produits");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, debouncedSearch]);

  const fetchSheetRisk = useCallback(async () => {
    try {
      const cfg = await adminProductService.getSheetConfig();
      const hasSheet = cfg?.hasSheet === "true" || cfg?.hasSheet === true
        || Boolean(cfg?.spreadsheetId?.trim?.());
      const syncEnabled = cfg?.syncEnabled !== "false" && cfg?.syncEnabled !== false;
      setSheetRisk({ hasSheet: Boolean(hasSheet), syncEnabled: Boolean(syncEnabled) });
    } catch {
      setSheetRisk({ hasSheet: false, syncEnabled: false });
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useCatalogChanged(() => fetchProducts(true));

  useEffect(() => {
    fetchSheetRisk();
  }, [fetchSheetRisk]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [page, debouncedSearch]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    const pageIds = products.map((p) => p.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  const pageIds = products.map((p) => p.id);
  const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const someOnPageSelected = pageIds.some((id) => selectedIds.has(id));

  const handleBulkActivate = async () => {
    if (selectedCount === 0) return;
    setBulkLoading(true);
    try {
      const result = await adminProductService.bulkSetActive([...selectedIds], true);
      toast.success(`${result.updatedCount ?? 0} produit(s) activé(s)`);
      clearSelection();
      fetchProducts(true);
    } catch {
      toast.error("Échec de l'activation groupée");
    } finally {
      setBulkLoading(false);
    }
  };

  const handleBulkArchive = async () => {
    if (selectedCount === 0) return;
    setBulkLoading(true);
    try {
      const result = await adminProductService.bulkSetActive([...selectedIds], false);
      toast.success(`${result.updatedCount ?? 0} produit(s) archivé(s)`);
      clearSelection();
      fetchProducts(true);
    } catch {
      toast.error("Échec de l'archivage groupé");
    } finally {
      setBulkLoading(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedCount === 0) return;
    const warn = sheetMayResurrect
      ? `Supprimer ${selectedCount} produit(s) ? La synchro Google Sheets est active — ils pourraient réapparaître s'ils restent dans le classeur.`
      : `Supprimer définitivement ${selectedCount} produit(s) ?`;
    if (!window.confirm(warn)) return;
    setBulkLoading(true);
    try {
      const result = await adminProductService.bulkDeleteProducts([...selectedIds]);
      toast.success(`${result.deletedCount ?? 0} produit(s) supprimé(s)`);
      if (sheetMayResurrect) {
        toast.warn("Synchro Sheets active — retirez les lignes du classeur ou désactivez la synchro.");
      }
      clearSelection();
      fetchProducts();
    } catch {
      toast.error("Échec de la suppression groupée");
    } finally {
      setBulkLoading(false);
    }
  };

  const sheetMayResurrect = sheetRisk.hasSheet && sheetRisk.syncEnabled;

  const handleDelete = async (id) => {
    const warn = sheetMayResurrect
      ? "Attention : la synchro Google Sheets est active. Ce produit risque de réapparaître sous ~1 min s'il est encore dans le classeur. Continuer ?"
      : "Êtes-vous sûr de vouloir supprimer ce produit ?";
    if (window.confirm(warn)) {
      try {
        await adminProductService.deleteProduct(id);
        toast.success("Produit supprimé définitivement");
        if (sheetMayResurrect) {
          toast.warn("Synchro Sheets active — retirez la ligne du classeur ou désactivez la synchro dans Paramètres.");
        }
        setProducts((prev) => prev.filter((p) => p.id !== id));
        fetchProducts();
      } catch (error) {
        toast.error("Erreur lors de la suppression");
      }
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    // Le debounce gère déjà la requête — rien à faire ici
  };

  const handleExportCsv = async () => {
    setExportLoading(true);
    try {
      await adminProductService.exportCatalogCsv();
      toast.success("Export CSV téléchargé");
    } catch (e) {
      toast.error("Échec export CSV");
    } finally {
      setExportLoading(false);
    }
  };

  const handleClearAll = async () => {
    if (clearConfirmText !== "VIDER") return;
    setClearLoading(true);
    try {
      const result = await adminProductService.deleteAllProducts();
      toast.success(`Catalogue vidé — ${result.deletedCount} produit(s) supprimé(s)`);
      if (result.sheetSyncDisabled) {
        toast.info("Synchro Google Sheets automatique désactivée pour cette boutique.");
        setSheetRisk((prev) => ({ ...prev, syncEnabled: false }));
      }
      setIsClearModalOpen(false);
      setClearConfirmText("");
      fetchProducts();
      fetchSheetRisk();
    } catch (error) {
      toast.error("Erreur lors de la suppression du catalogue");
    } finally {
      setClearLoading(false);
    }
  };

  return (
    <div className="p-2 sm:p-4">
      <div className="flex flex-col gap-3 mb-4 sm:mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-gray-800 dark:text-white">
              Gestion des Produits
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Gérez votre catalogue</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => { setIsClearModalOpen(true); setClearConfirmText(""); }}
              className="flex items-center gap-2 bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-900/20 dark:hover:bg-red-900/40 dark:text-red-400 text-xs sm:text-sm py-2 px-3 rounded-lg font-semibold border border-red-200 dark:border-red-800"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Vider</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exportLoading}
              className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:hover:bg-emerald-900/50 dark:text-emerald-200 text-xs sm:text-sm py-2 px-3 rounded-lg border border-emerald-200 dark:border-emerald-800 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">{exportLoading ? "…" : "Export CSV"}</span>
            </button>
            <button
              onClick={() => setIsImportModalOpen(true)}
              className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs sm:text-sm py-2 px-3 rounded-lg"
            >
              <Upload className="h-4 w-4" />
              <span className="hidden sm:inline">Importer</span>
            </button>
            <Link
              to={`${staffBase}/products/new`}
              className="flex items-center gap-2 bg-primary hover:bg-primary-dark text-secondary text-xs sm:text-sm py-2 px-3 rounded-lg font-bold"
            >
              <Plus className="h-4 w-4" />
              <span>Nouveau</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white dark:bg-[#242021] p-3 rounded-lg border border-gray-100 dark:border-white/10 mb-4">
        <form onSubmit={handleSearch} className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Rechercher..."
            className="w-full pl-9 pr-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-[#1c191a] dark:text-white rounded-lg text-sm"
            value={search}
            onChange={handleSearchChange}
          />
        </form>
      </div>

      {draftCount > 0 && (
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
          <span>
            <strong>{draftCount}</strong> brouillon(s) non publié(s) (photos en attente).
          </span>
          <Link
            to={`${staffBase}/products/new`}
            className="font-bold text-primary hover:underline shrink-0"
          >
            Reprendre →
          </Link>
        </div>
      )}

      {/* Mobile Card View */}
      <div className="lg:hidden space-y-3">
        {loading ? (
          [...Array(3)].map((_, i) => (
            <div key={i} className="bg-white dark:bg-[#242021] rounded-lg p-4 animate-pulse">
              <div className="flex gap-3">
                <div className="h-16 w-16 bg-gray-200 dark:bg-gray-700 rounded-lg"></div>
                <div className="flex-1">
                  <div className="h-4 w-32 bg-gray-200 dark:bg-gray-700 rounded mb-2"></div>
                  <div className="h-3 w-20 bg-gray-200 dark:bg-gray-700 rounded"></div>
                </div>
              </div>
            </div>
          ))
        ) : products.length === 0 ? (
          <div className="text-center py-8 text-gray-500">Aucun produit trouvé.</div>
        ) : (
          products.map((product) => (
            <div
              key={product.id}
              className={`bg-white dark:bg-[#242021] rounded-lg shadow-sm border p-3 ${
                selectedIds.has(product.id)
                  ? "border-primary ring-1 ring-primary/30"
                  : "border-gray-100 dark:border-white/10"
              }`}
            >
              <div className="flex gap-3">
                <label className="flex items-start pt-1 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(product.id)}
                    onChange={() => toggleSelect(product.id)}
                    className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                </label>
                <div className="h-16 w-16 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden bg-white dark:bg-[#1c191a] shrink-0">
                  <img src={product.mainImage || "/placeholder.png"} alt={product.name} className="h-full w-full object-contain" loading="lazy" decoding="async" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-gray-900 dark:text-white text-sm truncate">{product.name}</div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">{product.categoryName}</div>
                  <div className="flex justify-between items-center mt-2">
                    <span className="font-bold text-primary dark:text-primary-400">{product.price.toLocaleString()} FCA</span>
                    <div className="flex gap-1">
                      <button onClick={() => navigate(`${staffBase}/products/edit/${product.id}`)} className="p-1.5 text-blue-500 hover:bg-blue-50 rounded">
                        <Edit className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleDelete(product.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden lg:block bg-white dark:bg-[#242021] rounded-xl shadow-sm border border-gray-100 dark:border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-gray-50 dark:bg-[#1c191a] border-b border-gray-200 dark:border-white/10">
              <tr>
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someOnPageSelected && !allOnPageSelected;
                    }}
                    onChange={toggleSelectAllOnPage}
                    className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                    aria-label="Tout sélectionner sur cette page"
                  />
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Image</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Nom</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase hidden md:table-cell">Catégorie</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Prix</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase hidden sm:table-cell">Stock</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase hidden sm:table-cell">Statut</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {products.map((product) => (
                <tr
                  key={product.id}
                  className={`hover:bg-gray-50 dark:hover:bg-white/5 ${
                    selectedIds.has(product.id) ? "bg-primary/5 dark:bg-primary/10" : ""
                  }`}
                >
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(product.id)}
                      onChange={() => toggleSelect(product.id)}
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      aria-label={`Sélectionner ${product.name}`}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-10 w-10 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden bg-white p-1">
                      <img src={product.mainImage || "/placeholder.png"} alt={product.name} className="h-full w-full object-contain" loading="lazy" decoding="async" />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-900 dark:text-white text-sm">{product.name}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300 hidden md:table-cell text-sm">{product.categoryName}</td>
                  <td className="px-4 py-3 font-bold text-primary dark:text-primary-400 text-sm">{product.price.toLocaleString()} FCA</td>
                  <td className="px-4 py-3 text-sm hidden sm:table-cell">
                    {product.stock > 0 ? <span className="text-green-600 font-bold">{product.stock}</span> : <span className="text-red-500 font-bold">Rupture</span>}
                  </td>
                  <td className="px-4 py-3 text-sm hidden sm:table-cell">
                    {product.active ? (
                      <span className="text-green-600 flex items-center gap-1">
                        <CheckCircle className="h-3 w-3" /> Actif
                      </span>
                    ) : (
                      <span className="text-gray-400 flex items-center gap-1">
                        <XCircle className="h-3 w-3" /> Archivé
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <button onClick={() => navigate(`${staffBase}/products/edit/${product.id}`)} className="p-2 text-gray-500 hover:text-blue-600 rounded-lg"><Edit className="h-4 w-4" /></button>
                      <button onClick={() => handleDelete(product.id)} className="p-2 text-gray-500 hover:text-red-600 rounded-lg"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {products.length > 0 && (
        <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-4 bg-white dark:bg-[#242021] p-3 rounded-lg border border-gray-100 dark:border-white/10 ${selectedCount > 0 ? "mb-24" : ""}`}>
          <span className="text-xs sm:text-sm text-gray-500">Page {page + 1} sur {totalPages > 0 ? totalPages : 1}</span>
          <div className="flex gap-2 self-end sm:self-auto">
            <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="px-3 py-1.5 border rounded-lg text-xs hover:bg-gray-50 disabled:opacity-50">Précédent</button>
            <button onClick={() => setPage((p) => p + 1)} disabled={page >= totalPages - 1} className="px-3 py-1.5 border rounded-lg text-xs hover:bg-gray-50 disabled:opacity-50">Suivant</button>
          </div>
        </div>
      )}

      <ImportProductModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => fetchProducts()}
      />

      <BulkActionBar
        count={selectedCount}
        busy={bulkLoading}
        onActivate={handleBulkActivate}
        onArchive={handleBulkArchive}
        onDelete={handleBulkDelete}
        onClear={clearSelection}
      />

      {/* Modal confirmation — Vider le catalogue */}
      {isClearModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-[#242021] rounded-2xl shadow-2xl w-full max-w-md p-6 border border-red-200 dark:border-red-800">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-red-100 dark:bg-red-900/30 rounded-full">
                <AlertTriangle className="h-6 w-6 text-red-600 dark:text-red-400" />
              </div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Vider le catalogue</h2>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
              Cette action supprimera <strong className="text-red-600">définitivement</strong> tous les produits ainsi que les lignes de commande associées. Elle est <strong>irréversible</strong>.
            </p>
            {sheetMayResurrect && (
              <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 p-3 text-sm text-amber-900 dark:text-amber-100">
                Un Google Sheet est lié et la synchro auto est active. Le vidage <strong>coupera la synchro automatique</strong> pour que les produits ne réapparaissent pas. Vous pourrez la réactiver dans Paramètres.
              </div>
            )}
            {sheetRisk.hasSheet && !sheetRisk.syncEnabled && (
              <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 dark:bg-white/5 dark:border-white/10 p-3 text-sm text-gray-600 dark:text-gray-300">
                Un Google Sheet est encore lié (synchro auto déjà off). Un import manuel depuis Paramètres / Importer pourrait recréer le catalogue.
              </div>
            )}
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Tapez <strong className="text-red-600 font-mono">VIDER</strong> pour confirmer :
            </p>
            <input
              type="text"
              value={clearConfirmText}
              onChange={(e) => setClearConfirmText(e.target.value)}
              placeholder="VIDER"
              className="w-full px-4 py-2 border border-gray-300 dark:border-white/20 rounded-lg mb-4 text-sm bg-white dark:bg-[#1c191a] dark:text-white focus:ring-2 focus:ring-red-500 outline-none"
              autoFocus
            />
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => { setIsClearModalOpen(false); setClearConfirmText(""); }}
                className="px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5"
              >
                Annuler
              </button>
              <button
                onClick={handleClearAll}
                disabled={clearConfirmText !== "VIDER" || clearLoading}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {clearLoading && <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />}
                Supprimer tout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminProductList;
