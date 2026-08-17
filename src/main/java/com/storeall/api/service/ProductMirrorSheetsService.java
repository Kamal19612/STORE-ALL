package com.storeall.api.service;

import java.io.IOException;
import java.math.BigDecimal;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.google.api.services.sheets.v4.model.BatchUpdateSpreadsheetRequest;
import com.google.api.services.sheets.v4.model.DeleteDimensionRequest;
import com.google.api.services.sheets.v4.model.DimensionRange;
import com.google.api.services.sheets.v4.model.Request;
import com.google.api.services.sheets.v4.model.Spreadsheet;
import com.storeall.api.dto.ProductRequest;
import com.storeall.api.entity.AppSetting;
import com.storeall.api.entity.Product;
import com.storeall.api.entity.Store;
import com.storeall.api.repository.AppSettingRepository;
import com.storeall.api.repository.ProductRepository;
import com.storeall.api.repository.StoreRepository;
import com.storeall.api.tenant.StoreContext;
import com.storeall.api.util.ExternalIdNormalizer;
import com.storeall.api.util.PublicSiteUrlResolver;

import lombok.extern.slf4j.Slf4j;

/**
 * Miroir Google Sheets temps réel (DB ↔ Sheet), distinct de l'import legacy {@link GoogleSheetsService}.
 * <ul>
 *   <li>Push immédiat après mutations produit (app / CSV)</li>
 *   <li>Webhook Apps Script onEdit → create/update</li>
 *   <li>Suppression d'une ligne sheet : ignorée (réapparition au prochain push)</li>
 * </ul>
 */
@Service
@Slf4j
public class ProductMirrorSheetsService {

    public static final String SETTING_SHEET_ID = "mirror_sheet_id";
    public static final String SETTING_SYNC_ENABLED = "mirror_sheet_sync_enabled";
    public static final String SETTING_WEBHOOK_SECRET = "mirror_sheet_webhook_secret";
    public static final String SETTING_TAB = "mirror_sheet_tab";
    public static final String SETTING_LAST_SYNC = "mirror_sheet_last_sync";
    public static final String DEFAULT_TAB = "Miroir";

    public static final List<String> HEADER = List.of(
            "ExternalId",
            "Nom",
            "Slug",
            "Categorie",
            "Prix",
            "Stock",
            "ImageURL",
            "ImagesSecondaires",
            "Description",
            "DescriptionCourte",
            "VolumePoids",
            "Actif",
            "VenteAutorisee",
            "TypeCode",
            "TemplatePdfUrl",
            "RequiresPdfForm",
            "UpdatedAt");

    private static final DateTimeFormatter ISO_UTC =
            DateTimeFormatter.ISO_INSTANT.withZone(ZoneOffset.UTC);
    private static final ThreadLocal<Boolean> INBOUND = ThreadLocal.withInitial(() -> false);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final GoogleSheetsService googleSheetsService;
    private final ProductRepository productRepository;
    private final AppSettingRepository appSettingRepository;
    private final StoreRepository storeRepository;
    private final ProductService productService;
    private final ProductTypeService productTypeService;
    private final PublicSiteUrlResolver publicSiteUrlResolver;

    public ProductMirrorSheetsService(
            @Lazy GoogleSheetsService googleSheetsService,
            ProductRepository productRepository,
            AppSettingRepository appSettingRepository,
            StoreRepository storeRepository,
            @Lazy ProductService productService,
            ProductTypeService productTypeService,
            PublicSiteUrlResolver publicSiteUrlResolver) {
        this.googleSheetsService = googleSheetsService;
        this.productRepository = productRepository;
        this.appSettingRepository = appSettingRepository;
        this.storeRepository = storeRepository;
        this.productService = productService;
        this.productTypeService = productTypeService;
        this.publicSiteUrlResolver = publicSiteUrlResolver;
    }

    public static boolean isInboundMirrorUpdate() {
        return Boolean.TRUE.equals(INBOUND.get());
    }

