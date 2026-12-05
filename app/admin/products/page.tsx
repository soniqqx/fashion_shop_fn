/**
 * app/admin/products/page.tsx
 * หน้า Product List ฝั่ง Admin
 * - ค้นหา / กรองตามหมวดหมู่และสถานะ (GET /api/product/admin/find-all)
 * - กดขยายดูและสลับเปิด-ปิด Variant ของสินค้าแต่ละชิ้นได้ทันที
 * - สลับเปิด-ปิดการใช้งานตัวสินค้า (PUT /api/product/update/:id)
 * - แยกหน้า Product Form ไปที่ /admin/products/new และ /admin/products/[id]/edit
 */
"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
    ArrowPathIcon,
    ChevronDownIcon,
    ChevronUpIcon,
    MagnifyingGlassIcon,
    PencilSquareIcon,
    PlusIcon,
    XMarkIcon,
} from "@heroicons/react/24/outline";
import { money, tone } from "../../../components/ProductCard";
import {
    resolveFallbackProductImage,
    resolveProductThumbnail,
    resolveVariantImage,
} from "../../../lib/productImages";
import { AdminProduct, Category, Variant } from "../../../lib/types";

type StatusFilter = "all" | "true" | "false";

function formatPriceRange(variants: Variant[]): string {
    if (!variants || variants.length === 0) return "-";
    const prices = variants
        .map((v) => Number(v.price))
        .filter((n) => !Number.isNaN(n));
    if (prices.length === 0) return "-";
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max ? money(min) : `${money(min)} – ${money(max)}`;
}

