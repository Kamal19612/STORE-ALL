import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { PackageSearch, Search } from "lucide-react";
import axios from "axios";
import { toast } from "react-toastify";
import { withShopPrefix } from "../../services/storefrontShopApiPrefix";
import { getExplicitStoreCode } from "../../services/store/storeContext";

const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
});

publicApi.interceptors.request.use((config) => {
  if (typeof config.url === "string" && config.url.startsWith("/")) {
    config.url = withShopPrefix(config.url);
  }
  config.headers = config.headers ?? {};
  const headerStore = getExplicitStoreCode();
  if (headerStore) {
    config.headers["X-Store-Code"] = headerStore;
  }
  return config;
});

const STATUS_LABELS = {
  PENDING: "En attente",
  CONFIRMED: "Confirmée",
  SHIPPED: "En livraison",
  DELIVERED: "Livrée / Récupérée",
  REJECTED: "Refusée",
  CANCELLED: "Annulée",
};

const OrderTrack = () => {
  const { storeCode } = useParams();
  const shopHome = `/${String(storeCode || "spirit").trim().toLowerCase()}`;
  const [orderNumber, setOrderNumber] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!orderNumber.trim() || !code.trim()) {
      toast.warning("Numéro de commande et code requis");
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const { data } = await publicApi.get(
        `/public/orders/${encodeURIComponent(orderNumber.trim())}/track`,
        { params: { code: code.trim() } },
      );
      setResult(data);
    } catch (err) {
      toast.error(
        err.response?.data?.error ||
          err.response?.data?.message ||
          "Commande introuvable ou code incorrect",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-2xl bg-gray-900 text-white flex items-center justify-center">
          <PackageSearch className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Suivi commande</h1>
          <p className="text-sm text-gray-500">
            Numéro + code reçu par WhatsApp
          </p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 bg-white border border-gray-100 rounded-3xl p-5 shadow-sm">
        <div>
          <label className="text-xs font-bold uppercase tracking-wider text-gray-400">
            N° commande
          </label>
          <input
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="ORD-…"
            className="mt-1 w-full border border-gray-200 rounded-xl px-4 py-3 font-mono"
          />
        </div>
        <div>
          <label className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Code confirmation
          </label>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="4 chiffres"
            maxLength={10}
            className="mt-1 w-full border border-gray-200 rounded-xl px-4 py-3 font-mono text-center text-lg"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-gray-900 text-white py-3.5 rounded-2xl font-bold flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Search className="h-4 w-4" />
          {loading ? "Recherche…" : "Voir le statut"}
        </button>
      </form>

      {result && (
        <div className="mt-6 bg-white border border-gray-100 rounded-3xl p-5 shadow-sm space-y-3">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase">Commande</p>
              <p className="font-mono font-bold text-lg">{result.orderNumber}</p>
            </div>
            <span className="text-xs font-black uppercase tracking-wider bg-gray-900 text-white px-2.5 py-1 rounded-lg">
              {STATUS_LABELS[result.status] || result.status}
            </span>
          </div>
          <dl className="text-sm space-y-2 text-gray-600">
            <div className="flex justify-between gap-4">
              <dt>Boutique</dt>
              <dd className="font-medium text-gray-900">{result.storeName || result.storeCode}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Mode</dt>
              <dd className="font-medium text-gray-900">
                {result.fulfillmentType === "PICKUP" ? "Retrait" : "Livraison"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Paiement</dt>
              <dd className="font-medium text-gray-900">
                {result.paymentMethod} · {result.paymentStatus}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Total</dt>
              <dd className="font-bold text-gray-900">
                {Number(result.total || 0).toLocaleString()} FCFA
              </dd>
            </div>
          </dl>
        </div>
      )}

      <p className="mt-6 text-center text-sm">
        <Link to={shopHome} className="text-primary font-semibold hover:underline">
          Retour boutique
        </Link>
      </p>
    </div>
  );
};

export default OrderTrack;
