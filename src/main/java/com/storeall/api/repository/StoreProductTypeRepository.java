package com.storeall.api.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.storeall.api.entity.StoreProductType;

public interface StoreProductTypeRepository extends JpaRepository<StoreProductType, Long> {

    List<StoreProductType> findByStore_IdOrderByProductType_NameAsc(Long storeId);

    Optional<StoreProductType> findByStore_IdAndProductType_Id(Long storeId, Long productTypeId);

    boolean existsByStore_IdAndProductType_Id(Long storeId, Long productTypeId);

    @Query("""
        SELECT spt FROM StoreProductType spt
        JOIN FETCH spt.productType pt
        WHERE spt.store.id = :storeId AND pt.active = true
        ORDER BY pt.name ASC
        """)
    List<StoreProductType> findActiveAssignedForStore(@Param("storeId") Long storeId);

    @Modifying(clearAutomatically = true)
    @Query("DELETE FROM StoreProductType s WHERE s.store.id = :storeId")
    void deleteByStore_Id(@Param("storeId") Long storeId);

    @Modifying(clearAutomatically = true)
    @Query("DELETE FROM StoreProductType s WHERE s.productType.id = :typeId")
    void deleteByProductType_Id(@Param("typeId") Long typeId);

    long countByProductType_Id(Long productTypeId);
}
