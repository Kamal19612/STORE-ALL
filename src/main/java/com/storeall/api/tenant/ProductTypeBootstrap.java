package com.storeall.api.tenant;

import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.storeall.api.entity.Product;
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

/**
 * Seed du type « standard », assignation à toutes les boutiques,
 * backfill {@code products.product_type_id}.
 */
@Component
@Order(5)
@RequiredArgsConstructor
@Slf4j
public class ProductTypeBootstrap implements ApplicationRunner {

    private final ProductTypeRepository productTypeRepository;
    private final StoreProductTypeRepository storeProductTypeRepository;
    private final StoreRepository storeRepository;
    private final ProductRepository productRepository;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        ProductType standard = productTypeRepository.findByCodeIgnoreCase(ProductType.CODE_STANDARD)
                .orElseGet(() -> productTypeRepository.save(ProductType.builder()
                        .code(ProductType.CODE_STANDARD)
                        .name("Produit standard")
                        .kind(ProductTypeKind.STANDARD)
                        .description(
                                "Champs classiques : nom, catégorie, stock, prix, description, images. "
                                        + "PDF optionnel au niveau produit.")
                        .active(true)
                        .build()));

        List<Store> stores = storeRepository.findAll();
        int assigned = 0;
        for (Store store : stores) {
            if (!storeProductTypeRepository.existsByStore_IdAndProductType_Id(store.getId(), standard.getId())) {
                storeProductTypeRepository.save(StoreProductType.builder()
                        .store(store)
                        .productType(standard)
                        .build());
                assigned++;
            }
        }

        int backfilled = 0;
        for (Product product : productRepository.findAll()) {
            if (product.getProductType() == null) {
                product.setProductType(standard);
                productRepository.save(product);
                backfilled++;
            }
        }

        if (assigned > 0 || backfilled > 0) {
            log.info("ProductTypeBootstrap: standard id={}, nouvelles assignations={}, produits backfillés={}",
                    standard.getId(), assigned, backfilled);
        }
    }
}
