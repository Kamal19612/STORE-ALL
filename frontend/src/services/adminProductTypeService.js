import api from "./api";
import { getManagerApiPrefix } from "./managerApiContext";

export function listProductTypes() {
  return api.get("/super/product-types").then((r) => r.data);
}

export function getProductType(id) {
  return api.get(`/super/product-types/${id}`).then((r) => r.data);
}

export function createProductType(payload, templatePdfFile) {
  if (templatePdfFile) {
    const fd = new FormData();
    fd.append("type", new Blob([JSON.stringify(payload)], { type: "application/json" }));
    fd.append("templatePdf", templatePdfFile);
    return api.post("/super/product-types", fd).then((r) => r.data);
  }
  return api.post("/super/product-types", payload).then((r) => r.data);
}

export function updateProductType(id, payload, templatePdfFile) {
  if (templatePdfFile || payload.removeTemplatePdf) {
    const fd = new FormData();
    fd.append("type", new Blob([JSON.stringify(payload)], { type: "application/json" }));
    if (templatePdfFile) {
      fd.append("templatePdf", templatePdfFile);
    }
    return api.put(`/super/product-types/${id}`, fd).then((r) => r.data);
  }
  return api.put(`/super/product-types/${id}`, payload).then((r) => r.data);
}

export function deleteProductType(id) {
  return api.delete(`/super/product-types/${id}`).then(() => undefined);
}

export function listStoreProductTypes(storeId) {
  return api.get(`/super/product-types/by-store/${storeId}`).then((r) => r.data);
}

export function assignStoreProductTypes(storeId, productTypeIds) {
  return api
    .put(`/super/product-types/by-store/${storeId}`, { productTypeIds })
    .then((r) => r.data);
}

export function listManagerProductTypes(managerStoreId) {
  const prefix = getManagerApiPrefix(managerStoreId);
  return api.get(`${prefix}/product-types`).then((r) => r.data);
}
