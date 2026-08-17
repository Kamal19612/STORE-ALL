import { Link, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import useAuthStore from "../../../store/authStore";
import { useStaffBasePath } from "../../../hooks/useStaffBasePath";
import AdminProductBatchNew from "./AdminProductBatchNew";

/**
 * Entrée « Nouveau produit » : flux batch photos par défaut.
 */
export default function AdminProductNewPage() {
  const staffBase = useStaffBasePath();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const managerStoreId = location.state?.managerStoreId ?? user?.storeId;

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-6">
      <div className="flex items-center gap-3 sm:gap-4 mb-5 sm:mb-8">
        <Link
          to={`${staffBase}/products`}
          className="p-2 bg-white dark:bg-[#242021] rounded-full border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors shrink-0"
        >
          <ArrowLeft className="h-5 w-5 text-gray-500 dark:text-gray-400" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-white">
            Nouveau produit
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Upload photos → brouillons → compléter → enregistrer
          </p>
        </div>
      </div>

      <AdminProductBatchNew managerStoreId={managerStoreId} />
    </div>
  );
}
