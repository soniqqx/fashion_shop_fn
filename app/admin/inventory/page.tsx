/**
 * app/admin/inventory/page.tsx
 * หน้าจัดการคลังสินค้า (Inventory Management) ฝั่ง Admin
 * - Tab 1: สต็อกสินค้าปัจจุบัน (ดูยอดคงเหลือ กรองสินค้าใกล้หมด/หมดสต็อก ปรับสต็อกรับเข้า-จ่ายออก ดูประวัติรายชิ้น)
 * - Tab 2: ประวัติการเคลื่อนไหวสต็อกทั้งหมด (Inventory Transactions Log)
 * - Tab 3: จัดการเหตุผลการปรับสต็อก (Inventory Reasons)
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
    AdjustmentsHorizontalIcon,
    ArrowDownLeftIcon,
    ArrowPathIcon,
    ArrowUpRightIcon,
    ClockIcon,
    MagnifyingGlassIcon,
    PlusIcon,
    XMarkIcon,
} from "@heroicons/react/24/outline";
import { money, tone } from "../../../components/ProductCard";
import {
    resolveFallbackProductImage,
    resolveVariantImage,
} from "../../../lib/productImages";
import {
    AdminProduct,
    InventoryDetail,
    InventoryReason,
    InventoryRecord,
    InventoryTransactionItem,
    InventoryTransactionType,
    Variant,
} from "../../../lib/types";

type InventoryTab = "stock" | "transactions" | "reasons";
type StockLevelFilter = "all" | "in_stock" | "low" | "out";

const LOW_STOCK_THRESHOLD = 10;

type EnrichedInventoryRow = InventoryRecord & {
    variant?: Variant;
    product?: AdminProduct;
};

function formatDateTime(iso?: string | null): string {
    if (!iso) return "-";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleString("th-TH", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function getStockStatus(qty: number): { label: string; className: string } {
    if (qty <= 0) {
        return { label: "หมดสต็อก", className: "inv-badge-out" };
    }
    if (qty <= LOW_STOCK_THRESHOLD) {
        return { label: "ใกล้หมด", className: "inv-badge-low" };
    }
    return { label: "พร้อมขาย", className: "inv-badge-ok" };
}

export default function AdminInventoryPage() {
    const router = useRouter();

    const [activeTab, setActiveTab] = useState<InventoryTab>("stock");

    // Core data
    const [inventories, setInventories] = useState<InventoryRecord[]>([]);
    const [products, setProducts] = useState<AdminProduct[]>([]);
    const [transactions, setTransactions] = useState<InventoryTransactionItem[]>([]);
    const [reasons, setReasons] = useState<InventoryReason[]>([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [successMsg, setSuccessMsg] = useState("");

    // Tab 1 (Stock) filters
    const [searchQuery, setSearchQuery] = useState("");
    const [stockFilter, setStockFilter] = useState<StockLevelFilter>("all");
    const [categoryFilter, setCategoryFilter] = useState("");

    // Tab 2 (Transactions) filters
    const [txTypeFilter, setTxTypeFilter] = useState<"all" | InventoryTransactionType>("all");
    const [txReasonFilter, setTxReasonFilter] = useState("");
    const [txSearch, setTxSearch] = useState("");

    // Adjust Stock Modal state
    const [adjustTarget, setAdjustTarget] = useState<EnrichedInventoryRow | null>(null);
    const [adjustType, setAdjustType] = useState<InventoryTransactionType>("IN");
    const [adjustReasonId, setAdjustReasonId] = useState("");
    const [adjustQty, setAdjustQty] = useState("1");
    const [adjustUnit, setAdjustUnit] = useState("ตัว");
    const [adjustNote, setAdjustNote] = useState("");
    const [adjustSubmitting, setAdjustSubmitting] = useState(false);
    const [adjustError, setAdjustError] = useState("");

    // Detail & Recent Transactions Modal state
    const [detailData, setDetailData] = useState<InventoryDetail | null>(null);
    const [detailProduct, setDetailProduct] = useState<AdminProduct | undefined>(undefined);
    const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);

    // Tab 3 (Reasons) create form
    const [newReasonCode, setNewReasonCode] = useState("");
    const [newReasonName, setNewReasonName] = useState("");
    const [newReasonType, setNewReasonType] = useState<InventoryTransactionType>("IN");
    const [creatingReason, setCreatingReason] = useState(false);
    const [togglingReasonId, setTogglingReasonId] = useState<string | null>(null);

    const fetchAllData = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [invRes, prodRes, txRes, reasonRes] = await Promise.all([
                axios.get<InventoryRecord[]>("/api/inventory/find-all"),
                axios.get<AdminProduct[]>("/api/product/admin/find-all"),
                axios.get<InventoryTransactionItem[]>("/api/inventory-transaction/find-all"),
                axios.get<InventoryReason[]>("/api/inventory-reason/find-all"),
            ]);

            setInventories(Array.isArray(invRes.data) ? invRes.data : []);
            setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
            setTransactions(Array.isArray(txRes.data) ? txRes.data : []);
            setReasons(Array.isArray(reasonRes.data) ? reasonRes.data : []);
        } catch (err: any) {
            const status = err?.response?.status;
            if (status === 401) {
                router.replace("/login");
                return;
            }
            if (status === 403) {
                setError(
                    "บัญชีนี้ไม่มีสิทธิ์เข้าถึงการจัดการคลังสินค้า (เฉพาะบัญชี ADMIN เท่านั้น)"
                );
            } else {
                setError(
                    err?.response?.data?.message ??
                        err?.message ??
                        "ไม่สามารถโหลดข้อมูลคลังสินค้าได้"
                );
            }
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        void fetchAllData();
    }, [fetchAllData]);

    // Map variantId -> { variant, product }
    const variantLookup = useMemo(() => {
        const map = new Map<string, { variant: Variant; product: AdminProduct }>();
        for (const product of products) {
            for (const variant of product.variants ?? []) {
                map.set(variant.id, { variant, product });
            }
        }
        return map;
    }, [products]);

    // Map reasonId -> reason
    const reasonMap = useMemo(() => {
        const map = new Map<string, InventoryReason>();
        for (const r of reasons) {
            map.set(r.id, r);
        }
        return map;
    }, [reasons]);

    // Enriched inventory rows
    const enrichedRows: EnrichedInventoryRow[] = useMemo(() => {
        return inventories
            .map((inv) => {
                const match = variantLookup.get(inv.variantId);
                return {
                    ...inv,
                    variant: match?.variant,
                    product: match?.product,
                };
            })
            .sort((a, b) => {
                const nameA = a.product?.name ?? "";
                const nameB = b.product?.name ?? "";
                if (nameA !== nameB) return nameA.localeCompare(nameB);
                return (a.variant?.sku ?? "").localeCompare(b.variant?.sku ?? "");
            });
    }, [inventories, variantLookup]);

    // Categories available from products
    const availableCategories = useMemo(() => {
        const map = new Map<string, { id: string; nameTh: string; nameEn: string }>();
        for (const p of products) {
            if (p.category?.id) {
                map.set(p.category.id, {
                    id: p.category.id,
                    nameTh: p.category.nameTh,
                    nameEn: p.category.nameEn,
                });
            }
        }
        return Array.from(map.values());
    }, [products]);

    // KPI Metrics
    const metrics = useMemo(() => {
        let totalUnits = 0;
        let lowCount = 0;
        let outCount = 0;
        for (const row of enrichedRows) {
            totalUnits += row.quantity;
            if (row.quantity <= 0) {
                outCount += 1;
            } else if (row.quantity <= LOW_STOCK_THRESHOLD) {
                lowCount += 1;
            }
        }
        return {
            totalSkus: enrichedRows.length,
            totalUnits,
            lowCount,
            outCount,
        };
    }, [enrichedRows]);

    // Filtered stock rows
    const filteredStockRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return enrichedRows.filter((row) => {
            if (stockFilter === "out" && row.quantity > 0) return false;
            if (
                stockFilter === "low" &&
                (row.quantity <= 0 || row.quantity > LOW_STOCK_THRESHOLD)
            ) {
                return false;
            }
            if (stockFilter === "in_stock" && row.quantity <= LOW_STOCK_THRESHOLD) {
                return false;
            }
            if (categoryFilter && row.product?.categoryId !== categoryFilter) {
                return false;
            }
            if (!q) return true;
            const hay = [
                row.product?.name,
                row.variant?.sku,
                row.variant?.color,
                row.variant?.size,
                row.product?.category?.nameTh,
                row.id,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return hay.includes(q);
        });
    }, [enrichedRows, stockFilter, categoryFilter, searchQuery]);

    // Filtered transactions (newest first)
    const filteredTransactions = useMemo(() => {
        const q = txSearch.trim().toLowerCase();
        return [...transactions]
            .sort(
                (a, b) =>
                    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            )
            .filter((tx) => {
                if (txTypeFilter !== "all" && tx.type !== txTypeFilter) return false;
                if (txReasonFilter && tx.reasonId !== txReasonFilter) return false;
                if (!q) return true;
                const variantId = tx.inventory?.variantId;
                const lookup = variantId ? variantLookup.get(variantId) : undefined;
                const hay = [
                    lookup?.product.name,
                    tx.inventory?.variant?.sku ?? lookup?.variant.sku,
                    tx.inventory?.variant?.color ?? lookup?.variant.color,
                    tx.reason?.name,
                    tx.reason?.code,
                    tx.note,
                    tx.orderId,
                    tx.user?.username,
                    tx.user?.email,
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();
                return hay.includes(q);
            });
    }, [transactions, txTypeFilter, txReasonFilter, txSearch, variantLookup]);

    // Active reasons matching adjustType
    const activeReasonsForType = useMemo(
        () => reasons.filter((r) => r.isActive && r.transactionType === adjustType),
        [reasons, adjustType]
    );

    // Sync adjustReasonId when adjustType changes
    useEffect(() => {
        if (!adjustTarget) return;
        const stillValid = activeReasonsForType.some((r) => r.id === adjustReasonId);
        if (!stillValid) {
            setAdjustReasonId(activeReasonsForType[0]?.id ?? "");
        }
    }, [adjustType, activeReasonsForType, adjustReasonId, adjustTarget]);

    function openAdjustModal(row: EnrichedInventoryRow, defaultType: InventoryTransactionType = "IN") {
        setAdjustTarget(row);
        setAdjustType(defaultType);
        const matchingReasons = reasons.filter(
            (r) => r.isActive && r.transactionType === defaultType
        );
        setAdjustReasonId(matchingReasons[0]?.id ?? "");
        setAdjustQty("1");
        setAdjustUnit(row.variant?.unit ?? "ตัว");
        setAdjustNote("");
        setAdjustError("");
    }

    async function handleSubmitAdjustment(e: React.FormEvent) {
        e.preventDefault();
        if (!adjustTarget) return;
        setAdjustError("");

        const qtyNum = Number(adjustQty);
        if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
            setAdjustError("จำนวนต้องเป็นเลขจำนวนเต็มมากกว่า 0");
            return;
        }
        if (!adjustReasonId) {
            setAdjustError("กรุณาเลือกเหตุผลในการปรับสต็อก");
            return;
        }
        if (!adjustUnit.trim() || adjustUnit.trim().length > 30) {
            setAdjustError("กรุณาระบุหน่วยนับ (ไม่เกิน 30 ตัวอักษร)");
            return;
        }
        if (adjustType === "OUT" && qtyNum > adjustTarget.quantity) {
            setAdjustError(
                `สต็อกคงเหลือไม่เพียงพอ (คงเหลือ ${adjustTarget.quantity} ${adjustUnit.trim()})`
            );
            return;
        }

        setAdjustSubmitting(true);
        try {
            await axios.post("/api/inventory-transaction/create", {
                inventoryId: adjustTarget.id,
                reasonId: adjustReasonId,
                quantity: qtyNum,
                inputUnitName: adjustUnit.trim(),
                ...(adjustNote.trim() ? { note: adjustNote.trim() } : {}),
            });

            const targetName = adjustTarget.product?.name ?? adjustTarget.variant?.sku ?? "สินค้า";
            setSuccessMsg(
                `${adjustType === "IN" ? "รับเข้า" : "จ่ายออก"}สต็อก "${targetName}" จำนวน ${qtyNum} ${adjustUnit.trim()} เรียบร้อยแล้ว`
            );
            setAdjustTarget(null);
            await fetchAllData();
        } catch (err: any) {
            setAdjustError(
                err?.response?.data?.message ??
                    err?.message ??
                    "ไม่สามารถบันทึกการปรับสต็อกได้"
            );
        } finally {
            setAdjustSubmitting(false);
        }
    }

    async function handleOpenDetail(row: EnrichedInventoryRow) {
        setDetailLoadingId(row.id);
        setError("");
        try {
            const { data } = await axios.get<InventoryDetail>(
                `/api/inventory/find-by-id/${row.id}`
            );
            setDetailData(data);
            setDetailProduct(row.product);
        } catch (err: any) {
            setError(
                err?.response?.data?.message ??
                    err?.message ??
                    "ไม่สามารถโหลดประวัติสต็อกของรายการนี้ได้"
            );
        } finally {
            setDetailLoadingId(null);
        }
    }

    async function handleCreateReason(e: React.FormEvent) {
        e.preventDefault();
        setError("");
        setSuccessMsg("");

        const formattedCode = newReasonCode.trim().toUpperCase();
        const trimmedName = newReasonName.trim();

        if (formattedCode.length < 2 || !/^[A-Z0-9_]+$/.test(formattedCode)) {
            setError("รหัสเหตุผล (Code) ต้องเป็นตัวพิมพ์ใหญ่ ตัวเลข หรือ _ อย่างน้อย 2 ตัวอักษร (เช่น RESTOCK_IN)");
            return;
        }
        if (trimmedName.length < 2) {
            setError("ชื่อเหตุผลต้องมีความยาวอย่างน้อย 2 ตัวอักษร");
            return;
        }

        setCreatingReason(true);
        try {
            await axios.post("/api/inventory-reason/create", {
                code: formattedCode,
                name: trimmedName,
                transactionType: newReasonType,
            });
            setNewReasonCode("");
            setNewReasonName("");
            setSuccessMsg(`เพิ่มเหตุผล "${trimmedName}" (${formattedCode}) เรียบร้อยแล้ว`);
            await fetchAllData();
        } catch (err: any) {
            setError(
                err?.response?.data?.message ??
                    err?.message ??
                    "ไม่สามารถสร้างเหตุผลการปรับสต็อกได้"
            );
        } finally {
            setCreatingReason(false);
        }
    }

    async function handleToggleReasonActive(reason: InventoryReason) {
        setTogglingReasonId(reason.id);
        setError("");
        try {
            await axios.put(`/api/inventory-reason/update/${reason.id}`, {
                isActive: !reason.isActive,
            });
            setReasons((prev) =>
                prev.map((r) =>
                    r.id === reason.id ? { ...r, isActive: !r.isActive } : r
                )
            );
        } catch (err: any) {
            setError(
                err?.response?.data?.message ??
                    err?.message ??
                    "ไม่สามารถอัปเดตสถานะเหตุผลได้"
            );
        } finally {
            setTogglingReasonId(null);
        }
    }

    const previewQtyNum = Number(adjustQty);
    const previewAfterQty =
        adjustTarget && Number.isInteger(previewQtyNum) && previewQtyNum > 0
            ? adjustType === "IN"
                ? adjustTarget.quantity + previewQtyNum
                : adjustTarget.quantity - previewQtyNum
            : null;

    return (
        <div className="admin-inventory-page">
            {/* Header */}
            <div className="admin-header">
                <div>
                    <p>INVENTORY MANAGEMENT</p>
                    <h1>จัดการคลังสินค้า (Inventory)</h1>
                </div>
                <div className="admin-header-actions">
                    <button
                        type="button"
                        className="orders-refresh-btn"
                        onClick={() => void fetchAllData()}
                        disabled={loading}
                    >
                        <ArrowPathIcon className={loading ? "spin" : ""} />
                        <span>รีเฟรช</span>
                    </button>
                    <Link href="/admin/products" className="outline-button admin-sm-btn">
                        ไปหน้าจัดการสินค้า
                    </Link>
                </div>
            </div>

            {/* KPI Summary Cards */}
            <div className="inv-kpi-grid">
                <button
                    type="button"
                    className={`inv-kpi-card ${
                        activeTab === "stock" && stockFilter === "all" ? "selected" : ""
                    }`}
                    onClick={() => {
                        setActiveTab("stock");
                        setStockFilter("all");
                    }}
                >
                    <span>จำนวน SKU ในคลัง</span>
                    <strong>{metrics.totalSkus.toLocaleString()}</strong>
                    <small>ตัวเลือกสินค้าทั้งหมด</small>
                </button>

                <div className="inv-kpi-card">
                    <span>สต็อกรวมทุกชิ้น</span>
                    <strong>{metrics.totalUnits.toLocaleString()}</strong>
                    <small>ชิ้นพร้อมจำหน่ายรวม</small>
                </div>

                <button
                    type="button"
                    className={`inv-kpi-card is-warning ${
                        activeTab === "stock" && stockFilter === "low" ? "selected" : ""
                    }`}
                    onClick={() => {
                        setActiveTab("stock");
                        setStockFilter("low");
                    }}
                >
                    <span>สินค้าใกล้หมด (≤ {LOW_STOCK_THRESHOLD})</span>
                    <strong>{metrics.lowCount.toLocaleString()}</strong>
                    <small>คลิกเพื่อกรองรายการใกล้หมด</small>
                </button>

                <button
                    type="button"
                    className={`inv-kpi-card is-danger ${
                        activeTab === "stock" && stockFilter === "out" ? "selected" : ""
                    }`}
                    onClick={() => {
                        setActiveTab("stock");
                        setStockFilter("out");
                    }}
                >
                    <span>สินค้าหมดสต็อก (0)</span>
                    <strong>{metrics.outCount.toLocaleString()}</strong>
                    <small>คลิกเพื่อกรองรายการที่หมด</small>
                </button>
            </div>

            {/* Alerts */}
            {error && (
                <div className="cart-alert" role="alert" style={{ marginBottom: 18 }}>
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
            {successMsg && (
                <div className="admin-success-banner inv-success-row" role="status">
                    <span>{successMsg}</span>
                    <button
                        type="button"
                        onClick={() => setSuccessMsg("")}
                        aria-label="ปิดข้อความ"
                    >
                        <XMarkIcon />
                    </button>
                </div>
            )}

            {/* Main Tabs */}
            <div className="orders-tabs" role="tablist" aria-label="หมวดหมู่การจัดการคลังสินค้า">
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "stock"}
                    className={`orders-tab-btn ${activeTab === "stock" ? "active" : ""}`}
                    onClick={() => setActiveTab("stock")}
                >
                    <span>คลังสินค้าปัจจุบัน</span>
                    <b className="orders-tab-count">{enrichedRows.length}</b>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "transactions"}
                    className={`orders-tab-btn ${
                        activeTab === "transactions" ? "active" : ""
                    }`}
                    onClick={() => setActiveTab("transactions")}
                >
                    <span>ประวัติเคลื่อนไหวสต็อก (Transactions)</span>
                    <b className="orders-tab-count">{transactions.length}</b>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "reasons"}
                    className={`orders-tab-btn ${activeTab === "reasons" ? "active" : ""}`}
                    onClick={() => setActiveTab("reasons")}
                >
                    <span>เหตุผลการปรับสต็อก (Reasons)</span>
                    <b className="orders-tab-count">{reasons.length}</b>
                </button>
            </div>

            {/* ============================================================
                TAB 1: STOCK OVERVIEW
               ============================================================ */}
            {activeTab === "stock" && (
                <>
                    <div className="admin-toolbar">
                        <div className="orders-search-wrap admin-search-input">
                            <MagnifyingGlassIcon />
                            <input
                                type="text"
                                placeholder="ค้นหาชื่อสินค้า, SKU, สี หรือไซส์…"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                aria-label="ค้นหาคลังสินค้า"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    className="admin-clear-search"
                                    onClick={() => setSearchQuery("")}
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
                            {availableCategories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                    {cat.nameTh} ({cat.nameEn})
                                </option>
                            ))}
                        </select>

                        <div className="admin-status-pills" role="group" aria-label="กรองระดับสต็อก">
                            {(
                                [
                                    { key: "all", label: "ทั้งหมด" },
                                    { key: "in_stock", label: "พร้อมขาย" },
                                    { key: "low", label: "ใกล้หมด" },
                                    { key: "out", label: "หมดสต็อก" },
                                ] as { key: StockLevelFilter; label: string }[]
                            ).map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    className={`admin-pill-btn ${
                                        stockFilter === opt.key ? "active" : ""
                                    }`}
                                    onClick={() => setStockFilter(opt.key)}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="data-table">
                        <div className="table-top">
                            <h2>รายการสต็อกตาม Variant ({filteredStockRows.length})</h2>
                            <span>
                                คลิก “ปรับสต็อก” เพื่อรับเข้าหรือจ่ายออกพร้อมบันทึกประวัติอัตโนมัติ
                            </span>
                        </div>

                        {loading && enrichedRows.length === 0 ? (
                            <div className="admin-table-empty">
                                <p>กำลังโหลดข้อมูลคลังสินค้า…</p>
                            </div>
                        ) : filteredStockRows.length === 0 ? (
                            <div className="admin-table-empty">
                                <h3>ไม่พบรายการสต็อก</h3>
                                <p>ลองปรับตัวกรองระดับสต็อกหรือล้างคำค้นหา</p>
                                <button
                                    type="button"
                                    className="outline-button"
                                    onClick={() => {
                                        setSearchQuery("");
                                        setCategoryFilter("");
                                        setStockFilter("all");
                                    }}
                                >
                                    ล้างตัวกรองทั้งหมด
                                </button>
                            </div>
                        ) : (
                            <div className="table-scroll">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>สินค้า / VARIANT</th>
                                            <th>SKU</th>
                                            <th>หมวดหมู่</th>
                                            <th>ราคา</th>
                                            <th>คงเหลือ</th>
                                            <th>อัปเดตล่าสุด</th>
                                            <th style={{ textAlign: "right" }}>จัดการ</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredStockRows.map((row) => {
                                            const stockMeta = getStockStatus(row.quantity);
                                            const thumbSrc = resolveVariantImage(
                                                row.product,
                                                row.variant
                                            );
                                            const fallbackSrc = resolveFallbackProductImage(
                                                row.product?.name,
                                                row.product?.category?.slug
                                            );
                                            const variantInactive =
                                                row.variant?.isActive === false ||
                                                row.product?.isActive === false;

                                            return (
                                                <tr
                                                    key={row.id}
                                                    className={
                                                        variantInactive ? "admin-row-inactive" : ""
                                                    }
                                                >
                                                    <td>
                                                        <div className="admin-product-cell-with-img">
                                                            <img
                                                                src={thumbSrc}
                                                                alt={row.product?.name ?? "Variant"}
                                                                className="admin-subvariant-thumb"
                                                                loading="lazy"
                                                                onError={(e) => {
                                                                    const target = e.currentTarget;
                                                                    if (
                                                                        !target.src.endsWith(
                                                                            fallbackSrc
                                                                        )
                                                                    ) {
                                                                        target.src = fallbackSrc;
                                                                    }
                                                                }}
                                                            />
                                                            <div>
                                                                <strong>
                                                                    {row.product?.name ??
                                                                        "ไม่พบชื่อสินค้า"}
                                                                </strong>
                                                                <small className="admin-subvariant-title">
                                                                    <span
                                                                        className="admin-color-dot sm"
                                                                        style={{
                                                                            background: tone(
                                                                                row.variant
                                                                                    ?.color ??
                                                                                    "Beige"
                                                                            ),
                                                                        }}
                                                                    />
                                                                    {row.variant?.color ?? "-"} /{" "}
                                                                    {row.variant?.size ?? "-"}
                                                                    {variantInactive && (
                                                                        <span className="inv-muted-tag">
                                                                            ปิดใช้งาน
                                                                        </span>
                                                                    )}
                                                                </small>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <code className="admin-sku-pill">
                                                            {row.variant?.sku ??
                                                                row.variantId.slice(0, 8)}
                                                        </code>
                                                    </td>
                                                    <td>
                                                        <span className="admin-cat-tag">
                                                            {row.product?.category?.nameTh ?? "-"}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span className="admin-mono-val">
                                                            {row.variant
                                                                ? money(row.variant.price)
                                                                : "-"}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <div className="inv-qty-cell">
                                                            <strong className="inv-qty-num">
                                                                {row.quantity.toLocaleString()}{" "}
                                                                <small>
                                                                    {row.variant?.unit ?? "ชิ้น"}
                                                                </small>
                                                            </strong>
                                                            <span
                                                                className={`inv-stock-badge ${stockMeta.className}`}
                                                            >
                                                                {stockMeta.label}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className="inv-date-text">
                                                            {formatDateTime(row.updatedAt)}
                                                        </span>
                                                    </td>
                                                    <td style={{ textAlign: "right" }}>
                                                        <div className="admin-row-actions">
                                                            <button
                                                                type="button"
                                                                className="admin-edit-link inv-adjust-btn"
                                                                onClick={() =>
                                                                    openAdjustModal(row, "IN")
                                                                }
                                                            >
                                                                <AdjustmentsHorizontalIcon />
                                                                <span>ปรับสต็อก</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="admin-edit-link"
                                                                disabled={
                                                                    detailLoadingId === row.id
                                                                }
                                                                onClick={() =>
                                                                    void handleOpenDetail(row)
                                                                }
                                                            >
                                                                <ClockIcon />
                                                                <span>
                                                                    {detailLoadingId === row.id
                                                                        ? "…"
                                                                        : "ประวัติ"}
                                                                </span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* ============================================================
                TAB 2: TRANSACTIONS LOG
               ============================================================ */}
            {activeTab === "transactions" && (
                <>
                    <div className="admin-toolbar">
                        <div className="orders-search-wrap admin-search-input">
                            <MagnifyingGlassIcon />
                            <input
                                type="text"
                                placeholder="ค้นหาสินค้า, SKU, เหตุผล, Order ID หรือหมายเหตุ…"
                                value={txSearch}
                                onChange={(e) => setTxSearch(e.target.value)}
                                aria-label="ค้นหาประวัติสต็อก"
                            />
                            {txSearch && (
                                <button
                                    type="button"
                                    className="admin-clear-search"
                                    onClick={() => setTxSearch("")}
                                    aria-label="ล้างคำค้นหา"
                                >
                                    <XMarkIcon />
                                </button>
                            )}
                        </div>

                        <select
                            className="admin-filter-select"
                            value={txReasonFilter}
                            onChange={(e) => setTxReasonFilter(e.target.value)}
                            aria-label="กรองตามเหตุผล"
                        >
                            <option value="">ทุกเหตุผล</option>
                            {reasons.map((r) => (
                                <option key={r.id} value={r.id}>
                                    [{r.transactionType}] {r.name}
                                </option>
                            ))}
                        </select>

                        <div className="admin-status-pills" role="group" aria-label="กรองประเภท">
                            {(
                                [
                                    { key: "all", label: "ทั้งหมด" },
                                    { key: "IN", label: "รับเข้า (IN)" },
                                    { key: "OUT", label: "จ่ายออก (OUT)" },
                                ] as { key: "all" | InventoryTransactionType; label: string }[]
                            ).map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    className={`admin-pill-btn ${
                                        txTypeFilter === opt.key ? "active" : ""
                                    }`}
                                    onClick={() => setTxTypeFilter(opt.key)}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="data-table">
                        <div className="table-top">
                            <h2>ประวัติการเคลื่อนไหวสต็อก ({filteredTransactions.length})</h2>
                            <span>เรียงจากรายการล่าสุดไปเก่าสุด</span>
                        </div>

                        {filteredTransactions.length === 0 ? (
                            <div className="admin-table-empty">
                                <h3>ยังไม่มีประวัติการเคลื่อนไหวสต็อก</h3>
                                <p>
                                    เมื่อมีการรับเข้า จ่ายออก หรือลูกค้าสั่งซื้อสินค้า ประวัติจะแสดงที่นี่
                                </p>
                            </div>
                        ) : (
                            <div className="table-scroll">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>วันที่ / เวลา</th>
                                            <th>สินค้า / SKU</th>
                                            <th>ประเภท</th>
                                            <th>เหตุผล</th>
                                            <th>จำนวน</th>
                                            <th>ก่อน → หลัง</th>
                                            <th>ผู้ทำรายการ / หมายเหตุ</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredTransactions.map((tx) => {
                                            const variantId = tx.inventory?.variantId;
                                            const match = variantId
                                                ? variantLookup.get(variantId)
                                                : undefined;
                                            const variant =
                                                tx.inventory?.variant ?? match?.variant;
                                            const reason =
                                                tx.reason ?? reasonMap.get(tx.reasonId);
                                            const isIn = tx.type === "IN";

                                            return (
                                                <tr key={tx.id}>
                                                    <td>
                                                        <span className="inv-date-text">
                                                            {formatDateTime(tx.createdAt)}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <strong>
                                                            {match?.product.name ??
                                                                variant?.sku ??
                                                                "-"}
                                                        </strong>
                                                        <small>
                                                            {variant?.sku ? `${variant.sku} · ` : ""}
                                                            {variant?.color ?? "-"} /{" "}
                                                            {variant?.size ?? "-"}
                                                        </small>
                                                    </td>
                                                    <td>
                                                        <span
                                                            className={`inv-type-badge ${
                                                                isIn ? "is-in" : "is-out"
                                                            }`}
                                                        >
                                                            {isIn ? (
                                                                <ArrowDownLeftIcon />
                                                            ) : (
                                                                <ArrowUpRightIcon />
                                                            )}
                                                            {tx.type}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <strong>{reason?.name ?? "-"}</strong>
                                                        {reason?.code && (
                                                            <small>{reason.code}</small>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <span
                                                            className={`inv-delta ${
                                                                isIn ? "is-in" : "is-out"
                                                            }`}
                                                        >
                                                            {isIn ? "+" : "-"}
                                                            {tx.quantity} {tx.inputUnitName}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span className="admin-mono-val">
                                                            {tx.beforeQuantity} →{" "}
                                                            <strong>{tx.afterQuantity}</strong>
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <strong>
                                                            {tx.user?.username ??
                                                                tx.user?.email ??
                                                                "System"}
                                                        </strong>
                                                        {tx.note && <small>{tx.note}</small>}
                                                        {tx.orderId && (
                                                            <small>
                                                                Order: {tx.orderId.slice(0, 8)}…
                                                            </small>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* ============================================================
                TAB 3: INVENTORY REASONS
               ============================================================ */}
            {activeTab === "reasons" && (
                <div className="inv-reasons-layout">
                    <form onSubmit={handleCreateReason} className="admin-form inv-reason-form">
                        <div className="form-title">
                            <h2>เพิ่มเหตุผลการปรับสต็อกใหม่</h2>
                            <span>POST /api/inventory-reason/create</span>
                        </div>
                        <input
                            type="text"
                            placeholder="รหัสเหตุผล เช่น RESTOCK_SUPPLIER"
                            value={newReasonCode}
                            onChange={(e) => setNewReasonCode(e.target.value.toUpperCase())}
                            required
                        />
                        <input
                            type="text"
                            placeholder="ชื่อเหตุผล เช่น รับสินค้าเข้าคลังจากซัพพลายเออร์"
                            value={newReasonName}
                            onChange={(e) => setNewReasonName(e.target.value)}
                            required
                        />
                        <select
                            value={newReasonType}
                            onChange={(e) =>
                                setNewReasonType(e.target.value as InventoryTransactionType)
                            }
                        >
                            <option value="IN">รับเข้า (IN)</option>
                            <option value="OUT">จ่ายออก (OUT)</option>
                        </select>
                        <button
                            type="submit"
                            className="solid-button"
                            disabled={creatingReason}
                        >
                            <PlusIcon />
                            {creatingReason ? "กำลังสร้าง…" : "เพิ่มเหตุผล"}
                        </button>
                    </form>

                    <div className="data-table">
                        <div className="table-top">
                            <h2>รายการเหตุผลทั้งหมด ({reasons.length})</h2>
                            <span>เปิด-ปิดการใช้งานเหตุผลแต่ละรายการได้ทันที</span>
                        </div>
                        <div className="table-scroll">
                            <table>
                                <thead>
                                    <tr>
                                        <th>CODE</th>
                                        <th>ชื่อเหตุผล</th>
                                        <th>ประเภท</th>
                                        <th>สถานะ</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {reasons.map((reason) => (
                                        <tr
                                            key={reason.id}
                                            className={
                                                !reason.isActive ? "admin-row-inactive" : ""
                                            }
                                        >
                                            <td>
                                                <code className="admin-sku-pill">
                                                    {reason.code}
                                                </code>
                                            </td>
                                            <td>
                                                <strong>{reason.name}</strong>
                                            </td>
                                            <td>
                                                <span
                                                    className={`inv-type-badge ${
                                                        reason.transactionType === "IN"
                                                            ? "is-in"
                                                            : "is-out"
                                                    }`}
                                                >
                                                    {reason.transactionType}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="admin-status-cell">
                                                    <button
                                                        type="button"
                                                        role="switch"
                                                        aria-checked={reason.isActive}
                                                        className={`admin-switch ${
                                                            reason.isActive ? "is-on" : ""
                                                        }`}
                                                        disabled={togglingReasonId === reason.id}
                                                        onClick={() =>
                                                            void handleToggleReasonActive(reason)
                                                        }
                                                    >
                                                        <span className="admin-switch-thumb" />
                                                    </button>
                                                    <span
                                                        className={`admin-status-badge ${
                                                            reason.isActive
                                                                ? "is-active"
                                                                : "is-inactive"
                                                        }`}
                                                    >
                                                        {reason.isActive ? "ใช้งาน" : "ปิดใช้งาน"}
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ============================================================
                MODAL 1: ADJUST STOCK (IN / OUT)
               ============================================================ */}
            {adjustTarget && (
                <div className="overlay" onClick={() => setAdjustTarget(null)}>
                    <div
                        className="order-detail-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-label="ปรับยอดสต็อกสินค้า"
                    >
                        <div className="modal-head">
                            <div>
                                <p className="intro" style={{ marginBottom: 6 }}>
                                    ADJUST INVENTORY
                                </p>
                                <h2>ปรับยอดสต็อกสินค้า</h2>
                            </div>
                            <button
                                type="button"
                                className="modal-close"
                                onClick={() => setAdjustTarget(null)}
                                aria-label="ปิดหน้าต่าง"
                            >
                                <XMarkIcon />
                            </button>
                        </div>

                        <div className="inv-modal-item-banner">
                            <img
                                src={resolveVariantImage(
                                    adjustTarget.product,
                                    adjustTarget.variant
                                )}
                                alt={adjustTarget.product?.name ?? "Variant"}
                                className="admin-product-thumb"
                            />
                            <div>
                                <strong>{adjustTarget.product?.name ?? "สินค้า"}</strong>
                                <p>
                                    {adjustTarget.variant?.color ?? "-"} /{" "}
                                    {adjustTarget.variant?.size ?? "-"} · SKU:{" "}
                                    <code>{adjustTarget.variant?.sku ?? "-"}</code>
                                </p>
                                <small>
                                    ยอดคงเหลือปัจจุบัน:{" "}
                                    <strong>
                                        {adjustTarget.quantity.toLocaleString()}{" "}
                                        {adjustTarget.variant?.unit ?? "ชิ้น"}
                                    </strong>
                                </small>
                            </div>
                        </div>

                        <form onSubmit={handleSubmitAdjustment} className="inv-adjust-form">
                            <div className="field-group">
                                <label className="field-label">ประเภทการทำรายการ</label>
                                <div className="inv-type-toggle">
                                    <button
                                        type="button"
                                        className={adjustType === "IN" ? "active is-in" : ""}
                                        onClick={() => setAdjustType("IN")}
                                    >
                                        <ArrowDownLeftIcon /> รับสินค้าเข้า (IN)
                                    </button>
                                    <button
                                        type="button"
                                        className={adjustType === "OUT" ? "active is-out" : ""}
                                        onClick={() => setAdjustType("OUT")}
                                    >
                                        <ArrowUpRightIcon /> จ่ายสินค้าออก (OUT)
                                    </button>
                                </div>
                            </div>

                            <div className="field-group">
                                <label htmlFor="adjust-reason" className="field-label">
                                    เหตุผลในการปรับสต็อก *
                                </label>
                                <select
                                    id="adjust-reason"
                                    className="login-input"
                                    value={adjustReasonId}
                                    onChange={(e) => setAdjustReasonId(e.target.value)}
                                    required
                                >
                                    {activeReasonsForType.length === 0 ? (
                                        <option value="">
                                            ไม่พบเหตุผลประเภท {adjustType} ที่เปิดใช้งาน
                                        </option>
                                    ) : (
                                        activeReasonsForType.map((r) => (
                                            <option key={r.id} value={r.id}>
                                                {r.name} ({r.code})
                                            </option>
                                        ))
                                    )}
                                </select>
                            </div>

                            <div className="admin-form-grid">
                                <div className="field-group">
                                    <label htmlFor="adjust-qty" className="field-label">
                                        จำนวน ({adjustType === "IN" ? "เพิ่ม" : "ลด"}) *
                                    </label>
                                    <input
                                        id="adjust-qty"
                                        type="number"
                                        min={1}
                                        step={1}
                                        className="login-input"
                                        value={adjustQty}
                                        onChange={(e) => setAdjustQty(e.target.value)}
                                        required
                                    />
                                </div>

                                <div className="field-group">
                                    <label htmlFor="adjust-unit" className="field-label">
                                        หน่วยนับ *
                                    </label>
                                    <input
                                        id="adjust-unit"
                                        type="text"
                                        maxLength={30}
                                        className="login-input"
                                        value={adjustUnit}
                                        onChange={(e) => setAdjustUnit(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="field-group">
                                <label htmlFor="adjust-note" className="field-label">
                                    หมายเหตุ (ไม่บังคับ)
                                </label>
                                <textarea
                                    id="adjust-note"
                                    className="login-input admin-textarea"
                                    rows={2}
                                    maxLength={500}
                                    placeholder="เช่น เลขที่ใบส่งของ PO-2026-01 หรือเหตุผลเพิ่มเติม"
                                    value={adjustNote}
                                    onChange={(e) => setAdjustNote(e.target.value)}
                                />
                            </div>

                            {/* Live Stock Preview */}
                            <div
                                className={`inv-preview-box ${
                                    previewAfterQty !== null && previewAfterQty < 0
                                        ? "is-invalid"
                                        : ""
                                }`}
                            >
                                <span>ยอดคงเหลือหลังปรับ</span>
                                <strong>
                                    {adjustTarget.quantity.toLocaleString()} →{" "}
                                    {previewAfterQty !== null
                                        ? previewAfterQty.toLocaleString()
                                        : "-"}{" "}
                                    {adjustUnit.trim() || "ชิ้น"}
                                </strong>
                            </div>

                            {adjustError && <div className="login-error">{adjustError}</div>}

                            <div className="admin-form-footer">
                                <button
                                    type="button"
                                    className="outline-button"
                                    onClick={() => setAdjustTarget(null)}
                                >
                                    ยกเลิก
                                </button>
                                <button
                                    type="submit"
                                    className="solid-button"
                                    disabled={
                                        adjustSubmitting ||
                                        !adjustReasonId ||
                                        (previewAfterQty !== null && previewAfterQty < 0)
                                    }
                                >
                                    {adjustSubmitting
                                        ? "กำลังบันทึก…"
                                        : `ยืนยัน${adjustType === "IN" ? "รับเข้า" : "จ่ายออก"}สต็อก`}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ============================================================
                MODAL 2: INVENTORY DETAIL & RECENT 5 TRANSACTIONS
               ============================================================ */}
            {detailData && (
                <div className="overlay" onClick={() => setDetailData(null)}>
                    <div
                        className="order-detail-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-label="รายละเอียดและประวัติสต็อก"
                    >
                        <div className="modal-head">
                            <div>
                                <p className="intro" style={{ marginBottom: 6 }}>
                                    INVENTORY HISTORY
                                </p>
                                <h2>
                                    {detailData.variant?.product?.name ??
                                        detailProduct?.name ??
                                        "รายละเอียดคลังสินค้า"}
                                </h2>
                            </div>
                            <button
                                type="button"
                                className="modal-close"
                                onClick={() => setDetailData(null)}
                                aria-label="ปิดหน้าต่าง"
                            >
                                <XMarkIcon />
                            </button>
                        </div>

                        <div className="order-detail-body">
                            <div className="order-detail-meta">
                                <div className="receipt-row">
                                    <span>INVENTORY ID</span>
                                    <code>{detailData.id}</code>
                                </div>
                                <div className="receipt-row">
                                    <span>SKU</span>
                                    <code>{detailData.variant?.sku ?? "-"}</code>
                                </div>
                                <div className="receipt-row">
                                    <span>สี / ไซส์</span>
                                    <strong>
                                        {detailData.variant?.color ?? "-"} /{" "}
                                        {detailData.variant?.size ?? "-"}
                                    </strong>
                                </div>
                                <div className="receipt-row">
                                    <span>ยอดคงเหลือปัจจุบัน</span>
                                    <strong>
                                        {detailData.quantity.toLocaleString()}{" "}
                                        {detailData.variant?.unit ?? "ชิ้น"}
                                    </strong>
                                </div>
                                <div className="receipt-row" style={{ marginBottom: 0 }}>
                                    <span>อัปเดตล่าสุด</span>
                                    <span>{formatDateTime(detailData.updatedAt)}</span>
                                </div>
                            </div>

                            <div className="order-detail-section">
                                <h3>ประวัติการเคลื่อนไหวล่าสุด (5 รายการ)</h3>
                                {detailData.inventoryTransaction.length === 0 ? (
                                    <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
                                        ยังไม่มีประวัติการเคลื่อนไหวสำหรับรายการนี้
                                    </p>
                                ) : (
                                    <div className="inv-detail-tx-list">
                                        {detailData.inventoryTransaction.map((tx) => {
                                            const reason = reasonMap.get(tx.reasonId);
                                            const isIn = tx.type === "IN";
                                            return (
                                                <div className="inv-detail-tx-row" key={tx.id}>
                                                    <span
                                                        className={`inv-type-badge ${
                                                            isIn ? "is-in" : "is-out"
                                                        }`}
                                                    >
                                                        {tx.type}
                                                    </span>
                                                    <div className="inv-detail-tx-info">
                                                        <strong>
                                                            {reason?.name ?? tx.reasonId.slice(0, 8)}
                                                        </strong>
                                                        <small>
                                                            {formatDateTime(tx.createdAt)}
                                                            {tx.note ? ` · ${tx.note}` : ""}
                                                        </small>
                                                    </div>
                                                    <div className="inv-detail-tx-qty">
                                                        <span
                                                            className={`inv-delta ${
                                                                isIn ? "is-in" : "is-out"
                                                            }`}
                                                        >
                                                            {isIn ? "+" : "-"}
                                                            {tx.quantity} {tx.inputUnitName}
                                                        </span>
                                                        <small>
                                                            {tx.beforeQuantity} → {tx.afterQuantity}
                                                        </small>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
