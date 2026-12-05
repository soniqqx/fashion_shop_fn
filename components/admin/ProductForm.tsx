/**
 * components/admin/ProductForm.tsx
 * ฟอร์มจัดการสินค้าและ Variants ใช้ร่วมกันระหว่างหน้าสร้างใหม่ (/admin/products/new)
 * และหน้าแก้ไขสินค้า (/admin/products/[id]/edit)
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
    ArrowLeftIcon,
    CheckIcon,
    PlusIcon,
    TrashIcon,
} from "@heroicons/react/24/outline";
import { tone } from "../ProductCard";
import { resolveFallbackProductImage } from "../../lib/productImages";
import { AdminProduct, Category } from "../../lib/types";

type VariantFormRow = {
    localKey: string;
    id?: string;
    sku?: string;
    price: string;
    color: string;
    size: string;
    unit: string;
    imageUrl: string;
    isActive: boolean;
    stock?: number;
};

interface ProductFormProps {
    mode: "create" | "edit";
    initialProduct?: AdminProduct;
}

const PRODUCT_NAME_REGEX = /^[a-zA-Zก-๙0-9\s\-_(.+)]+$/;
const PRICE_REGEX = /^\d+(\.\d{1,2})?$/;
const EXISTING_VARIANT_EDITABLE_FIELDS = new Set<keyof VariantFormRow>([
    "price",
    "imageUrl",
    "isActive",
]);

const COLOR_SUGGESTIONS = [
    "Black",
    "White",
    "Navy",
    "Gray",
    "Blue",
    "Beige",
    "Green",
    "Red",
    "Brown",
    "Pink",
    "Yellow",
    "Purple",
];

const SIZE_SUGGESTIONS = ["XS", "S", "M", "L", "XL", "XXL", "Free Size"];

function createEmptyVariantRow(): VariantFormRow {
    return {
        localKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        price: "",
        color: "",
        size: "",
        unit: "ตัว",
        imageUrl: "",
        isActive: true,
    };
}

function mapProductToVariantRows(product?: AdminProduct): VariantFormRow[] {
    if (!product || !product.variants || product.variants.length === 0) {
        return [createEmptyVariantRow()];
    }
    return product.variants.map((v) => ({
        localKey: v.id,
        id: v.id,
        sku: v.sku,
        price: String(v.price ?? ""),
        color: v.color ?? "",
        size: v.size ?? "",
        unit: v.unit ?? "ตัว",
        imageUrl: v.imageUrl ?? "",
        isActive: v.isActive !== false,
        stock: v.inventory?.quantity,
    }));
}

function normalizePriceString(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    // ตัด .00 หรือเลขทศนิยมที่เกิน 2 ตำแหน่งไม่ทำอัตโนมัติ ให้ validate แจ้งผู้ใช้ชัดเจน
    return trimmed;
}

function isValidHttpUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

export default function ProductForm({ mode, initialProduct }: ProductFormProps) {
    const router = useRouter();
    const isEdit = mode === "edit";

    const [categories, setCategories] = useState<Category[]>([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);

    // Product fields
    const [name, setName] = useState(initialProduct?.name ?? "");
    const [description, setDescription] = useState(initialProduct?.description ?? "");
    const [categoryId, setCategoryId] = useState(initialProduct?.categoryId ?? "");
    const [isActive, setIsActive] = useState(initialProduct?.isActive !== false);

    // Variants list
    const [variants, setVariants] = useState<VariantFormRow[]>(() =>
        mapProductToVariantRows(initialProduct)
    );

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [successMsg, setSuccessMsg] = useState("");

    useEffect(() => {
        async function fetchCategories() {
            setCategoriesLoading(true);
            try {
                const { data } = await axios.get<Category[]>("/api/category/find-all");
                const list = Array.isArray(data) ? data : [];
                setCategories(list);
                if (!initialProduct?.categoryId && list.length > 0) {
                    setCategoryId((prev) => prev || list[0].id);
                }
            } catch {
                // ignore
            } finally {
                setCategoriesLoading(false);
            }
        }
        void fetchCategories();
    }, [initialProduct?.categoryId]);

    function updateVariantField<K extends keyof VariantFormRow>(
        localKey: string,
        field: K,
        value: VariantFormRow[K]
    ) {
        setVariants((prev) =>
            prev.map((row) => {
                if (row.localKey !== localKey) return row;
                // Variant เดิมที่มี id แล้ว อนุญาตให้แก้ไขได้เฉพาะ price, imageUrl และ isActive เท่านั้น
                if (row.id && !EXISTING_VARIANT_EDITABLE_FIELDS.has(field)) {
                    return row;
                }
                return { ...row, [field]: value };
            })
        );
    }

    function handleAddVariant() {
        setVariants((prev) => [...prev, createEmptyVariantRow()]);
    }

    function handleRemoveDraftVariant(localKey: string) {
        setVariants((prev) => {
            if (prev.length <= 1) return prev;
            return prev.filter((row) => row.localKey !== localKey);
        });
    }

    function validateForm(): string | null {
        const trimmedName = name.trim();
        if (trimmedName.length < 2) {
            return "ชื่อสินค้าต้องมีความยาวอย่างน้อย 2 ตัวอักษร";
        }
        if (!PRODUCT_NAME_REGEX.test(trimmedName)) {
            return "ชื่อสินค้ามีอักขระที่ไม่ได้รับอนุญาต (รองรับภาษาไทย อังกฤษ ตัวเลข ช่องว่าง และ - _ . + ())";
        }
        if (!categoryId) {
            return "กรุณาเลือกหมวดหมู่สินค้า";
        }
        if (variants.length === 0) {
            return "สินค้าต้องมีตัวเลือก (Variant) อย่างน้อย 1 รายการ";
        }

        for (let i = 0; i < variants.length; i += 1) {
            const v = variants[i];
            const rowNum = i + 1;
            const priceStr = normalizePriceString(v.price);

            if (!priceStr || !PRICE_REGEX.test(priceStr)) {
                return `Variant #${rowNum}: ราคาต้องเป็นตัวเลขที่ถูกต้อง (ทศนิยมไม่เกิน 2 ตำแหน่ง เช่น 390 หรือ 390.50)`;
            }
            if (!v.color.trim()) {
                return `Variant #${rowNum}: กรุณาระบุสีของสินค้า`;
            }
            if (!v.size.trim()) {
                return `Variant #${rowNum}: กรุณาระบุขนาด (Size)`;
            }
            if (!v.unit.trim()) {
                return `Variant #${rowNum}: กรุณาระบุหน่วยนับ (เช่น ตัว, ชิ้น)`;
            }
            if (v.imageUrl.trim() && !isValidHttpUrl(v.imageUrl.trim())) {
                return `Variant #${rowNum}: Image URL ไม่ถูกต้อง (ต้องขึ้นต้นด้วย http:// หรือ https://)`;
            }
        }

        return null;
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setError("");
        setSuccessMsg("");

        const validationError = validateForm();
        if (validationError) {
            setError(validationError);
            return;
        }

        setSubmitting(true);
        try {
            const formattedVariants = variants.map((v) => ({
                ...(v.id ? { id: v.id } : {}),
                price: normalizePriceString(v.price),
                color: v.color.trim(),
                size: v.size.trim(),
                unit: v.unit.trim(),
                imageUrl: v.imageUrl.trim() ? v.imageUrl.trim() : null,
                isActive: v.isActive,
            }));

            if (isEdit && initialProduct) {
                await axios.put(`/api/product/update/${initialProduct.id}`, {
                    name: name.trim(),
                    description: description.trim() ? description.trim() : null,
                    categoryId,
                    isActive,
                    variants: formattedVariants,
                });
                setSuccessMsg("บันทึกการแก้ไขสินค้าและตัวเลือกเรียบร้อยแล้ว");
                router.push("/admin/products");
                router.refresh();
            } else {
                await axios.post("/api/product/create", {
                    name: name.trim(),
                    description: description.trim() ? description.trim() : null,
                    categoryId,
                    variants: formattedVariants,
                });
                setSuccessMsg("สร้างสินค้าใหม่เรียบร้อยแล้ว");
                router.push("/admin/products");
                router.refresh();
            }
        } catch (err: any) {
            const status = err?.response?.status;
            const backendMsg = err?.response?.data?.message ?? err?.message;
            if (status === 401) {
                router.replace("/login");
                return;
            }
            if (status === 403) {
                setError("เฉพาะผู้ดูแลระบบ (ADMIN) เท่านั้นที่สามารถจัดการสินค้าได้");
            } else {
                setError(backendMsg ?? "เกิดข้อผิดพลาดในการบันทึกข้อมูลสินค้า");
            }
        } finally {
            setSubmitting(false);
        }
    }

    const activeVariantCount = variants.filter((v) => v.isActive).length;

    return (
        <div className="admin-form-page">
            <div className="admin-header">
                <div>
                    <Link href="/admin/products" className="admin-back-link">
                        <ArrowLeftIcon /> กลับไปหน้ารายการสินค้า
                    </Link>
                    <p>{isEdit ? "EDIT PRODUCT" : "NEW PRODUCT"}</p>
                    <h1>
                        {isEdit
                            ? `แก้ไขสินค้า: ${initialProduct?.name ?? ""}`
                            : "เพิ่มสินค้าใหม่"}
                    </h1>
                </div>

                {isEdit && initialProduct && (
                    <div className="admin-product-status-toggle-card">
                        <div>
                            <span>สถานะการแสดงผลสินค้า</span>
                            <strong
                                className={
                                    isActive ? "admin-status-text-on" : "admin-status-text-off"
                                }
                            >
                                {isActive ? "เปิดขาย (Active)" : "ปิดใช้งาน (Inactive)"}
                            </strong>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={isActive}
                            className={`admin-switch ${isActive ? "is-on" : ""}`}
                            onClick={() => setIsActive((prev) => !prev)}
                        >
                            <span className="admin-switch-thumb" />
                        </button>
                    </div>
                )}
            </div>

            {error && (
                <div className="login-error" role="alert" style={{ marginBottom: 20 }}>
                    {error}
                </div>
            )}
            {successMsg && (
                <div className="admin-success-banner" role="status" style={{ marginBottom: 20 }}>
                    {successMsg}
                </div>
            )}

            <form onSubmit={handleSubmit} className="admin-product-form" noValidate>
                {/* Section 1: รายละเอียดสินค้า */}
                <section className="admin-card">
                    <div className="admin-card-head">
                        <div>
                            <h2>รายละเอียดสินค้า (Product Details)</h2>
                            <p>ข้อมูลหลักของสินค้าที่จะแสดงบนหน้าร้านค้า</p>
                        </div>
                        {isEdit && initialProduct && (
                            <code className="admin-id-pill">ID: {initialProduct.id}</code>
                        )}
                    </div>

                    <div className="admin-form-grid">
                        <div className="field-group">
                            <label htmlFor="product-name" className="field-label">
                                ชื่อสินค้า *
                            </label>
                            <input
                                id="product-name"
                                type="text"
                                className="login-input"
                                placeholder="เช่น Basic Cotton T-Shirt"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                            />
                        </div>

                        <div className="field-group">
                            <label htmlFor="product-category" className="field-label">
                                หมวดหมู่สินค้า *
                            </label>
                            <select
                                id="product-category"
                                className="login-input"
                                value={categoryId}
                                onChange={(e) => setCategoryId(e.target.value)}
                                disabled={categoriesLoading}
                                required
                            >
                                <option value="">
                                    {categoriesLoading
                                        ? "กำลังโหลดหมวดหมู่…"
                                        : "— เลือกหมวดหมู่สินค้า —"}
                                </option>
                                {categories.map((cat) => (
                                    <option key={cat.id} value={cat.id}>
                                        {cat.nameTh} ({cat.nameEn})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="field-group admin-grid-full">
                            <label htmlFor="product-description" className="field-label">
                                คำอธิบายสินค้า
                            </label>
                            <textarea
                                id="product-description"
                                className="login-input admin-textarea"
                                rows={3}
                                placeholder="รายละเอียดเนื้อผ้า ทรงเสื้อ หรือข้อมูลเพิ่มเติมสำหรับลูกค้า"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                            />
                        </div>
                    </div>
                </section>

                {/* Section 2: จัดการ Variants */}
                <section className="admin-card">
                    <div className="admin-card-head">
                        <div>
                            <h2>ตัวเลือกสินค้า (Variants)</h2>
                            <p>
                                ทั้งหมด {variants.length} รายการ (เปิดใช้งาน {activeVariantCount}{" "}
                                / ปิดใช้งาน {variants.length - activeVariantCount})
                            </p>
                        </div>
                        <button
                            type="button"
                            className="outline-button admin-sm-btn"
                            onClick={handleAddVariant}
                        >
                            <PlusIcon /> เพิ่ม Variant ใหม่
                        </button>
                    </div>

                    <datalist id="admin-color-suggestions">
                        {COLOR_SUGGESTIONS.map((c) => (
                            <option key={c} value={c} />
                        ))}
                    </datalist>
                    <datalist id="admin-size-suggestions">
                        {SIZE_SUGGESTIONS.map((s) => (
                            <option key={s} value={s} />
                        ))}
                    </datalist>

                    <div className="admin-variants-list">
                        {variants.map((row, index) => {
                            const isExisting = Boolean(row.id);
                            const selectedCat = categories.find((c) => c.id === categoryId);
                            const fallbackThumb = resolveFallbackProductImage(
                                name || initialProduct?.name,
                                selectedCat?.slug ?? selectedCat?.nameEn
                            );
                            const previewSrc = row.imageUrl.trim() || fallbackThumb;

                            return (
                                <div
                                    key={row.localKey}
                                    className={`admin-variant-card ${
                                        !row.isActive ? "is-inactive" : ""
                                    }`}
                                >
                                    <div className="admin-variant-card-head">
                                        <div className="admin-variant-title">
                                            <img
                                                src={previewSrc}
                                                alt={`Variant #${index + 1}`}
                                                className="admin-subvariant-thumb"
                                                onError={(e) => {
                                                    const target = e.currentTarget;
                                                    if (!target.src.endsWith(fallbackThumb)) {
                                                        target.src = fallbackThumb;
                                                    }
                                                }}
                                            />
                                            <span
                                                className="admin-color-dot"
                                                style={{
                                                    background: tone(row.color || "Beige"),
                                                }}
                                            />
                                            <strong>Variant #{index + 1}</strong>
                                            {isExisting ? (
                                                <code className="admin-sku-pill">
                                                    {row.sku ?? "EXISTING"}
                                                </code>
                                            ) : (
                                                <span className="admin-new-pill">ใหม่</span>
                                            )}
                                            {typeof row.stock === "number" && (
                                                <span className="admin-stock-pill">
                                                    คงเหลือ: {row.stock} {row.unit || "ตัว"}
                                                </span>
                                            )}
                                        </div>

                                        <div className="admin-variant-head-controls">
                                            <label className="admin-inline-switch-label">
                                                <span>
                                                    {row.isActive ? "เปิดขาย" : "ปิดใช้งาน"}
                                                </span>
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={row.isActive}
                                                    aria-label={`สลับสถานะ Variant #${index + 1}`}
                                                    className={`admin-switch ${
                                                        row.isActive ? "is-on" : ""
                                                    }`}
                                                    onClick={() =>
                                                        updateVariantField(
                                                            row.localKey,
                                                            "isActive",
                                                            !row.isActive
                                                        )
                                                    }
                                                >
                                                    <span className="admin-switch-thumb" />
                                                </button>
                                            </label>

                                            {!isExisting && variants.length > 1 && (
                                                <button
                                                    type="button"
                                                    className="remove-btn admin-variant-remove"
                                                    onClick={() =>
                                                        handleRemoveDraftVariant(row.localKey)
                                                    }
                                                    title="ลบแถว Variant ใหม่นี้"
                                                    aria-label={`ลบ Variant #${index + 1}`}
                                                >
                                                    <TrashIcon />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {isExisting && (
                                        <p className="admin-variant-lock-note">
                                            Variant เดิมสามารถแก้ไขได้เฉพาะ <strong>ราคา</strong>,{" "}
                                            <strong>Image URL</strong> และ{" "}
                                            <strong>สถานะเปิด-ปิด</strong> เท่านั้น (สี ขนาด และหน่วยถูกผูกไว้กับ SKU)
                                        </p>
                                    )}

                                    <div className="admin-variant-grid">
                                        <div className="field-group">
                                            <label className="field-label">
                                                สี (Color) {isExisting ? "(ล็อก)" : "*"}
                                            </label>
                                            <input
                                                type="text"
                                                list={isExisting ? undefined : "admin-color-suggestions"}
                                                className={`login-input ${
                                                    isExisting ? "admin-input-locked" : ""
                                                }`}
                                                placeholder="เช่น Black, White, Navy"
                                                value={row.color}
                                                disabled={isExisting}
                                                readOnly={isExisting}
                                                onChange={(e) =>
                                                    updateVariantField(
                                                        row.localKey,
                                                        "color",
                                                        e.target.value
                                                    )
                                                }
                                                required
                                            />
                                        </div>

                                        <div className="field-group">
                                            <label className="field-label">
                                                ขนาด (Size) {isExisting ? "(ล็อก)" : "*"}
                                            </label>
                                            <input
                                                type="text"
                                                list={isExisting ? undefined : "admin-size-suggestions"}
                                                className={`login-input ${
                                                    isExisting ? "admin-input-locked" : ""
                                                }`}
                                                placeholder="เช่น S, M, L, XL"
                                                value={row.size}
                                                disabled={isExisting}
                                                readOnly={isExisting}
                                                onChange={(e) =>
                                                    updateVariantField(
                                                        row.localKey,
                                                        "size",
                                                        e.target.value
                                                    )
                                                }
                                                required
                                            />
                                        </div>

                                        <div className="field-group">
                                            <label className="field-label">
                                                ราคา (บาท) *
                                            </label>
                                            <input
                                                type="text"
                                                inputMode="decimal"
                                                className="login-input"
                                                placeholder="เช่น 390 หรือ 390.00"
                                                value={row.price}
                                                onChange={(e) =>
                                                    updateVariantField(
                                                        row.localKey,
                                                        "price",
                                                        e.target.value
                                                    )
                                                }
                                                required
                                            />
                                        </div>

                                        <div className="field-group">
                                            <label className="field-label">
                                                หน่วย (Unit) {isExisting ? "(ล็อก)" : "*"}
                                            </label>
                                            <input
                                                type="text"
                                                className={`login-input ${
                                                    isExisting ? "admin-input-locked" : ""
                                                }`}
                                                placeholder="เช่น ตัว, ชิ้น, คู่"
                                                value={row.unit}
                                                disabled={isExisting}
                                                readOnly={isExisting}
                                                onChange={(e) =>
                                                    updateVariantField(
                                                        row.localKey,
                                                        "unit",
                                                        e.target.value
                                                    )
                                                }
                                                required
                                            />
                                        </div>

                                        <div className="field-group admin-grid-full">
                                            <label className="field-label">
                                                Image URL (ไม่บังคับ)
                                            </label>
                                            <input
                                                type="url"
                                                className="login-input"
                                                placeholder="https://example.com/product-image.jpg"
                                                value={row.imageUrl}
                                                onChange={(e) =>
                                                    updateVariantField(
                                                        row.localKey,
                                                        "imageUrl",
                                                        e.target.value
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* Form Actions */}
                <div className="admin-form-footer">
                    <Link href="/admin/products" className="outline-button">
                        ยกเลิก
                    </Link>
                    <button
                        type="submit"
                        className="solid-button"
                        disabled={submitting}
                    >
                        {submitting ? (
                            "กำลังบันทึกข้อมูล…"
                        ) : (
                            <>
                                {isEdit ? "บันทึกการแก้ไขสินค้า" : "สร้างสินค้าใหม่"}{" "}
                                <CheckIcon />
                            </>
                        )}
                    </button>
                </div>
            </form>
        </div>
    );
}
