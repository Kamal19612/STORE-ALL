package com.storeall.api.service;

import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.storeall.api.dto.ProductTypeRequest;
import com.storeall.api.dto.ProductTypeResponse;
import com.storeall.api.entity.ProductType;
import com.storeall.api.entity.ProductTypeKind;
import com.storeall.api.entity.Store;
import com.storeall.api.entity.StoreProductType;
import com.storeall.api.repository.ProductRepository;
import com.storeall.api.repository.ProductTypeRepository;
import com.storeall.api.repository.StoreProductTypeRepository;
import com.storeall.api.repository.StoreRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProductTypeService {

    private final ProductTypeRepository productTypeRepository;
    private final StoreProductTypeRepository storeProductTypeRepository;
    private final StoreRepository storeRepository;
    private final ProductRepository productRepository;
    private final ProductPdfService productPdfService;
    private final PrivateFileStorageService privateFileStorageService;

    @Transactional(readOnly = true)
    public List<ProductTypeResponse> listAll() {
        return productTypeRepository.findAllByOrderByNameAsc().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ProductTypeResponse getById(Long id) {
        return toResponse(requireType(id));
    }

    /**
     * Types actifs assignés à la boutique (espace manager).
     */
    @Transactional(readOnly = true)
    public List<ProductTypeResponse> listAssignedForStore(Long storeId) {
        if (storeId == null) {
            throw new IllegalArgumentException("storeId requis");
        }
        if (!storeRepository.existsById(storeId)) {
            throw new IllegalArgumentException("Boutique introuvable");
        }
        return storeProductTypeRepository.findActiveAssignedForStore(storeId).stream()
                .map(StoreProductType::getProductType)
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ProductTypeResponse> listAssignedForStoreIncludingInactive(Long storeId) {
        if (storeId == null) {
            throw new IllegalArgumentException("storeId requis");
        }
        return storeProductTypeRepository.findByStore_IdOrderByProductType_NameAsc(storeId).stream()
                .map(StoreProductType::getProductType)
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public ProductTypeResponse create(ProductTypeRequest request, MultipartFile templatePdf) {
        String name = requireName(request.getName());
        // Tout nouveau type via l'API = CUSTOM (STANDARD existe déjà en seed).
        if (request.getKind() != null && request.getKind() == ProductTypeKind.STANDARD) {
            throw new IllegalArgumentException(
                    "Le type STANDARD est fourni par la plateforme ; créez un type personnalisé (AcroForm).");
        }

        String code = resolveUniqueCode(request.getCode(), name);

        ProductType type = ProductType.builder()
                .code(code)
                .name(name)
                .kind(ProductTypeKind.CUSTOM)
                .description(trimToNull(request.getDescription()))
                .active(request.getActive() == null || Boolean.TRUE.equals(request.getActive()))
                .build();

        applyTemplatePdf(type, templatePdf, false);
        validateKindConstraints(type);

        ProductType saved = productTypeRepository.save(type);
        log.info("ProductType créé id={} code={} kind={}", saved.getId(), saved.getCode(), saved.getKind());
        return toResponse(saved);
    }

    @Transactional
    public ProductTypeResponse update(Long id, ProductTypeRequest request, MultipartFile templatePdf) {
        ProductType type = requireType(id);
        boolean isBuiltinStandard = ProductType.CODE_STANDARD.equalsIgnoreCase(type.getCode());

        // Code et kind ne sont pas modifiables depuis l'UI (code figé ; kind figé).
        if (request.getName() != null && !request.getName().isBlank()) {
            type.setName(requireName(request.getName()));
        }
        if (request.getDescription() != null) {
            type.setDescription(trimToNull(request.getDescription()));
        }
        if (request.getActive() != null) {
            if (isBuiltinStandard && Boolean.FALSE.equals(request.getActive())) {
                throw new IllegalArgumentException("Le type « standard » ne peut pas être désactivé.");
            }
            type.setActive(request.getActive());
        }

        if (!isBuiltinStandard) {
            applyTemplatePdf(type, templatePdf, request.isRemoveTemplatePdf());
        }
        validateKindConstraints(type);

        return toResponse(productTypeRepository.save(type));
    }

    @Transactional
    public void delete(Long id) {
        ProductType type = requireType(id);
        if (ProductType.CODE_STANDARD.equalsIgnoreCase(type.getCode())) {
            throw new IllegalArgumentException("Le type « standard » ne peut pas être supprimé.");
        }
        long productCount = productRepository.countByProductType_Id(id);
        if (productCount > 0) {
            throw new IllegalArgumentException(
                    "Impossible de supprimer ce type : " + productCount + " produit(s) l'utilisent encore.");
        }
        storeProductTypeRepository.deleteByProductType_Id(id);
        productPdfService.deleteTemplateIfExists(type.getTemplatePdfUrl());
        productTypeRepository.delete(type);
        log.info("ProductType supprimé id={} code={}", id, type.getCode());
    }

    /**
     * Remplace l'ensemble des types autorisés pour une boutique.
     * Le type « standard » est toujours conservé.
     */
    @Transactional
    public List<ProductTypeResponse> replaceStoreAssignments(Long storeId, List<Long> productTypeIds) {
        Store store = storeRepository.findById(storeId)
                .orElseThrow(() -> new IllegalArgumentException("Boutique introuvable"));

        ProductType standard = requireStandardType();
        Set<Long> desired = new LinkedHashSet<>();
        desired.add(standard.getId());
        if (productTypeIds != null) {
            for (Long typeId : productTypeIds) {
                if (typeId != null) {
                    desired.add(typeId);
                }
            }
        }

        List<StoreProductType> existing = storeProductTypeRepository.findByStore_IdOrderByProductType_NameAsc(storeId);
        Set<Long> existingIds = existing.stream()
                .map(spt -> spt.getProductType().getId())
                .collect(Collectors.toCollection(HashSet::new));

        for (StoreProductType spt : existing) {
            Long typeId = spt.getProductType().getId();
            if (!desired.contains(typeId)) {
                long used = productRepository.countByStore_IdAndProductType_Id(storeId, typeId);
                if (used > 0) {
                    throw new IllegalArgumentException(
                            "Impossible de retirer le type « " + spt.getProductType().getName()
                                    + " » : " + used + " produit(s) de cette boutique l'utilisent.");
                }
                storeProductTypeRepository.delete(spt);
            }
        }

        for (Long typeId : desired) {
            if (existingIds.contains(typeId)) {
                continue;
            }
            ProductType type = requireType(typeId);
            if (!type.isActive() && !Objects.equals(type.getId(), standard.getId())) {
                throw new IllegalArgumentException("Le type « " + type.getName() + " » est inactif.");
            }
            storeProductTypeRepository.save(StoreProductType.builder()
                    .store(store)
                    .productType(type)
                    .build());
        }

        return listAssignedForStoreIncludingInactive(storeId);
    }

    @Transactional
    public void ensureStandardAssignedToStore(Long storeId) {
        if (storeId == null || !storeRepository.existsById(storeId)) {
            return;
        }
        ProductType standard = requireStandardType();
        if (!storeProductTypeRepository.existsByStore_IdAndProductType_Id(storeId, standard.getId())) {
            storeProductTypeRepository.save(StoreProductType.builder()
                    .store(Store.builder().id(storeId).build())
                    .productType(standard)
                    .build());
        }
    }

    @Transactional(readOnly = true)
    public ProductType requireAssignedActiveType(Long storeId, Long productTypeId) {
        if (productTypeId == null) {
            throw new IllegalArgumentException("productTypeId est obligatoire");
        }
        ProductType type = requireType(productTypeId);
        if (!type.isActive()) {
            throw new IllegalArgumentException("Ce type de produit est inactif");
        }
        if (!storeProductTypeRepository.existsByStore_IdAndProductType_Id(storeId, productTypeId)) {
            throw new IllegalArgumentException(
                    "Ce type de produit n'est pas assigné à votre boutique");
        }
        return type;
    }

    @Transactional(readOnly = true)
    public ProductType requireStandardType() {
        return productTypeRepository.findByCodeIgnoreCase(ProductType.CODE_STANDARD)
                .orElseThrow(() -> new IllegalStateException(
                        "Type « standard » manquant — vérifier ProductTypeBootstrap / migration V20"));
    }

    @Transactional(readOnly = true)
    public Resource loadTypeTemplate(Long typeId) {
        ProductType type = requireType(typeId);
        if (!type.hasAcroFormTemplate()) {
            throw new IllegalArgumentException("Aucun PDF AcroForm pour ce type");
        }
        return privateFileStorageService.loadAsResource(type.getTemplatePdfUrl());
    }

    /**
     * PDF AcroForm d'un type assigné à la boutique (espace manager).
     */
    @Transactional(readOnly = true)
    public Resource loadAssignedTypeTemplate(Long storeId, Long typeId) {
        if (storeId == null) {
            throw new IllegalArgumentException("storeId requis");
        }
        ProductType type = requireType(typeId);
        if (!storeProductTypeRepository.existsByStore_IdAndProductType_Id(storeId, typeId)) {
            throw new IllegalArgumentException("Ce type de produit n'est pas assigné à votre boutique");
        }
        if (!type.hasAcroFormTemplate()) {
            throw new IllegalArgumentException("Aucun PDF AcroForm pour ce type");
        }
        return privateFileStorageService.loadAsResource(type.getTemplatePdfUrl());
    }

    private void applyTemplatePdf(ProductType type, MultipartFile templatePdf, boolean remove) {
        if (remove) {
            productPdfService.deleteTemplateIfExists(type.getTemplatePdfUrl());
            type.setTemplatePdfUrl(null);
        }
        if (templatePdf != null && !templatePdf.isEmpty()) {
            productPdfService.deleteTemplateIfExists(type.getTemplatePdfUrl());
            type.setTemplatePdfUrl(productPdfService.storeAndValidateTemplate(templatePdf));
        }
    }

    private void validateKindConstraints(ProductType type) {
        if (type.getKind() == ProductTypeKind.CUSTOM && !type.hasAcroFormTemplate()) {
            throw new IllegalArgumentException(
                    "Un type CUSTOM doit avoir un formulaire AcroForm (PDF avec champs).");
        }
        if (type.getKind() == ProductTypeKind.STANDARD && type.hasAcroFormTemplate()) {
            // Autoriser nettoyage : STANDARD n'utilise pas de PDF au niveau type
            productPdfService.deleteTemplateIfExists(type.getTemplatePdfUrl());
            type.setTemplatePdfUrl(null);
        }
    }

    private ProductType requireType(Long id) {
        return productTypeRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Type de produit introuvable"));
    }

    private ProductTypeResponse toResponse(ProductType type) {
        String name = privateFileStorageService.extractDisplayName(type.getTemplatePdfUrl());
        return ProductTypeResponse.fromEntity(type, name);
    }

    /**
     * Code fourni ou dérivé du nom ; suffixe numérique si collision.
     */
    private String resolveUniqueCode(String requestedCode, String name) {
        String base;
        if (requestedCode != null && !requestedCode.isBlank()) {
            base = normalizeCode(requestedCode);
        } else {
            base = normalizeCode(name);
        }
        if (ProductType.CODE_STANDARD.equalsIgnoreCase(base)) {
            base = "type-" + base;
        }
        String candidate = base;
        int i = 2;
        while (productTypeRepository.existsByCodeIgnoreCase(candidate)) {
            candidate = base + "-" + i;
            i++;
            if (i > 1000) {
                throw new IllegalArgumentException("Impossible de générer un code unique pour ce nom.");
            }
        }
        return candidate;
    }

    private static String normalizeCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("Impossible de dériver un code (nom vide)");
        }
        String s = raw.trim().toLowerCase(Locale.ROOT);
        // Accents courants FR → ASCII simple
        s = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "");
        s = s.replaceAll("\\s+", "-")
                .replaceAll("[^a-z0-9_-]+", "")
                .replaceAll("-+", "-")
                .replaceAll("^-|-$", "");
        if (s.isEmpty()) {
            s = "type";
        }
        if (!Character.isLetter(s.charAt(0))) {
            s = "type-" + s;
        }
        if (s.length() > 64) {
            s = s.substring(0, 64).replaceAll("-+$", "");
        }
        return s;
    }

    private static String requireName(String name) {
        String n = name == null ? "" : name.trim();
        if (n.isEmpty()) {
            throw new IllegalArgumentException("Le nom est obligatoire");
        }
        return n;
    }

    private static String trimToNull(String v) {
        if (v == null) {
            return null;
        }
        String t = v.trim();
        return t.isEmpty() ? null : t;
    }
}
