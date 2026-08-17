import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Copy, ExternalLink, RefreshCw } from "lucide-react";
import {
  getMirrorSheetStatus,
  createMirrorSheet,
  bindMirrorSheet,
  setMirrorSheetEnabled,
  pushMirrorSheetAll,
  getMirrorSheetAppsScript,
} from "../../services/api";

const inputCls =
  "w-full p-2 border border-gray-300 dark:border-white/10 rounded bg-white dark:bg-[#1c191a] text-gray-900 dark:text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-colors";
const labelCls = "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1";
const sectionTitleCls =
  "text-lg font-semibold text-gray-800 dark:text-white border-b border-gray-200 dark:border-white/10 pb-2";

/**
 * Configuration miroir Sheet — réservée au super administrateur (par boutique).
 */
export default function MirrorSheetAdminPanel({ storeId }) {
  const [mirrorStatus, setMirrorStatus] = useState(null);
  const [mirrorLoading, setMirrorLoading] = useState(false);
  const [mirrorBindUrl, setMirrorBindUrl] = useState("");
  const [mirrorScript, setMirrorScript] = useState("");

  const fetchMirrorStatus = useCallback(async () => {
    if (storeId == null) return;
    setMirrorLoading(true);
    try {
      const res = await getMirrorSheetStatus(storeId);
      const data = res.data || null;
      setMirrorStatus(data);
      setMirrorBindUrl(data?.mirror_sheet_id || "");
      setMirrorScript("");
    } catch (e) {
      console.error(e);
      setMirrorStatus(null);
      setMirrorBindUrl("");
      setMirrorScript("");
    } finally {
      setMirrorLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    // Réinitialiser immédiatement pour ne pas afficher les données de la boutique précédente
    setMirrorStatus(null);
    setMirrorBindUrl("");
    setMirrorScript("");
    if (storeId != null) {
      fetchMirrorStatus();
    }
  }, [storeId, fetchMirrorStatus]);

  if (storeId == null) {
    return (
      <p className="text-sm text-gray-500">Sélectionnez une boutique pour configurer le miroir Sheet.</p>
    );
  }

  return (
    <div className="space-y-4">
      <ol className="text-xs text-gray-600 dark:text-gray-400 list-decimal ml-4 space-y-1 leading-relaxed">
        <li>Créez un classeur automatiquement, ou liez un classeur existant (distinct de l&apos;import legacy).</li>
        <li>Partagez-le en <strong>Éditeur</strong> avec le compte de service Google ci-dessous.</li>
        <li>Installez le script Apps Script + déclencheur <strong>onEdit</strong>.</li>
        <li>Supprimer une ligne du sheet ne supprime pas le produit en boutique.</li>
      </ol>

      {mirrorStatus?.serviceAccountEmail ? (
        <div className="rounded-lg border border-sky-300 dark:border-sky-700 bg-white/80 dark:bg-[#1c191a]/60 px-3 py-3">
          <p className="text-xs font-medium text-sky-900 dark:text-sky-100">
            Compte de service Google — <strong>Éditeur</strong> sur le Sheet :
          </p>
          <div className="mt-2 flex items-start gap-2">
            <code className="flex-1 text-xs sm:text-sm font-mono text-sky-950 dark:text-sky-50 break-all select-all">
              {mirrorStatus.serviceAccountEmail}
            </code>
            <button
              type="button"
              title="Copier l’email"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(mirrorStatus.serviceAccountEmail);
                  toast.success("Email copié");
                } catch {
                  toast.error("Copie impossible");
                }
              }}
              className="shrink-0 p-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-3 text-xs text-amber-900 dark:text-amber-100">
          Email du compte de service introuvable — vérifiez <code className="font-mono">credentials.json</code> côté
          serveur.
        </div>
      )}

      {mirrorLoading ? (
        <p className="text-sm text-gray-500">Chargement du miroir pour cette boutique…</p>
      ) : mirrorStatus?.sheetUrl ? (
        <p className="text-sm">
          <a
            href={mirrorStatus.sheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-bold text-sky-700 dark:text-sky-300 hover:underline"
          >
            Ouvrir le catalogue miroir <ExternalLink className="w-4 h-4" />
          </a>
          {mirrorStatus.mirror_sheet_last_sync ? (
            <span className="ml-2 text-xs text-gray-500">
              Dernière sync : {mirrorStatus.mirror_sheet_last_sync}
            </span>
          ) : null}
        </p>
      ) : (
        <p className="text-sm text-amber-700 dark:text-amber-300">Aucun miroir configuré pour cette boutique.</p>
      )}

      <label className={`${labelCls} flex items-center gap-2 cursor-pointer`}>
        <input
          type="checkbox"
          className="rounded border-gray-300 dark:border-white/20"
          checked={mirrorStatus?.mirror_sheet_sync_enabled !== "false"}
          disabled={!mirrorStatus?.mirror_sheet_id || mirrorLoading}
          onChange={async (e) => {
            setMirrorLoading(true);
            try {
              const res = await setMirrorSheetEnabled(e.target.checked, storeId);
              setMirrorStatus(res.data);
              toast.success(e.target.checked ? "Miroir activé" : "Miroir désactivé");
            } catch {
              toast.error("Impossible de changer l’état du miroir");
            } finally {
              setMirrorLoading(false);
            }
          }}
        />
        Synchronisation miroir activée
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={mirrorLoading}
          onClick={async () => {
            setMirrorLoading(true);
            try {
              const res = await createMirrorSheet(storeId);
              setMirrorStatus(res.data);
              if (res.data?.mirror_sheet_id) setMirrorBindUrl(res.data.mirror_sheet_id);
              toast.success("Classeur miroir créé");
            } catch (err) {
              toast.error(err?.response?.data?.error || "Création impossible (credentials Google ?)");
            } finally {
              setMirrorLoading(false);
            }
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-bold text-sm bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50"
        >
          Créer un sheet automatiquement
        </button>
        <button
          type="button"
          disabled={mirrorLoading || !mirrorStatus?.mirror_sheet_id}
          onClick={async () => {
            setMirrorLoading(true);
            try {
              const res = await pushMirrorSheetAll(storeId);
              setMirrorStatus(res.data?.status || res.data);
              toast.success("Catalogue poussé vers le sheet");
            } catch (err) {
              toast.error(err?.response?.data?.error || "Push échoué");
            } finally {
              setMirrorLoading(false);
            }
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-bold text-sm border border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${mirrorLoading ? "animate-spin" : ""}`} />
          Pousser tout le catalogue
        </button>
      </div>

      <div>
        <label className={labelCls}>Coller l’ID ou l’URL d’un classeur existant</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={mirrorBindUrl}
            onChange={(e) => setMirrorBindUrl(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/…"
            className={`${inputCls} font-mono text-sm flex-1`}
          />
          <button
            type="button"
            disabled={mirrorLoading || !mirrorBindUrl.trim()}
            onClick={async () => {
              setMirrorLoading(true);
              try {
                const res = await bindMirrorSheet(mirrorBindUrl.trim(), storeId);
                setMirrorStatus(res.data);
                toast.success("Classeur lié au miroir");
              } catch (err) {
                toast.error(err?.response?.data?.error || "Liaison impossible");
              } finally {
                setMirrorLoading(false);
              }
            }}
            className="px-4 py-2.5 rounded-lg font-bold text-sm bg-white dark:bg-[#1c191a] border border-sky-300 dark:border-sky-700 disabled:opacity-50"
          >
            Lier
          </button>
        </div>
      </div>

      <div className="pt-2 border-t border-sky-200/60 dark:border-sky-900/30 space-y-2">
        <button
          type="button"
          disabled={mirrorLoading || !mirrorStatus?.mirror_sheet_id}
          onClick={async () => {
            setMirrorLoading(true);
            try {
              const res = await getMirrorSheetAppsScript(storeId);
              setMirrorScript(res.data?.script || "");
              toast.success("Script Apps Script généré");
            } catch {
              toast.error("Impossible de générer le script");
            } finally {
              setMirrorLoading(false);
            }
          }}
          className="inline-flex items-center gap-2 text-sm font-bold text-sky-700 dark:text-sky-300 hover:underline disabled:opacity-50"
        >
          Afficher le script Apps Script
        </button>
        {mirrorScript ? (
          <div className="relative">
            <textarea readOnly rows={10} value={mirrorScript} className={`${inputCls} font-mono text-[11px]`} />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(mirrorScript);
                  toast.success("Script copié");
                } catch {
                  toast.error("Copie impossible");
                }
              }}
              className="absolute top-2 right-2 p-2 rounded bg-sky-600 text-white"
              title="Copier"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
