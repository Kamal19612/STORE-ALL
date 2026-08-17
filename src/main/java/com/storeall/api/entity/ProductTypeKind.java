package com.storeall.api.entity;

/**
 * Nature d'un type de produit plateforme.
 * {@link #STANDARD} : champs produit classiques (PDF optionnel au niveau produit).
 * {@link #CUSTOM} : formulaire AcroForm défini sur le type (hérité par les produits).
 */
public enum ProductTypeKind {
    STANDARD,
    CUSTOM
}
