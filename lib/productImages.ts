/**
 * lib/productImages.ts
 * ตัวช่วยเลือก URL รูปภาพสินค้าจริงสำหรับทั้งหน้า Product List ฝั่งลูกค้าและฝั่ง Admin
 * - หาก variant มี imageUrl จากฐานข้อมูล จะใช้ imageUrl นั้นก่อนเสมอ
 * - หากยังไม่มี imageUrl จะจับคู่กับรูปภาพสตูดิโอจริงใน /images/products/ ตามชื่อสินค้าหรือหมวดหมู่
 */
import { Product, Variant } from "./types";

const PRODUCT_FALLBACK_IMAGES = {
    basicTshirt: "/images/products/basic-tshirt.jpg",
    oversizeTshirt: "/images/products/oversize-tshirt.jpg",
    oxfordShirt: "/images/products/oxford-shirt.jpg",
    basicHoodie: "/images/products/basic-hoodie.jpg",
    straightPants: "/images/products/straight-pants.jpg",
    minimalCap: "/images/products/minimal-cap.jpg",
};

export function resolveFallbackProductImage(
    productName?: string | null,
    categoryHint?: string | null
): string {
    const text = `${productName ?? ""} ${categoryHint ?? ""}`.toLowerCase();

    if (text.includes("hoodie") || text.includes("ฮู้ด")) {
        return PRODUCT_FALLBACK_IMAGES.basicHoodie;
    }
    if (text.includes("pant") || text.includes("trouser") || text.includes("กางเกง")) {
        return PRODUCT_FALLBACK_IMAGES.straightPants;
    }
    if (
        text.includes("cap") ||
        text.includes("hat") ||
        text.includes("หมวก") ||
        text.includes("accessor")
    ) {
        return PRODUCT_FALLBACK_IMAGES.minimalCap;
    }
    if (text.includes("oxford") || text.includes("เชิ้ต") || (text.includes("shirt") && !text.includes("t-shirt") && !text.includes("tshirt"))) {
        return PRODUCT_FALLBACK_IMAGES.oxfordShirt;
    }
    if (text.includes("oversize")) {
        return PRODUCT_FALLBACK_IMAGES.oversizeTshirt;
    }
    return PRODUCT_FALLBACK_IMAGES.basicTshirt;
}

export function resolveVariantImage(
    product?: Pick<Product, "name" | "category"> | null,
    variant?: Pick<Variant, "imageUrl"> | null
): string {
    const customUrl = variant?.imageUrl?.trim();
    if (customUrl) {
        return customUrl;
    }
    const categoryHint = [
        product?.category?.slug,
        product?.category?.nameEn,
        product?.category?.nameTh,
    ]
        .filter(Boolean)
        .join(" ");
    return resolveFallbackProductImage(product?.name, categoryHint);
}

export function resolveProductThumbnail(product: Product): string {
    const variants = product.variants ?? [];
    const activeWithImage = variants.find(
        (v) => v.isActive !== false && Boolean(v.imageUrl?.trim())
    );
    if (activeWithImage?.imageUrl) {
        return activeWithImage.imageUrl.trim();
    }
    const anyWithImage = variants.find((v) => Boolean(v.imageUrl?.trim()));
    if (anyWithImage?.imageUrl) {
        return anyWithImage.imageUrl.trim();
    }
    return resolveVariantImage(product, variants[0]);
}
