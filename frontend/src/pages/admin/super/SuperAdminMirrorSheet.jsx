import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Table2 } from "lucide-react";
import { listStores } from "../../../services/adminSupervisionService";
import MirrorSheetAdminPanel from "../../../components/admin/MirrorSheetAdminPanel";

const inputCls =
  "w-full p-2 border border-gray-300 dark:border-white/10 rounded bg-white dark:bg-[#1c191a] text-gray-900 dark:text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-colors";
const labelCls = "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1";

export default function SuperAdminMirrorSheet() {
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [loading, setLoading] = useState(true);

  const loadStores = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listStores();
      const arr = Array.isArray(list) ? list : [];
      setStores(arr);
      setSelectedStoreId((prev) => prev || (arr[0] ? String(arr[0].id) : ""));
    } catch {
      toast.error("Impossible de charger les boutiques.");
      setStores([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStores();
  }, [loadStores]);

  const selectedStore = stores.find((s) => String(s.id) === String(selectedStoreId));

  if (loading) {
    return <div className="p-4 sm:p-8 text-gray-600 dark:text-gray-300">Chargement…</div>;
  }

  return (
    <div className="p-2 sm:p-4 max-w-4xl">
      <div className="mb-6">
        <h1 className="text-lg sm:text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
          <Table2 className="w-7 h-7 text-sky-600 dark:text-sky-300 shrink-0" />
          Miroir Google Sheets (temps réel)
        </h1>
        <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
          Configuration technique du catalogue miroir par boutique. Les managers accèdent uniquement au lien
          de leur classeur depuis leurs paramètres boutique.
        </p>
      </div>

      <div className="bg-white dark:bg-[#242021] rounded-lg shadow-md p-4 sm:p-6 space-y-5">
        <div>
          <label className={labelCls}>Boutique</label>
          <select
            value={selectedStoreId}
            onChange={(e) => setSelectedStoreId(e.target.value)}
            className={inputCls}
          >
            {stores.length === 0 ? (
              <option value="">Aucune boutique</option>
            ) : (
              stores.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name} ({s.code})
                </option>
              ))
            )}
          </select>
          {selectedStore ? (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              ID boutique : <code className="font-mono">{selectedStore.id}</code>
              {selectedStore.code ? (
                <>
                  {" "}
                  · vitrine <code className="font-mono">/{selectedStore.code}</code>
                </>
              ) : null}
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-sky-200/80 dark:border-sky-900/40 bg-sky-50/40 dark:bg-sky-950/20 p-4 sm:p-6">
          <MirrorSheetAdminPanel
            key={selectedStoreId || "none"}
            storeId={selectedStoreId ? Number(selectedStoreId) : null}
          />
        </div>
      </div>
    </div>
  );
}
