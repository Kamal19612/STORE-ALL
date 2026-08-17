import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Copy, ExternalLink } from "lucide-react";
import { getMirrorSheetStatus } from "../../services/api";

const sectionTitleCls =
  "text-lg font-semibold text-gray-800 dark:text-white border-b border-gray-200 dark:border-white/10 pb-2";

/**
 * Vue manager : lien vers le catalogue miroir (lecture seule).
 */
export default function MirrorSheetManagerLink({ storeId }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (storeId == null) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await getMirrorSheetStatus(storeId);
        if (!cancelled) setStatus(res.data || null);
      } catch {
        if (!cancelled) setStatus(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  return (
    <div className="mt-6 rounded-xl border border-sky-200/80 dark:border-sky-900/40 bg-sky-50/40 dark:bg-sky-950/20 p-4 sm:p-6 space-y-3">
      <h2 className={sectionTitleCls}>Catalogue Google Sheets (miroir)</h2>
      <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
        Modifiez vos produits dans ce classeur (onglet <strong>Miroir</strong>). La configuration technique
        est gérée par l&apos;administrateur plateforme.
      </p>

      {loading ? (
        <p className="text-sm text-gray-500">Chargement…</p>
      ) : status?.sheetUrl ? (
        <div className="rounded-lg border border-sky-300 dark:border-sky-700 bg-white/80 dark:bg-[#1c191a]/60 px-3 py-3 space-y-2">
          <a
            href={status.sheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-bold text-sky-700 dark:text-sky-300 hover:underline break-all"
          >
            Ouvrir mon catalogue Sheet
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>
          <div className="flex items-start gap-2">
            <code className="flex-1 text-xs font-mono text-gray-700 dark:text-gray-200 break-all select-all">
              {status.sheetUrl}
            </code>
            <button
              type="button"
              title="Copier l’URL"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(status.sheetUrl);
                  toast.success("URL copiée");
                } catch {
                  toast.error("Copie impossible");
                }
              }}
              className="shrink-0 p-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          {status.mirror_sheet_last_sync ? (
            <p className="text-xs text-gray-500">Dernière sync : {status.mirror_sheet_last_sync}</p>
          ) : null}
          {status.enabled === "false" ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Synchronisation miroir désactivée — contactez l&apos;administrateur.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-amber-700 dark:text-amber-300">
          Aucun catalogue miroir n&apos;est encore configuré pour votre boutique. Contactez l&apos;administrateur
          plateforme.
        </p>
      )}
    </div>
  );
}
