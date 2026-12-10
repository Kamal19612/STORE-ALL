import { describe, expect, it } from "vitest";
import {
  createEmptyProductDraft,
  formatPricePreview,
  normalizeDriveImageUrl,
  slugifyProductName,
  validateAdminStep,
  validateCanvasStep,
} from "./productDraft";

describe("productDraft", () => {
  it("createEmptyProductDraft has no oldPrice", () => {
    const draft = createEmptyProductDraft();
    expect(draft).not.toHaveProperty("oldPrice");
    expect(draft.active).toBe(true);
    expect(draft.purchaseAllowed).toBe(true);
    expect(draft.pdfDropdownAllowedOptions).toEqual({});
  });

  it("slugifyProductName normalizes text", () => {
    expect(slugifyProductName("Mon Super Produit!")).toBe("mon-super-produit");
  });

  it("normalizeDriveImageUrl converts drive file links", () => {
    const input = "https://drive.google.com/file/d/abc123XYZ/view";
    expect(normalizeDriveImageUrl(input)).toBe(
      "https://drive.google.com/uc?export=view&id=abc123XYZ",
    );
  });

  it("formatPricePreview formats numbers", () => {
    expect(formatPricePreview(1500)).toBe("1 500 FCFA");
    expect(formatPricePreview("")).toBe("— FCFA");
  });

  it("validateCanvasStep requires name, category, price, image", () => {
    const draft = createEmptyProductDraft();
    const media = {
      mainImageFile: null,
      existingMainImageUrl: null,
    };
    const errors = validateCanvasStep(draft, media);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.includes("nom"))).toBe(true);
  });

  it("validateCanvasStep passes with complete draft", () => {
    const draft = {
      ...createEmptyProductDraft(),
      name: "Test",
      categoryName: "Cat",
      price: "1000",
      imageUrl: "https://example.com/a.jpg",
    };
    expect(validateCanvasStep(draft, { mainImageFile: null, existingMainImageUrl: null })).toEqual(
      [],
    );
  });

  it("validateAdminStep requires type, slug, stock", () => {
    const draft = createEmptyProductDraft();
    const errors = validateAdminStep(draft);
    expect(errors.some((e) => e.includes("type"))).toBe(true);

    expect(
      validateAdminStep({
        ...draft,
        productTypeId: "1",
        slug: "test",
        stock: 5,
      }),
    ).toEqual([]);
  });
});