    @Transactional
    public int backfillMissingExternalIds() {
        List<Product> missing = productRepository.findAllMissingExternalId();
        int n = 0;
        for (Product p : missing) {
            if (p.getId() == null) {
                continue;
            }
            p.setExternalId("P-" + p.getId());
            productRepository.save(p);
            n++;
        }
        if (n > 0) {
            log.info("[mirror-sheet] backfill externalId: {} produit(s)", n);
        }
        return n;
    }

    /** Assigne {@code P-{id}} si absent (après premier save). */
    @Transactional
    public Product ensureExternalId(Product product) {
        if (product == null) {
            return null;
        }
        if (product.getExternalId() != null && !product.getExternalId().isBlank()) {
            return product;
        }
        if (product.getId() == null) {
            return product;
        }
        product.setExternalId("P-" + product.getId());
        return productRepository.save(product);
    }

    public boolean isMirrorEnabled(Long storeId) {
        if (storeId == null) {
            return false;
        }
        String id = getSetting(storeId, SETTING_SHEET_ID).orElse("");
        if (id.isBlank()) {
            return false;
        }
        return !"false".equalsIgnoreCase(getSetting(storeId, SETTING_SYNC_ENABLED).orElse("true"));
    }

    public Optional<String> resolveMirrorSpreadsheetId(Long storeId) {
        return getSetting(storeId, SETTING_SHEET_ID).map(GoogleSheetsService::normalizeSpreadsheetId).filter(s -> !s.isBlank());
    }

    public String resolveTab(Long storeId) {
        return getSetting(storeId, SETTING_TAB).filter(s -> !s.isBlank()).orElse(DEFAULT_TAB);
    }

    public Map<String, String> getMirrorStatus(Long storeId) {
        Map<String, String> m = new LinkedHashMap<>();
        m.put(SETTING_SHEET_ID, getSetting(storeId, SETTING_SHEET_ID).orElse(""));
        m.put(SETTING_SYNC_ENABLED, getSetting(storeId, SETTING_SYNC_ENABLED).orElse("true"));
        m.put(SETTING_TAB, resolveTab(storeId));
        m.put(SETTING_LAST_SYNC, getSetting(storeId, SETTING_LAST_SYNC).orElse(""));
        m.put(SETTING_WEBHOOK_SECRET, getSetting(storeId, SETTING_WEBHOOK_SECRET).orElse(""));
        m.put("enabled", String.valueOf(isMirrorEnabled(storeId)));
        String sheetId = m.get(SETTING_SHEET_ID);
        if (sheetId != null && !sheetId.isBlank()) {
            String norm = GoogleSheetsService.normalizeSpreadsheetId(sheetId);
            m.put("sheetUrl", "https://docs.google.com/spreadsheets/d/" + norm + "/edit");
        }
        return m;
    }

    @Transactional
    public Map<String, String> createMirrorSpreadsheet(Long storeId) throws IOException, GeneralSecurityException {
        Store store = storeRepository.findById(storeId)
                .orElseThrow(() -> new IllegalArgumentException("Boutique introuvable"));
        String title = "Catalogue miroir — " + (store.getName() != null ? store.getName() : store.getCode());
        Spreadsheet created = googleSheetsService.createSpreadsheet(title, DEFAULT_TAB);
        String spreadsheetId = created.getSpreadsheetId();
        ensureWebhookSecret(storeId);
        saveSetting(storeId, SETTING_SHEET_ID, spreadsheetId);
        saveSetting(storeId, SETTING_TAB, DEFAULT_TAB);
        saveSetting(storeId, SETTING_SYNC_ENABLED, "true");
        pushAllProducts(storeId);
        Map<String, String> status = getMirrorStatus(storeId);
        status.put("created", "true");
        return status;
    }