function normalizePriceForApi(price: number | string): string {
    const num = Number(price);
    if (Number.isNaN(num)) return String(price);
    return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export default function AdminProductsPage() {
    const router = useRouter();

    const [products, setProducts] = useState<AdminProduct[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Filters
    const [searchInput, setSearchInput] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

    // UI states
    const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
    const [togglingProductId, setTogglingProductId] = useState<string | null>(null);
    const [togglingVariantId, setTogglingVariantId] = useState<string | null>(null);

    useEffect(() => {
        async function fetchCategories() {
            try {
                const { data } = await axios.get<Category[]>("/api/category/find-all");
                setCategories(Array.isArray(data) ? data : []);
            } catch {
                // ignore
            }
        }
        void fetchCategories();
    }, []);

    // Debounce search input
    useEffect(() => {
        const timer = setTimeout(() => {
            setAppliedSearch(searchInput.trim());
        }, 300);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const fetchProducts = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params: Record<string, string> = {};
            if (statusFilter !== "all") params.isActive = statusFilter;
            if (categoryFilter) params.categoryId = categoryFilter;
            if (appliedSearch) params.search = appliedSearch;

            const { data } = await axios.get<AdminProduct[]>("/api/product/admin/find-all", {
                params,
            });
            setProducts(Array.isArray(data) ? data : []);
        } catch (err: any) {
            const status = err?.response?.status;
            if (status === 401) {
                router.replace("/login");
                return;
            }
            if (status === 403) {
                setError(
                    "บัญชีนี้ไม่มีสิทธิ์เข้าถึงระบบหลังบ้าน (เฉพาะบัญชี ADMIN เท่านั้น)"
                );
            } else {
                setError(
                    err?.response?.data?.message ??
                        err?.message ??
                        "ไม่สามารถโหลดรายการสินค้าได้"
                );
            }
        } finally {
            setLoading(false);
        }
    }, [statusFilter, categoryFilter, appliedSearch, router]);

    useEffect(() => {
        void fetchProducts();
    }, [fetchProducts]);

    function toggleExpand(productId: string) {
        setExpandedIds((prev) => ({
            ...prev,
            [productId]: !prev[productId],
        }));
    }

    async function handleToggleProductActive(product: AdminProduct) {
        const nextActive = !product.isActive;
        setTogglingProductId(product.id);
        setError("");
        try {
            const { data } = await axios.put<AdminProduct>(
                `/api/product/update/${product.id}`,
                { isActive: nextActive }
            );
            setProducts((prev) =>
                prev
                    .map((p) => (p.id === product.id ? { ...p, ...data } : p))
                    .filter((p) => {
                        if (statusFilter === "true") return p.isActive;
                        if (statusFilter === "false") return !p.isActive;
                        return true;
                    })
            );
        } catch (err: any) {
            setError(
                err?.response?.data?.message ??
                    err?.message ??
                    "ไม่สามารถเปลี่ยนสถานะสินค้าได้"
            );
        } finally {
            setTogglingProductId(null);
        }
    }

    async function handleToggleVariantActive(product: AdminProduct, variant: Variant) {
        const nextActive = variant.isActive === false;
        setTogglingVariantId(variant.id);
        setError("");
        try {
            const { data } = await axios.put<AdminProduct>(
                `/api/product/update/${product.id}`,
                {
                    variants: [
                        {
                            id: variant.id,
                            price: normalizePriceForApi(variant.price),
                            imageUrl: variant.imageUrl ?? null,
                            color: variant.color,
                            size: variant.size,
                            unit: variant.unit ?? "ตัว",
                            isActive: nextActive,
                        },
                    ],
                }
            );
            setProducts((prev) =>
                prev.map((p) => (p.id === product.id ? { ...p, ...data } : p))
            );
        } catch (err: any) {
            setError(
                err?.response?.data?.message ??
                    err?.message ??
                    "ไม่สามารถเปลี่ยนสถานะ Variant ได้"
            );
        } finally {
            setTogglingVariantId(null);
        }
    }

    const totalActiveProducts = products.filter((p) => p.isActive).length;

    return (
        <div className="admin-products-page">
            {/* Header */}
            <div className="admin-header">
                <div>
                    <p>PRODUCT MANAGEMENT</p>
                    <h1>จัดการสินค้าทั้งหมด</h1>
                </div>
                <div className="admin-header-actions">
                    <button
                        type="button"
                        className="orders-refresh-btn"
                        onClick={() => void fetchProducts()}
                        disabled={loading}
                    >
                        <ArrowPathIcon className={loading ? "spin" : ""} />
                        <span>รีเฟรช</span>
                    </button>
                    <Link href="/admin/products/new" className="solid-button admin-add-btn">
                        <PlusIcon /> เพิ่มสินค้าใหม่
                    </Link>
                </div>
            </div>

            {/* Filter Toolbar */}
            <div className="admin-toolbar">
                <div className="orders-search-wrap admin-search-input">
                    <MagnifyingGlassIcon />
                    <input
                        type="text"
                        placeholder="ค้นหาชื่อสินค้า…"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        aria-label="ค้นหาชื่อสินค้า"
                    />
                    {searchInput && (
                        <button
                            type="button"
                            className="admin-clear-search"
                            onClick={() => setSearchInput("")}
                            aria-label="ล้างคำค้นหา"
                        >
                            <XMarkIcon />
                        </button>
                    )}
                </div>

                <select
                    className="admin-filter-select"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    aria-label="กรองตามหมวดหมู่"
                >
                    <option value="">ทุกหมวดหมู่</option>
                    {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                            {cat.nameTh} ({cat.nameEn})
                        </option>
                    ))}
                </select>

                <div className="admin-status-pills" role="group" aria-label="กรองตามสถานะสินค้า">
                    {(
                        [
                            { key: "all", label: "ทั้งหมด" },
                            { key: "true", label: "เปิดขาย" },
                            { key: "false", label: "ปิดใช้งาน" },
                        ] as { key: StatusFilter; label: string }[]
                    ).map((opt) => (
                        <button
                            key={opt.key}
                            type="button"
                            className={`admin-pill-btn ${
                                statusFilter === opt.key ? "active" : ""
                            }`}
                            onClick={() => setStatusFilter(opt.key)}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {error && (
                <div className="cart-alert" role="alert" style={{ marginBottom: 20 }}>
                    <span>{error}</span>
                    <button
                        type="button"
                        onClick={() => setError("")}
                        aria-label="ปิดแจ้งเตือน"
                    >
                        <XMarkIcon />
                    </button>
                </div>
            )}

            {/* Data Table */}
            <div className="data-table">
                <div className="table-top">
                    <h2>รายการสินค้า ({products.length})</h2>
                    <span>
                        เปิดขาย {totalActiveProducts} · ปิดใช้งาน{" "}
                        {products.length - totalActiveProducts}
                    </span>
                </div>

                {loading && products.length === 0 ? (
                    <div className="admin-table-empty">
                        <p>กำลังโหลดรายการสินค้า…</p>
                    </div>
                ) : products.length === 0 ? (
                    <div className="admin-table-empty">
                        <h3>ไม่พบรายการสินค้า</h3>
                        <p>
                            {appliedSearch || categoryFilter || statusFilter !== "all"
                                ? "ลองปรับตัวกรองหรือล้างคำค้นหา"
                                : "เริ่มต้นเพิ่มสินค้าชิ้นแรกของคุณได้เลย"}
                        </p>
                        {appliedSearch || categoryFilter || statusFilter !== "all" ? (
                            <button
                                type="button"
                                className="outline-button"
                                onClick={() => {
                                    setSearchInput("");
                                    setAppliedSearch("");
                                    setCategoryFilter("");
                                    setStatusFilter("all");
                                }}
                            >
                                ล้างตัวกรองทั้งหมด
                            </button>
                        ) : (
                            <Link href="/admin/products/new" className="solid-button">
                                <PlusIcon /> เพิ่มสินค้าใหม่
                            </Link>
                        )}
                    </div>
                ) : (
                    <div className="table-scroll">
                        <table>
                            <thead>
                                <tr>
                                    <th>สินค้า</th>
                                    <th>หมวดหมู่</th>
                                    <th>VARIANTS</th>
                                    <th>ช่วงราคา</th>
                                    <th>สถานะสินค้า</th>
                                    <th style={{ textAlign: "right" }}>จัดการ</th>
                                </tr>
                            </thead>
                            <tbody>
                                {products.map((product) => {
                                    const variants = product.variants ?? [];
                                    const activeVariants = variants.filter(
                                        (v) => v.isActive !== false
                                    ).length;
                                    const isExpanded = Boolean(expandedIds[product.id]);
                                    const isToggling = togglingProductId === product.id;
                                    const productThumb = resolveProductThumbnail(product);
                                    const productFallback = resolveFallbackProductImage(
                                        product.name,
                                        product.category?.slug ?? product.category?.nameEn
                                    );

                                    return (
                                        <Fragment key={product.id}>
                                            <tr
                                                className={
                                                    !product.isActive
                                                        ? "admin-row-inactive"
                                                        : ""
                                                }
                                            >
                                                <td>
                                                    <div className="admin-product-cell-with-img">
                                                        <img
                                                            src={productThumb}
                                                            alt={product.name}
                                                            className="admin-product-thumb"
                                                            loading="lazy"
                                                            onError={(e) => {
                                                                const target = e.currentTarget;
                                                                if (!target.src.endsWith(productFallback)) {
                                                                    target.src = productFallback;
                                                                }
                                                            }}
                                                        />
                                                        <div className="admin-product-cell">
                                                            <strong>{product.name}</strong>
                                                            {product.description && (
                                                                <small className="admin-desc-clamp">
                                                                    {product.description}
                                                                </small>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className="admin-cat-tag">
                                                        {product.category?.nameTh ?? "-"}
                                                    </span>
                                                </td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="admin-expand-btn"
                                                        onClick={() =>
                                                            toggleExpand(product.id)
                                                        }
                                                    >
                                                        <span>
                                                            {activeVariants}/{variants.length}{" "}
                                                            เปิดขาย
                                                        </span>
                                                        {isExpanded ? (
                                                            <ChevronUpIcon />
                                                        ) : (
                                                            <ChevronDownIcon />
                                                        )}
                                                    </button>
                                                </td>
                                                <td>
                                                    <span className="admin-mono-val">
                                                        {formatPriceRange(variants)}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="admin-status-cell">
                                                        <button
                                                            type="button"
                                                            role="switch"
                                                            aria-checked={product.isActive}
                                                            aria-label={`สลับสถานะ ${product.name}`}
                                                            className={`admin-switch ${
                                                                product.isActive
                                                                    ? "is-on"
                                                                    : ""
                                                            }`}
                                                            disabled={isToggling}
                                                            onClick={() =>
                                                                void handleToggleProductActive(
                                                                    product
                                                                )
                                                            }
                                                        >
                                                            <span className="admin-switch-thumb" />
                                                        </button>
                                                        <span
                                                            className={`admin-status-badge ${
                                                                product.isActive
                                                                    ? "is-active"
                                                                    : "is-inactive"
                                                            }`}
                                                        >
                                                            {product.isActive
                                                                ? "เปิดขาย"
                                                                : "ปิดใช้งาน"}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td style={{ textAlign: "right" }}>
                                                    <div className="admin-row-actions">
                                                        <Link
                                                            href={`/admin/products/${product.id}/edit`}
                                                            className="admin-edit-link"
                                                        >
                                                            <PencilSquareIcon />
                                                            <span>แก้ไข</span>
                                                        </Link>
                                                    </div>
                                                </td>
                                            </tr>

                                            {/* Expandable Variant Sub-panel */}
                                            {isExpanded && (
                                                <tr className="admin-variant-expand-row">
                                                    <td colSpan={6}>
                                                        <div className="admin-variant-subpanel">
                                                            <div className="admin-variant-subpanel-head">
                                                                <span>
                                                                    VARIANTS ของ {product.name} (
                                                                    {variants.length} รายการ)
                                                                </span>
                                                                <Link
                                                                    href={`/admin/products/${product.id}/edit`}
                                                                    className="table-action"
                                                                >
                                                                    แก้ไขรายละเอียด / เพิ่ม Variant →
                                                                </Link>
                                                            </div>

                                                            {variants.length === 0 ? (
                                                                <p className="admin-subpanel-empty">
                                                                    ยังไม่มี Variant สำหรับสินค้านี้
                                                                </p>
                                                            ) : (
                                                                <div className="admin-subvariant-grid">
                                                                    {variants.map((variant) => {
                                                                        const vActive =
                                                                            variant.isActive !==
                                                                            false;
                                                                        const vToggling =
                                                                            togglingVariantId ===
                                                                            variant.id;
                                                                        const variantThumb =
                                                                            resolveVariantImage(
                                                                                product,
                                                                                variant
                                                                            );
                                                                        return (
                                                                            <div
                                                                                key={variant.id}
                                                                                className={`admin-subvariant-card ${
                                                                                    !vActive
                                                                                        ? "is-inactive"
                                                                                        : ""
                                                                                }`}
                                                                            >
                                                                                <img
                                                                                    src={variantThumb}
                                                                                    alt={`${product.name} - ${variant.color} ${variant.size}`}
                                                                                    className="admin-subvariant-thumb"
                                                                                    loading="lazy"
                                                                                    onError={(e) => {
                                                                                        const target =
                                                                                            e.currentTarget;
                                                                                        if (
                                                                                            !target.src.endsWith(
                                                                                                productFallback
                                                                                            )
                                                                                        ) {
                                                                                            target.src =
                                                                                                productFallback;
                                                                                        }
                                                                                    }}
                                                                                />
                                                                                <div className="admin-subvariant-info">
                                                                                    <strong className="admin-subvariant-title">
                                                                                        <span
                                                                                            className="admin-color-dot sm"
                                                                                            style={{
                                                                                                background:
                                                                                                    tone(
                                                                                                        variant.color
                                                                                                    ),
                                                                                            }}
                                                                                        />
                                                                                        {
                                                                                            variant.color
                                                                                        }{" "}
                                                                                        /{" "}
                                                                                        {
                                                                                            variant.size
                                                                                        }
                                                                                    </strong>
                                                                                    <small>
                                                                                        {variant.sku ??
                                                                                            "-"}
                                                                                        {" · "}
                                                                                        {money(
                                                                                            variant.price
                                                                                        )}
                                                                                        /
                                                                                        {variant.unit ??
                                                                                            "ตัว"}
                                                                                    </small>
                                                                                </div>
                                                                                <button
                                                                                    type="button"
                                                                                    role="switch"
                                                                                    aria-checked={
                                                                                        vActive
                                                                                    }
                                                                                    aria-label={`สลับสถานะ ${variant.color} ${variant.size}`}
                                                                                    className={`admin-switch ${
                                                                                        vActive
                                                                                            ? "is-on"
                                                                                            : ""
                                                                                    }`}
                                                                                    disabled={
                                                                                        vToggling
                                                                                    }
                                                                                    onClick={() =>
                                                                                        void handleToggleVariantActive(
                                                                                            product,
                                                                                            variant
                                                                                        )
                                                                                    }
                                                                                >
                                                                                    <span className="admin-switch-thumb" />
                                                                                </button>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
