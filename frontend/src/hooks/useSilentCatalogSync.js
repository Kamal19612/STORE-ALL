import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import productService from "../services/productService";
import { useSseEvent } from "./useNotifications";

const POLL_MS = 4000;
const DEBOUNCE_MS = 250;

function emitCatalogChanged(detail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("catalog:changed", { detail: detail || {} }));
}

/**
 * Rafraîchit le catalogue affiché sans recharger la page :
 * poll de la révision BD + événement SSE staff {@code catalog_changed}.
 */
export function useSilentCatalogSync() {
  const queryClient = useQueryClient();
  const revisionRef = useRef(null);
  const debounceRef = useRef(null);

  const refreshSilently = (detail) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: ["storefrontCatalog"] });
      emitCatalogChanged(detail);
    }, DEBOUNCE_MS);
  };

  useSseEvent("catalog_changed", (detail) => {
    refreshSilently(detail);
  });

  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      if (document.hidden) return;
      try {
        const data = await productService.getCatalogSync();
        if (cancelled) return;
        const next = Number(data?.revision ?? 0);
        if (revisionRef.current == null) {
          revisionRef.current = next;
          return;
        }
        if (next !== revisionRef.current) {
          revisionRef.current = next;
          refreshSilently({ revision: next, storeId: data?.storeId });
        }
      } catch {
        // ignore : onglet / réseau
      }
    };

    poll();
    const interval = setInterval(poll, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) poll();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearInterval(interval);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [queryClient]);
}

export function useCatalogChanged(callback) {
  const stable = useRef(callback);
  useEffect(() => {
    stable.current = callback;
  }, [callback]);

  useEffect(() => {
    const handler = (e) => stable.current?.(e.detail);
    window.addEventListener("catalog:changed", handler);
    return () => window.removeEventListener("catalog:changed", handler);
  }, []);
}