    @Transactional
    public Map<String, String> bindExistingSpreadsheet(Long storeId, String idOrUrl)
            throws IOException, GeneralSecurityException {
        String normalized = GoogleSheetsService.normalizeSpreadsheetId(idOrUrl);
        if (normalized == null || normalized.isBlank()) {
            throw new IllegalArgumentException("ID ou URL de classeur invalide");
        }
        // Refuse de réutiliser le sheet d'import legacy de la même boutique
        String importId = getSetting(storeId, "google_sheet_id")
                .map(GoogleSheetsService::normalizeSpreadsheetId)
                .orElse("");
        if (!importId.isBlank() && importId.equals(normalized)) {
            throw new IllegalArgumentException(
                    "Ce classeur est déjà utilisé pour l'import catalogue legacy. "
                            + "Utilisez un classeur distinct pour le miroir temps réel.");
        }
        ensureWebhookSecret(storeId);
        saveSetting(storeId, SETTING_SHEET_ID, normalized);
        saveSetting(storeId, SETTING_TAB, resolveTab(storeId));
        saveSetting(storeId, SETTING_SYNC_ENABLED, "true");
        ensureHeader(storeId, normalized);
        pushAllProducts(storeId);
        return getMirrorStatus(storeId);
    }

    @Transactional
    public void setMirrorEnabled(Long storeId, boolean enabled) {
        saveSetting(storeId, SETTING_SYNC_ENABLED, enabled ? "true" : "false");
    }

    public void pushProductAsyncSafe(Product product) {
        if (product == null || isInboundMirrorUpdate()) {
            return;
        }
        Long storeId = product.getStore() != null ? product.getStore().getId() : null;
        if (!isMirrorEnabled(storeId)) {
            return;
        }
        try {
            Product withId = ensureExternalId(product);
            upsertRow(storeId, withId);
            touchLastSync(storeId);
        } catch (Exception e) {
            log.warn("[mirror-sheet] push produit id={} échoué: {}", product.getId(), e.toString());
        }
    }

    public void removeProductAsyncSafe(Long storeId, String externalId) {
        if (storeId == null || externalId == null || externalId.isBlank() || isInboundMirrorUpdate()) {
            return;
        }
        if (!isMirrorEnabled(storeId)) {
            return;
        }
        try {
            deleteRowByExternalId(storeId, externalId.trim());
            touchLastSync(storeId);
        } catch (Exception e) {
            log.warn("[mirror-sheet] remove externalId={} échoué: {}", externalId, e.toString());
        }
    }

    @Transactional
    public int pushAllProducts(Long storeId) throws IOException, GeneralSecurityException {
        String spreadsheetId = resolveMirrorSpreadsheetId(storeId)
                .orElseThrow(() -> new IllegalStateException("mirror_sheet_id non configuré"));
        String tab = resolveTab(storeId);
        ensureHeader(storeId, spreadsheetId);

        List<Product> products = productRepository.findCatalogListAllStatuses(storeId);
        List<List<Object>> rows = new ArrayList<>();
        rows.add(new ArrayList<>(HEADER));
        for (Product p : products) {
            Product withId = ensureExternalId(p);
            rows.add(toRow(withId));
        }
        String range = quoteTab(tab) + "!A:Q";
        googleSheetsService.clearValues(spreadsheetId, range);
        googleSheetsService.updateValues(spreadsheetId, quoteTab(tab) + "!A1", rows);
        touchLastSync(storeId);
        log.info("[mirror-sheet] pushAll storeId={} rows={}", storeId, products.size());
        return products.size();
    }

