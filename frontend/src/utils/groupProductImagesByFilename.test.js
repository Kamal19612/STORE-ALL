import { describe, expect, it } from "vitest";
import {
  displayNameFromBase,
  groupProductImagesByFilename,
  normalizeGroupKey,
  parseImageFilename,
} from "./groupProductImagesByFilename";

function fakeFile(name, size = 1000, type = "image/jpeg") {
  return new File([new Uint8Array(size)], name, { type });
}

describe("parseImageFilename", () => {
  it("strips extension and numeric suffixes", () => {
    expect(parseImageFilename("Huile-argan-2.jpg").baseName.toLowerCase()).toContain("huile");
    expect(parseImageFilename("Huile-argan-2.jpg").hadNumericOrLetterSuffix).toBe(true);
  });

  it("detects main/cover hints", () => {
    const meta = parseImageFilename("Huile-argan-main.png");
    expect(meta.hadExplicitMainHint).toBe(true);
    expect(normalizeGroupKey(meta.baseName)).toBe("huile-argan");
  });
});

describe("groupProductImagesByFilename", () => {
  it("groups same base name into one product", () => {
    const { groups } = groupProductImagesByFilename([
      fakeFile("Huile-argan.jpg"),
      fakeFile("Huile-argan-2.jpg"),
      fakeFile("huile argan_3.png", 1000, "image/png"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].allFiles).toHaveLength(3);
    expect(groups[0].mainFile.name).toBe("Huile-argan.jpg");
    expect(groups[0].secondaryFiles).toHaveLength(2);
  });

  it("keeps distinct products separate", () => {
    const { groups } = groupProductImagesByFilename([
      fakeFile("Savon.jpg"),
      fakeFile("Huile.jpg"),
    ]);
    expect(groups).toHaveLength(2);
  });

  it("prefers -main as primary", () => {
    const { groups } = groupProductImagesByFilename([
      fakeFile("Produit-2.jpg"),
      fakeFile("Produit-main.jpg"),
    ]);
    expect(groups[0].mainFile.name).toBe("Produit-main.jpg");
  });

  it("truncates above 6 images", () => {
    const files = Array.from({ length: 8 }, (_, i) => fakeFile(`Item-${i + 1}.jpg`));
    // Same base after stripping numbers → all Item
    const { groups } = groupProductImagesByFilename(files);
    expect(groups[0].truncated).toBe(true);
    expect(groups[0].allFiles.length).toBeLessThanOrEqual(6);
  });

  it("rejects oversized files", () => {
    const big = fakeFile("Big.jpg", 3 * 1024 * 1024);
    const { groups, rejected } = groupProductImagesByFilename([big, fakeFile("Ok.jpg")]);
    expect(rejected).toHaveLength(1);
    expect(groups).toHaveLength(1);
  });

  it("displayNameFromBase prettifies", () => {
    expect(displayNameFromBase("huile-argan")).toBe("Huile Argan");
  });
});
