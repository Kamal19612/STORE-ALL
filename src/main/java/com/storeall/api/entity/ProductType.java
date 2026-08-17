package com.storeall.api.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Type de produit plateforme (catalogue global).
 * Les boutiques n'utilisent que les types qui leur sont assignés via {@link StoreProductType}.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "product_types",
    indexes = {
        @Index(name = "idx_product_types_kind", columnList = "kind"),
        @Index(name = "idx_product_types_active", columnList = "active")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "ux_product_types_code", columnNames = {"code"})
    }
)
public class ProductType {

    public static final String CODE_STANDARD = "standard";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Code technique stable (ex. standard, chaussures). */
    @Column(nullable = false, length = 64)
    private String code;

    @Column(nullable = false, length = 120)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ProductTypeKind kind;

    @Column(columnDefinition = "TEXT")
    private String description;

    /**
     * PDF AcroForm du type (obligatoire si {@link ProductTypeKind#CUSTOM}).
     * Chemin relatif stockage privé (ex. products-pdf/{uuid}.pdf).
     */
    @Column(name = "template_pdf_url", length = 2048)
    private String templatePdfUrl;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    public boolean isCustom() {
        return kind == ProductTypeKind.CUSTOM;
    }

    public boolean isStandard() {
        return kind == ProductTypeKind.STANDARD;
    }

    public boolean hasAcroFormTemplate() {
        return templatePdfUrl != null && !templatePdfUrl.isBlank();
    }
}