    /**
     * Webhook Apps Script : create/update uniquement (pas de delete).
     */
    @Transactional
    public Map<String, Object> applyWebhook(Long storeId, String secret, Map<String, Object> payload) {
        Map<String, Object> result = new LinkedHashMap<>();
        if (storeId == null) {
            throw new IllegalArgumentException("storeId requis");
        }
        String expected = getSetting(storeId, SETTING_WEBHOOK_SECRET).orElse("");
        if (expected.isBlank() || !expected.equals(String.valueOf(secret == null ? "" : secret))) {
            throw new SecurityException("Secret webhook invalide");
        }
        if (!isMirrorEnabled(storeId)) {
            result.put("status", "skipped");
            result.put("reason", "mirror_disabled");
            return result;
        }

        String action = String.valueOf(payload.getOrDefault("action", "upsert")).toLowerCase(Locale.ROOT);
        if ("delete".equals(action) || "remove".equals(action)) {
            // Restriction métier : jamais de suppression depuis le sheet
            result.put("status", "ignored");
            result.put("reason", "delete_forbidden_from_sheet");
            // Réinjecte la ligne si le produit existe encore
            String ext = ExternalIdNormalizer.normalize(str(payload.get("ExternalId")));
            if (!ext.isBlank()) {
                productRepository.findByExternalIdAndStoreId(ext, storeId).ifPresent(this::pushProductAsyncSafe);
            }
            return result;
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> row = payload.get("row") instanceof Map<?, ?> m
                ? (Map<String, Object>) m
                : payload;

        Store previous = StoreContext.get();
        INBOUND.set(true);
        try {
            StoreContext.set(storeRepository.findById(storeId).orElseThrow());
            String externalId = ExternalIdNormalizer.normalize(firstNonBlank(
                    str(row.get("ExternalId")), str(row.get("externalId")), str(row.get("external_id"))));
            String name = firstNonBlank(str(row.get("Nom")), str(row.get("name")));
            if (name.isBlank() && externalId.isBlank()) {
                result.put("status", "skipped");
                result.put("reason", "empty_row");
                return result;
            }

            Product existing = null;
            if (!externalId.isBlank()) {
                existing = productRepository.findByExternalIdAndStoreId(externalId, storeId).orElse(null);
            }

            ProductRequest req = buildRequestFromMirrorRow(row, storeId, existing);
            if (existing != null) {
                productService.updateProduct(
                        existing.getId(),
                        req,
                        blankToNull(str(row.get("ImageURL"))),
                        null,
                        null,
                        false);
                result.put("status", "updated");
                result.put("productId", existing.getId());
                result.put("externalId", existing.getExternalId());
            } else {
                if (externalId.isBlank()) {
                    externalId = "S-" + Instant.now().toEpochMilli();
                }
                var created = productService.createProductWithExternalId(
                        req,
                        blankToNull(firstNonBlank(str(row.get("ImageURL")), str(row.get("ImageUrl")))),
                        externalId);
                // secondaires éventuelles
                applySecondaryImages(created.getId(), storeId, str(row.get("ImagesSecondaires")));
                result.put("status", "created");
                result.put("productId", created.getId());
                result.put("externalId", externalId);
            }
            touchLastSync(storeId);
            return result;
        } finally {
            INBOUND.remove();
            if (previous != null) {
                StoreContext.set(previous);
            } else {
                StoreContext.clear();
            }
        }
    }

    public String buildAppsScriptTemplate(Long storeId) {
        String secret = ensureWebhookSecret(storeId);
        String base = publicSiteUrlResolver.resolveFrontendBaseUrl();
        if (base == null || base.isBlank()) {
            base = "https://VOTRE_DOMAINE";
        }
        String webhookUrl = base.replaceAll("/+$", "") + "/api/public/mirror-sheet/webhook";
        return """
            /**
             * STORE-ALL — Miroir catalogue (temps réel)
             * 1) Extensions > Apps Script : coller ce script
             * 2) Remplacer WEBHOOK_URL / STORE_ID / SECRET si besoin
             * 3) Déclencheur : Édition > À la modification (onEdit)
             * 4) Partager le classeur en Éditeur avec le compte de service Google du serveur
             *
             * NB: supprimer une ligne ne supprime PAS le produit en boutique.
             */
            var WEBHOOK_URL = '%s';
            var STORE_ID = %s;
            var SECRET = '%s';
            var HEADER_ROW = 1;

            function onEdit(e) {
              try {
                if (!e || !e.range) return;
                var sheet = e.range.getSheet();
                if (sheet.getName() !== '%s') return;
                var row = e.range.getRow();
                if (row <= HEADER_ROW) return;
                var headers = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0];
                var values = sheet.getRange(row, 1, 1, headers.length).getValues()[0];
                var payload = { action: 'upsert', row: {} };
                for (var i = 0; i < headers.length; i++) {
                  payload.row[String(headers[i])] = values[i] == null ? '' : String(values[i]);
                }
                var res = UrlFetchApp.fetch(WEBHOOK_URL + '?storeId=' + STORE_ID + '&secret=' + encodeURIComponent(SECRET), {
                  method: 'post',
                  contentType: 'application/json',
                  payload: JSON.stringify(payload),
                  muteHttpExceptions: true
                });
                Logger.log(res.getResponseCode() + ' ' + res.getContentText());
              } catch (err) {
                Logger.log(err);
              }
            }
            """.formatted(
                escapeJs(webhookUrl),
                storeId,
                escapeJs(secret),
                escapeJs(resolveTab(storeId)));
    }

    // --- internals ---

    private void upsertRow(Long storeId, Product product) throws IOException, GeneralSecurityException {
        String spreadsheetId = resolveMirrorSpreadsheetId(storeId).orElse(null);
        if (spreadsheetId == null) {
            return;
        }
        String tab = resolveTab(storeId);
        ensureHeader(storeId, spreadsheetId);
        int rowIndex = findRowIndexByExternalId(spreadsheetId, tab, product.getExternalId());
        List<Object> row = toRow(product);
        if (rowIndex > 0) {
            googleSheetsService.updateValues(
                    spreadsheetId, quoteTab(tab) + "!A" + rowIndex, List.of(row));
        } else {
            googleSheetsService.appendValues(
                    spreadsheetId, quoteTab(tab) + "!A:Q", List.of(row));
        }
    }

    private void deleteRowByExternalId(Long storeId, String externalId)
            throws IOException, GeneralSecurityException {
        String spreadsheetId = resolveMirrorSpreadsheetId(storeId).orElse(null);
        if (spreadsheetId == null) {
            return;
        }
        String tab = resolveTab(storeId);
        int rowIndex = findRowIndexByExternalId(spreadsheetId, tab, externalId);
        if (rowIndex <= 1) {
            return;
        }
        Integer sheetId = googleSheetsService.findSheetIdByTitle(spreadsheetId, tab);
        if (sheetId == null) {
            return;
        }
        Request req = new Request().setDeleteDimension(new DeleteDimensionRequest()
                .setRange(new DimensionRange()
                        .setSheetId(sheetId)
                        .setDimension("ROWS")
                        .setStartIndex(rowIndex - 1)
                        .setEndIndex(rowIndex)));
        googleSheetsService.batchUpdate(spreadsheetId, new BatchUpdateSpreadsheetRequest().setRequests(List.of(req)));
    }

    private int findRowIndexByExternalId(String spreadsheetId, String tab, String externalId)
            throws IOException, GeneralSecurityException {
        if (externalId == null || externalId.isBlank()) {
            return -1;
        }
        List<List<Object>> values = googleSheetsService.getSpreadsheetValues(
                spreadsheetId, quoteTab(tab) + "!A:A");
        if (values == null) {
            return -1;
        }
        String target = ExternalIdNormalizer.normalize(externalId);
        for (int i = 0; i < values.size(); i++) {
            List<Object> row = values.get(i);
            if (row == null || row.isEmpty()) {
                continue;
            }
            String cell = ExternalIdNormalizer.normalize(String.valueOf(row.get(0)));
            if (target.equals(cell)) {
                return i + 1; // 1-based
            }
        }
        return -1;
    }

    private void ensureHeader(Long storeId, String spreadsheetId) throws IOException, GeneralSecurityException {
        String tab = resolveTab(storeId);
        List<List<Object>> values = googleSheetsService.getSpreadsheetValues(
                spreadsheetId, quoteTab(tab) + "!A1:Q1");
        boolean needsHeader = values == null || values.isEmpty()
                || values.get(0) == null
                || values.get(0).isEmpty()
                || !"ExternalId".equalsIgnoreCase(String.valueOf(values.get(0).get(0)));
        if (needsHeader) {
            googleSheetsService.updateValues(
                    spreadsheetId, quoteTab(tab) + "!A1", List.of(new ArrayList<>(HEADER)));
        }
    }

    private List<Object> toRow(Product p) {
        String secondary = "";
        if (p.getSecondaryImages() != null && !p.getSecondaryImages().isEmpty()) {
            secondary = p.getSecondaryImages().stream()
                    .filter(s -> s != null && !s.isBlank())
                    .collect(Collectors.joining("|"));
        }
        String typeCode = p.getProductType() != null ? nullToEmpty(p.getProductType().getCode()) : "";
        String cat = p.getCategory() != null ? nullToEmpty(p.getCategory().getName()) : "";
        return List.of(
                nullToEmpty(p.getExternalId()),
                nullToEmpty(p.getName()),
                nullToEmpty(p.getSlug()),
                cat,
                p.getPrice() != null ? p.getPrice().toPlainString() : "",
                p.getStock() != null ? String.valueOf(p.getStock()) : "0",
                nullToEmpty(p.getMainImage()),
                secondary,
                nullToEmpty(p.getDescription()),
                nullToEmpty(p.getShortDescription()),
                nullToEmpty(p.getVolumeWeight()),
                p.isActive() ? "oui" : "non",
                p.isPurchaseAllowed() ? "oui" : "non",
                typeCode,
                nullToEmpty(p.getTemplatePdfUrl()),
                p.isRequiresPdfForm() ? "oui" : "non",
                ISO_UTC.format(Instant.now()));
    }

    private ProductRequest buildRequestFromMirrorRow(Map<String, Object> row, Long storeId, Product existing) {
        ProductRequest req = new ProductRequest();
        String name = firstNonBlank(str(row.get("Nom")), str(row.get("name")),
                existing != null ? existing.getName() : "");
        req.setName(name);
        String slug = firstNonBlank(str(row.get("Slug")), str(row.get("slug")));
        if (slug.isBlank()) {
            slug = slugify(name);
        }
        req.setSlug(slug);
        req.setCategoryName(firstNonBlank(str(row.get("Categorie")), str(row.get("Catégorie")),
                existing != null && existing.getCategory() != null ? existing.getCategory().getName() : "Divers"));
        req.setPrice(parseDecimal(str(row.get("Prix")), existing != null ? existing.getPrice() : BigDecimal.ZERO));
        req.setStock(parseInt(str(row.get("Stock")), existing != null && existing.getStock() != null ? existing.getStock() : 0));
        req.setDescription(firstNonBlank(str(row.get("Description")),
                existing != null ? existing.getDescription() : ""));
        req.setShortDescription(firstNonBlank(str(row.get("DescriptionCourte")),
                existing != null ? existing.getShortDescription() : ""));
        req.setVolumeWeight(firstNonBlank(str(row.get("VolumePoids")),
                existing != null ? existing.getVolumeWeight() : ""));
        req.setActive(parseOuiNon(str(row.get("Actif")), existing == null || existing.isActive()));
        req.setPurchaseAllowed(parseOuiNon(str(row.get("VenteAutorisee")),
                existing == null || existing.isPurchaseAllowed()));
        String typeCode = firstNonBlank(str(row.get("TypeCode")), str(row.get("typeCode")));
        if (!typeCode.isBlank()) {
            try {
                var types = productTypeService.listAssignedForStore(storeId);
                types.stream()
                        .filter(t -> typeCode.equalsIgnoreCase(t.getCode()))
                        .findFirst()
                        .ifPresent(t -> req.setProductTypeId(t.getId()));
            } catch (Exception ignored) {
                // fallback standard via ProductService
            }
        } else if (existing != null && existing.getProductType() != null) {
            req.setProductTypeId(existing.getProductType().getId());
        }
        if (existing != null && existing.getSecondaryImages() != null) {
            req.setSecondaryImages(new ArrayList<>(existing.getSecondaryImages()));
        }
        return req;
    }

    private void applySecondaryImages(Long productId, Long storeId, String pipeSeparated) {
        if (pipeSeparated == null || pipeSeparated.isBlank() || productId == null) {
            return;
        }
        try {
            Product p = productRepository.findById(productId).orElse(null);
            if (p == null || p.getStore() == null || !storeId.equals(p.getStore().getId())) {
                return;
            }
            List<String> urls = new ArrayList<>();
            for (String part : pipeSeparated.split("\\|")) {
                String u = part == null ? "" : part.trim();
                if (!u.isBlank()) {
                    urls.add(u);
                }
            }
            p.setSecondaryImages(urls);
            productRepository.save(p);
        } catch (Exception e) {
            log.warn("[mirror-sheet] secondaires id={}: {}", productId, e.toString());
        }
    }

    private String ensureWebhookSecret(Long storeId) {
        Optional<String> existing = getSetting(storeId, SETTING_WEBHOOK_SECRET);
        if (existing.isPresent() && !existing.get().isBlank()) {
            return existing.get();
        }
        byte[] buf = new byte[24];
        RANDOM.nextBytes(buf);
        String secret = Base64.getUrlEncoder().withoutPadding().encodeToString(buf);
        saveSetting(storeId, SETTING_WEBHOOK_SECRET, secret);
        return secret;
    }

    private void touchLastSync(Long storeId) {
        saveSetting(storeId, SETTING_LAST_SYNC, ISO_UTC.format(Instant.now()));
    }

    private Optional<String> getSetting(Long storeId, String key) {
        if (storeId == null) {
            return Optional.empty();
        }
        return appSettingRepository.findFirstByKeyAndStoreIdOrderByIdAsc(key, storeId)
                .map(AppSetting::getValue)
                .filter(v -> v != null && !v.isBlank())
                .map(String::trim);
    }

    private void saveSetting(Long storeId, String key, String value) {
        AppSetting setting = appSettingRepository.findFirstByKeyAndStoreIdOrderByIdAsc(key, storeId)
                .orElseGet(() -> AppSetting.builder()
                        .key(key)
                        .store(Store.builder().id(storeId).build())
                        .build());
        setting.setValue(value == null ? "" : value);
        if (setting.getStore() == null) {
            setting.setStore(Store.builder().id(storeId).build());
        }
        appSettingRepository.save(setting);
    }

    private static String quoteTab(String tab) {
        String t = tab == null || tab.isBlank() ? DEFAULT_TAB : tab.trim();
        return "'" + t.replace("'", "''") + "'";
    }

    private static String nullToEmpty(String s) {
        return s == null ? "" : s;
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    private static String firstNonBlank(String... vals) {
        if (vals == null) {
            return "";
        }
        for (String v : vals) {
            if (v != null && !v.isBlank()) {
                return v.trim();
            }
        }
        return "";
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s;
    }

    private static BigDecimal parseDecimal(String raw, BigDecimal fallback) {
        try {
            if (raw == null || raw.isBlank()) {
                return fallback != null ? fallback : BigDecimal.ZERO;
            }
            return new BigDecimal(raw.replace(",", ".").replace(" ", ""));
        } catch (Exception e) {
            return fallback != null ? fallback : BigDecimal.ZERO;
        }
    }

    private static int parseInt(String raw, int fallback) {
        try {
            if (raw == null || raw.isBlank()) {
                return fallback;
            }
            return (int) Double.parseDouble(raw.replace(",", ".").replace(" ", ""));
        } catch (Exception e) {
            return fallback;
        }
    }

    private static boolean parseOuiNon(String raw, boolean fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        String t = raw.trim().toLowerCase(Locale.ROOT);
        if (t.equals("oui") || t.equals("yes") || t.equals("true") || t.equals("1") || t.equals("o")) {
            return true;
        }
        if (t.equals("non") || t.equals("no") || t.equals("false") || t.equals("0") || t.equals("n")) {
            return false;
        }
        return fallback;
    }

    private static String slugify(String name) {
        return String.valueOf(name == null ? "" : name)
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-|-$)+", "");
    }

    private static String escapeJs(String s) {
        if (s == null) {
            return "";
        }
        return s.replace("\\", "\\\\").replace("'", "\\'");
    }
}
