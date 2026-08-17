import { CheckCircle, XCircle, Trash2, X } from "lucide-react";

/**
 * Barre d'actions groupées affichée lorsqu'au moins un élément est sélectionné.
 */
export default function BulkActionBar({
  count,
  busy = false,
  onActivate,
  onArchive,
  onDelete,
  onClear,
}) {
  if (count <= 0) return null;

  return (
    <div className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-primary/30 bg-white/95 dark:bg-[#242021]/95 backdrop-blur-md shadow-xl px-4 py-3">
        <div className="flex items-center justify-between sm:justify-start gap-3 flex-1 min-w-0">
          <span className="text-sm font-semibold text-gray-800 dark:text-white whitespace-nowrap">
            {count} sélectionné{count > 1 ? "s" : ""}
          </span>
          <button
            type="button"
            onClick={onClear}
            disabled={busy}
            className="sm:hidden p-1.5 text-gray-500 hover:text-gray-800 dark:hover:text-white rounded-lg"
            aria-label="Annuler la sélection"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onActivate}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-green-50 hover:bg-green-100 text-green-700 dark:bg-green-900/30 dark:hover:bg-green-900/50 dark:text-green-300 border border-green-200 dark:border-green-800 disabled:opacity-50"
          >
            <CheckCircle className="h-4 w-4" />
            Activer
          </button>
          <button
            type="button"
            onClick={onArchive}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 dark:bg-white/10 dark:hover:bg-white/15 dark:text-gray-200 border border-gray-200 dark:border-white/10 disabled:opacity-50"
          >
            <XCircle className="h-4 w-4" />
            Archiver
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-red-50 hover:bg-red-100 text-red-700 dark:bg-red-900/30 dark:hover:bg-red-900/50 dark:text-red-300 border border-red-200 dark:border-red-800 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Supprimer
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={busy}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}
