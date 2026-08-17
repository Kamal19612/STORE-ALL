package com.storeall.api.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.storeall.api.entity.ProductType;
import com.storeall.api.entity.ProductTypeKind;

public interface ProductTypeRepository extends JpaRepository<ProductType, Long> {

    Optional<ProductType> findByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCase(String code);

    List<ProductType> findAllByOrderByNameAsc();

    List<ProductType> findByActiveTrueOrderByNameAsc();

    List<ProductType> findByKindAndActiveTrueOrderByNameAsc(ProductTypeKind kind);
}
