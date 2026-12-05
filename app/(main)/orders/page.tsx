/**
 * app/(main)/orders/page.tsx
 * หน้าดูรายการคำสั่งซื้อของ User แยกตามสถานะ:
 * ทั้งหมด / รอการจ่ายเงิน / ที่ต้องส่ง / ที่ต้องได้รับ / สำเร็จ / ยกเลิก
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
    ArrowPathIcon,
    ArrowRightIcon,
    ClipboardDocumentListIcon,
    CreditCardIcon,
    InformationCircleIcon,
    MagnifyingGlassIcon,
    MapPinIcon,
    TruckIcon,
    XMarkIcon,
} from "@heroicons/react/24/outline";
import { money, tone } from "../../../components/ProductCard";
import { useCheckout } from "../../../context/CheckoutContext";
import { getToken } from "../../../lib/auth";
import {
    CartLine,
    OrderDetail,
    OrderItemSummary,
    OrderStatus,
    OrderSummary,
    Payment,
} from "../../../lib/types";

type OrderTabKey =
    | "ALL"
    | "PENDING"
    | "TO_SHIP"
    | "TO_RECEIVE"
    | "COMPLETED"
    | "CANCELLED";

const ORDER_TABS: {
    key: OrderTabKey;
    label: string;
    statuses: OrderStatus[] | null;
    emptyTitle: string;
    emptyDesc: string;
}[] = [
    {
        key: "ALL",
        label: "ทั้งหมด",
        statuses: null,
        emptyTitle: "ยังไม่มีคำสั่งซื้อ",
        emptyDesc: "เมื่อคุณสั่งซื้อสินค้า รายการคำสั่งซื้อทั้งหมดจะแสดงที่นี่",
    },
    {
        key: "PENDING",
        label: "รอการจ่ายเงิน",
        statuses: ["PENDING"],
        emptyTitle: "ไม่มีคำสั่งซื้อที่รอการชำระเงิน",
        emptyDesc: "คำสั่งซื้อที่สร้างแล้วแต่ยังไม่ได้ชำระเงินจะแสดงในหมวดนี้",
    },
    {
        key: "TO_SHIP",
        label: "ที่ต้องส่ง",
        statuses: ["PAID"],
        emptyTitle: "ไม่มีคำสั่งซื้อที่รอจัดส่ง",
        emptyDesc: "คำสั่งซื้อที่ชำระเงินแล้วและร้านค้ากำลังเตรียมจัดส่งจะแสดงที่นี่",
    },
    {
        key: "TO_RECEIVE",
        label: "ที่ต้องได้รับ",
        statuses: ["SHIPPED", "DELIVERY_FAILED"],
        emptyTitle: "ไม่มีคำสั่งซื้อที่อยู่ระหว่างจัดส่ง",
        emptyDesc: "คำสั่งซื้อที่จัดส่งออกแล้วและรอคุณรับสินค้าจะแสดงในหมวดนี้",
    },
    {
        key: "COMPLETED",
        label: "สำเร็จ",
        statuses: ["DELIVERED"],
        emptyTitle: "ยังไม่มีคำสั่งซื้อที่สำเร็จ",
        emptyDesc: "คำสั่งซื้อที่จัดส่งถึงมือคุณเรียบร้อยแล้วจะแสดงที่นี่",
    },
    {
        key: "CANCELLED",
        label: "ยกเลิก",
        statuses: ["CANCELLED", "RETURN"],
        emptyTitle: "ไม่มีคำสั่งซื้อที่ถูกยกเลิก",
        emptyDesc: "คำสั่งซื้อที่ยกเลิก หมดเวลาชำระเงิน หรือคืนสินค้าจะแสดงในหมวดนี้",
    },
];

const STATUS_META: Record<
    OrderStatus,
    { label: string; desc: string; badgeClass: string }
> = {
    PENDING: {
        label: "รอการจ่ายเงิน",
        desc: "กรุณาชำระเงินภายในเวลาที่กำหนดเพื่อยืนยันคำสั่งซื้อ",
        badgeClass: "order-status-pending",
    },
    PAID: {
        label: "ที่ต้องส่ง (ชำระเงินแล้ว)",
        desc: "ร้านค้าได้รับยอดชำระแล้ว กำลังเตรียมแพ็กและจัดส่งสินค้า",
        badgeClass: "order-status-paid",
    },
    SHIPPED: {
        label: "ที่ต้องได้รับ (กำลังจัดส่ง)",
        desc: "สินค้าอยู่ระหว่างขนส่งไปยังที่อยู่ของคุณ",
        badgeClass: "order-status-shipped",
    },
    DELIVERY_FAILED: {
        label: "จัดส่งไม่สำเร็จ",
        desc: "ขนส่งไม่สามารถนำส่งได้ชั่วคราว กรุณาตรวจสอบสถานะจัดส่ง",
        badgeClass: "order-status-warning",
    },
    DELIVERED: {
        label: "สำเร็จ",
        desc: "จัดส่งสินค้าเรียบร้อยแล้ว ขอบคุณที่สั่งซื้อกับเรา",
        badgeClass: "order-status-delivered",
    },
    CANCELLED: {
        label: "ยกเลิกแล้ว",
        desc: "คำสั่งซื้อนี้ถูกยกเลิกหรือหมดเวลาชำระเงินแล้ว",
        badgeClass: "order-status-cancelled",
    },
    RETURN: {
        label: "คืนสินค้า",
        desc: "คำสั่งซื้อนี้อยู่ในสถานะคืนสินค้า",
        badgeClass: "order-status-cancelled",
    },
};

function getStatusMeta(status: string) {
    return (
        STATUS_META[status as OrderStatus] ?? {
            label: status,
            desc: "",
            badgeClass: "order-status-pending",
        }
    );
}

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

function translateOrderError(err: any): string {
    const status: number | undefined = err?.response?.status;
    const message: string | undefined = err?.response?.data?.message ?? err?.message;
    if (status === 401) return "กรุณาเข้าสู่ระบบเพื่อดูรายการคำสั่งซื้อ";
    if (status === 403) {
        return "บัญชีผู้ดูแลระบบ (ADMIN) ไม่สามารถดูคำสั่งซื้อฝั่งลูกค้าได้ กรุณาเข้าสู่ระบบด้วยบัญชี USER";
    }
    return message ?? "ไม่สามารถโหลดข้อมูลคำสั่งซื้อได้";
}

function mapOrderItemsToCartLines(items: OrderItemSummary[]): CartLine[] {
    return items.map((item) => ({
        id: item.id,
        variantId: item.variantId,
        variant: {
            id: item.variantId,
            price: Number(item.unitPrice),
            color: item.variant?.color ?? "Default",
            size: item.variant?.size ?? "-",
            sku: item.variant?.sku,
            imageUrl: item.variant?.imageUrl ?? null,
            unit: "ตัว",
            isActive: true,
        },
        product: {
            name: item.productName,
            isActive: true,
        },
        quantity: item.quantity,
    }));
}

export default function OrdersPage() {
    const router = useRouter();
    const { paymentSession, startPaymentSession } = useCheckout();

    const [orders, setOrders] = useState<OrderSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [activeTab, setActiveTab] = useState<OrderTabKey>("ALL");
    const [searchQuery, setSearchQuery] = useState("");

    // Detail modal state
    const [detailOrder, setDetailOrder] = useState<OrderDetail | null>(null);
    const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
    const [detailError, setDetailError] = useState("");

    const fetchOrders = useCallback(async () => {
        if (!getToken()) {
            router.replace("/login");
            return;
        }
        setLoading(true);
        setError("");
        try {
            const { data } = await axios.get<OrderSummary[]>("/api/order/find-all");
            const list = Array.isArray(data) ? data : [];
            setOrders(list);
        } catch (err: any) {
            if (err?.response?.status === 401) {
                router.replace("/login");
                return;
            }
            setError(translateOrderError(err));
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        void fetchOrders();
    }, [fetchOrders]);

    const tabCounts = useMemo(() => {
        const counts: Record<OrderTabKey, number> = {
            ALL: orders.length,
            PENDING: 0,
            TO_SHIP: 0,
            TO_RECEIVE: 0,
            COMPLETED: 0,
            CANCELLED: 0,
        };
        for (const order of orders) {
            for (const tab of ORDER_TABS) {
                if (tab.statuses && tab.statuses.includes(order.status)) {
                    counts[tab.key] += 1;
                }
            }
        }
        return counts;
    }, [orders]);

    const filteredOrders = useMemo(() => {
        const currentTab = ORDER_TABS.find((t) => t.key === activeTab);
        const q = searchQuery.trim().toLowerCase();

        return orders.filter((order) => {
            if (currentTab?.statuses && !currentTab.statuses.includes(order.status)) {
                return false;
            }
            if (!q) return true;
            const idMatch = order.id.toLowerCase().includes(q);
            const itemMatch = order.items.some(
                (item) =>
                    item.productName.toLowerCase().includes(q) ||
                    (item.variant?.sku ?? "").toLowerCase().includes(q) ||
                    (item.variant?.color ?? "").toLowerCase().includes(q)
            );
            return idMatch || itemMatch;
        });
    }, [orders, activeTab, searchQuery]);

    function findPendingPayment(order: OrderSummary | OrderDetail): Payment | null {
        if (Array.isArray(order.payment)) {
            const pending = order.payment.find((p) => p.status === "PENDING");
            if (pending) return pending;
        }
        if (
            paymentSession &&
            paymentSession.checkoutResult.order.id === order.id &&
            !paymentSession.paidResult
        ) {
            return paymentSession.checkoutResult.payment;
        }
        return null;
    }

    async function handleOpenDetail(orderSummary: OrderSummary) {
        setDetailError("");
        setDetailLoadingId(orderSummary.id);
        try {
            const { data } = await axios.get<OrderDetail>(
                `/api/order/find-by-id/${orderSummary.id}`
            );
            if (!data) {
                setDetailError("ไม่พบรายละเอียดคำสั่งซื้อนี้");
                return;
            }

            // รวมข้อมูล variant (color/size/sku) จาก list เผื่อ findById ไม่ได้ include variant
            const variantById = new Map(
                orderSummary.items.map((item) => [item.id, item.variant])
            );
            const mergedItems: OrderItemSummary[] = (data.items ?? []).map((item) => ({
                ...item,
                variant: item.variant ?? variantById.get(item.id) ?? null,
            }));

            setDetailOrder({
                ...data,
                items: mergedItems,
            });
        } catch (err: any) {
            setDetailError(translateOrderError(err));
        } finally {
            setDetailLoadingId(null);
        }
    }

    async function handleResumePayment(orderSummary: OrderSummary) {
        // กรณีเป็นออเดอร์ที่อยู่ใน paymentSession ปัจจุบันอยู่แล้ว ให้ไปหน้า /payment ทันที
        if (
            paymentSession &&
            paymentSession.checkoutResult.order.id === orderSummary.id &&
            !paymentSession.paidResult
        ) {
            router.push("/payment");
            return;
        }

        // กรณี Backend ส่ง payment มาด้วย ให้โหลดรายละเอียดแล้วเปิดหน้า /payment ผ่าน CheckoutContext
        const pendingPayment = findPendingPayment(orderSummary);
        if (!pendingPayment) return;

        setDetailLoadingId(orderSummary.id);
        try {
            const { data } = await axios.get<OrderDetail>(
                `/api/order/find-by-id/${orderSummary.id}`
            );
            if (!data) return;

            const variantById = new Map(
                orderSummary.items.map((item) => [item.id, item.variant])
            );
            const mergedItems: OrderItemSummary[] = (data.items ?? []).map((item) => ({
                ...item,
                variant: item.variant ?? variantById.get(item.id) ?? null,
            }));

            startPaymentSession(
                { order: data, payment: pendingPayment },
                mapOrderItemsToCartLines(mergedItems)
            );
            router.push("/payment");
        } catch (err: any) {
            setError(translateOrderError(err));
        } finally {
            setDetailLoadingId(null);
        }
    }

    const activeTabConfig =
        ORDER_TABS.find((t) => t.key === activeTab) ?? ORDER_TABS[0];

    return (
        <div className="orders-page">
            <div className="orders-container">
                {/* Header */}
                <div className="orders-header">
                    <div>
                        <p className="intro">MY ORDERS</p>
                        <h1>รายการคำสั่งซื้อของฉัน</h1>
                        <p className="orders-subtitle">
                            ติดตามสถานะคำสั่งซื้อทั้งหมดของคุณ ตั้งแต่รอการชำระเงินจนถึงจัดส่งสำเร็จ
                        </p>
                    </div>

                    <div className="orders-header-actions">
                        <div className="orders-search-wrap">
                            <MagnifyingGlassIcon />
                            <input
                                type="text"
                                placeholder="ค้นหาด้วยหมายเลขคำสั่งซื้อ หรือชื่อสินค้า…"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                aria-label="ค้นหาคำสั่งซื้อ"
                            />
                        </div>
                        <button
                            type="button"
                            className="orders-refresh-btn"
                            onClick={() => void fetchOrders()}
                            disabled={loading}
                            aria-label="รีเฟรชรายการคำสั่งซื้อ"
                        >
                            <ArrowPathIcon className={loading ? "spin" : ""} />
                            <span>รีเฟรช</span>
                        </button>
                    </div>
                </div>

                {/* Status Filter Tabs */}
                <div className="orders-tabs" role="tablist" aria-label="กรองคำสั่งซื้อตามสถานะ">
                    {ORDER_TABS.map((tab) => {
                        const isActive = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                className={`orders-tab-btn ${isActive ? "active" : ""}`}
                                onClick={() => setActiveTab(tab.key)}
                            >
                                <span>{tab.label}</span>
                                <b className="orders-tab-count">{tabCounts[tab.key]}</b>
                            </button>
                        );
                    })}
                </div>

                {/* Alerts */}
                {(error || detailError) && (
                    <div className="cart-alert" role="alert" style={{ marginBottom: 20 }}>
                        <span>{error || detailError}</span>
                        <button
                            type="button"
                            onClick={() => {
                                setError("");
                                setDetailError("");
                            }}
                            aria-label="ปิดข้อความแจ้งเตือน"
                        >
                            <XMarkIcon />
                        </button>
                    </div>
                )}

                {/* Order List */}
                {loading && orders.length === 0 ? (
                    <div className="orders-empty">
                        <p>กำลังโหลดรายการคำสั่งซื้อ…</p>
                    </div>
                ) : filteredOrders.length === 0 ? (
                    <div className="orders-empty">
                        <ClipboardDocumentListIcon />
                        <h2>
                            {searchQuery.trim()
                                ? "ไม่พบคำสั่งซื้อที่ตรงกับคำค้นหา"
                                : activeTabConfig.emptyTitle}
                        </h2>
                        <p>
                            {searchQuery.trim()
                                ? "ลองค้นหาด้วยคำอื่น หรือเปลี่ยนแท็บสถานะด้านบน"
                                : activeTabConfig.emptyDesc}
                        </p>
                        {searchQuery.trim() ? (
                            <button
                                type="button"
                                className="outline-button"
                                onClick={() => {
                                    setSearchQuery("");
                                    setActiveTab("ALL");
                                }}
                            >
                                ล้างการค้นหา
                            </button>
                        ) : (
                            <Link href="/products" className="solid-button">
                                เลือกซื้อสินค้า <ArrowRightIcon />
                            </Link>
                        )}
                    </div>
                ) : (
                    <div className="orders-list">
                        {filteredOrders.map((order) => {
                            const statusMeta = getStatusMeta(order.status);
                            const totalQty = order.items.reduce(
                                (sum, item) => sum + item.quantity,
                                0
                            );
                            const canResumePay =
                                order.status === "PENDING" &&
                                Boolean(findPendingPayment(order));
                            const isLoadingDetail = detailLoadingId === order.id;

                            return (
                                <article className="order-card" key={order.id}>
                                    {/* Card Header */}
                                    <div className="order-card-head">
                                        <div className="order-card-id">
                                            <span>ORDER ID</span>
                                            <code>{order.id}</code>
                                            {order.createdAt && (
                                                <small>
                                                    สั่งซื้อเมื่อ {formatDateTime(order.createdAt)}
                                                </small>
                                            )}
                                        </div>

                                        <div className="order-card-status-wrap">
                                            <span
                                                className={`order-status-badge ${statusMeta.badgeClass}`}
                                            >
                                                {statusMeta.label}
                                            </span>
                                            {statusMeta.desc && (
                                                <small className="order-status-desc">
                                                    {statusMeta.desc}
                                                </small>
                                            )}
                                        </div>
                                    </div>

                                    {/* Card Items */}
                                    <div className="order-card-items">
                                        {order.items.map((item) => (
                                            <div className="order-card-item" key={item.id}>
                                                <div
                                                    className="order-item-swatch"
                                                    style={{
                                                        background: tone(
                                                            item.variant?.color ?? "Beige"
                                                        ),
                                                    }}
                                                >
                                                    {item.variant?.size && (
                                                        <span>{item.variant.size}</span>
                                                    )}
                                                </div>

                                                <div className="order-item-info">
                                                    <h3>{item.productName}</h3>
                                                    <p>
                                                        {item.variant?.color && (
                                                            <>
                                                                สี:{" "}
                                                                <strong>
                                                                    {item.variant.color}
                                                                </strong>
                                                            </>
                                                        )}
                                                        {item.variant?.size && (
                                                            <>
                                                                {" "}
                                                                · ไซส์:{" "}
                                                                <strong>
                                                                    {item.variant.size}
                                                                </strong>
                                                            </>
                                                        )}
                                                        {item.variant?.sku && (
                                                            <> · SKU: {item.variant.sku}</>
                                                        )}
                                                    </p>
                                                    <small>
                                                        {money(item.unitPrice)} × {item.quantity} ชิ้น
                                                    </small>
                                                </div>

                                                <div className="order-item-subtotal">
                                                    {money(
                                                        Number(item.unitPrice) * item.quantity
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Card Footer */}
                                    <div className="order-card-footer">
                                        <div className="order-card-total">
                                            <span>
                                                รวมสินค้า {order.items.length} รายการ ({totalQty} ชิ้น)
                                            </span>
                                            <strong>{money(order.totalAmount)}</strong>
                                        </div>

                                        <div className="order-card-actions">
                                            <button
                                                type="button"
                                                className="outline-button order-action-btn"
                                                onClick={() => void handleOpenDetail(order)}
                                                disabled={isLoadingDetail}
                                            >
                                                <InformationCircleIcon />
                                                {isLoadingDetail
                                                    ? "กำลังโหลด…"
                                                    : "ดูรายละเอียดคำสั่งซื้อ"}
                                            </button>

                                            {canResumePay && (
                                                <button
                                                    type="button"
                                                    className="solid-button order-action-btn"
                                                    onClick={() =>
                                                        void handleResumePayment(order)
                                                    }
                                                    disabled={isLoadingDetail}
                                                >
                                                    <CreditCardIcon />
                                                    ชำระเงินต่อ
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Order Detail Modal */}
            {detailOrder && (
                <div className="overlay" onClick={() => setDetailOrder(null)}>
                    <div
                        className="order-detail-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-label="รายละเอียดคำสั่งซื้อ"
                    >
                        <div className="modal-head">
                            <div>
                                <p className="intro" style={{ marginBottom: 6 }}>
                                    ORDER DETAIL
                                </p>
                                <h2>รายละเอียดคำสั่งซื้อ</h2>
                            </div>
                            <button
                                type="button"
                                className="modal-close"
                                onClick={() => setDetailOrder(null)}
                                aria-label="ปิดหน้าต่าง"
                            >
                                <XMarkIcon />
                            </button>
                        </div>

                        <div className="order-detail-body">
                            {/* Top Meta */}
                            <div className="order-detail-meta">
                                <div className="receipt-row">
                                    <span>หมายเลขคำสั่งซื้อ</span>
                                    <code>{detailOrder.id}</code>
                                </div>
                                <div className="receipt-row">
                                    <span>สถานะคำสั่งซื้อ</span>
                                    <span
                                        className={`order-status-badge ${
                                            getStatusMeta(detailOrder.status).badgeClass
                                        }`}
                                    >
                                        {getStatusMeta(detailOrder.status).label}
                                    </span>
                                </div>
                                <div className="receipt-row">
                                    <span>วันที่สั่งซื้อ</span>
                                    <span>{formatDateTime(detailOrder.createdAt)}</span>
                                </div>
                                {detailOrder.status === "PENDING" && detailOrder.expiresAt && (
                                    <div className="receipt-row">
                                        <span>กำหนดชำระเงินภายใน</span>
                                        <strong>{formatDateTime(detailOrder.expiresAt)}</strong>
                                    </div>
                                )}
                                {detailOrder.cancelledReason && (
                                    <div className="receipt-row">
                                        <span>เหตุผลการยกเลิก</span>
                                        <strong style={{ color: "#a02020" }}>
                                            {detailOrder.cancelledReason}
                                        </strong>
                                    </div>
                                )}
                            </div>

                            {/* Shipping & Tracking */}
                            <div className="order-detail-section">
                                <h3>
                                    <MapPinIcon /> ข้อมูลการจัดส่ง
                                </h3>
                                <p className="order-detail-address">
                                    <strong>
                                        {detailOrder.shippingName} ({detailOrder.shippingPhone})
                                    </strong>
                                    <br />
                                    {detailOrder.shippingAddressLine},{" "}
                                    {detailOrder.shippingDistrict},{" "}
                                    {detailOrder.shippingProvince}{" "}
                                    {detailOrder.shippingPostalCode}
                                </p>
                                <div className="order-detail-shipping-meta">
                                    <span>
                                        <TruckIcon /> รูปแบบการจัดส่ง:{" "}
                                        <strong>{detailOrder.shippingMethod}</strong>
                                    </span>
                                    {detailOrder.courierName && (
                                        <span>
                                            ขนส่ง: <strong>{detailOrder.courierName}</strong>
                                        </span>
                                    )}
                                    {detailOrder.trackingNumber && (
                                        <span>
                                            เลขพัสดุ: <code>{detailOrder.trackingNumber}</code>
                                        </span>
                                    )}
                                    {detailOrder.shippedAt && (
                                        <span>
                                            วันที่จัดส่ง:{" "}
                                            <strong>
                                                {formatDateTime(detailOrder.shippedAt)}
                                            </strong>
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Items */}
                            <div className="order-detail-section">
                                <h3>รายการสินค้า ({detailOrder.items.length} รายการ)</h3>
                                <div className="order-detail-items">
                                    {detailOrder.items.map((item) => (
                                        <div className="order-detail-item-row" key={item.id}>
                                            <div
                                                className="order-item-swatch small"
                                                style={{
                                                    background: tone(
                                                        item.variant?.color ?? "Beige"
                                                    ),
                                                }}
                                            >
                                                {item.variant?.size && (
                                                    <span>{item.variant.size}</span>
                                                )}
                                            </div>
                                            <div className="order-item-info">
                                                <strong>{item.productName}</strong>
                                                <small>
                                                    {item.variant?.color
                                                        ? `${item.variant.color} / ${item.variant.size ?? "-"} · `
                                                        : ""}
                                                    {money(item.unitPrice)} × {item.quantity}
                                                </small>
                                            </div>
                                            <div className="order-item-subtotal">
                                                {money(
                                                    Number(item.unitPrice) * item.quantity
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="order-detail-totals">
                                    <div className="receipt-row">
                                        <span>ราคาสินค้า</span>
                                        <span>{money(detailOrder.subtotalAmount)}</span>
                                    </div>
                                    <div className="receipt-row">
                                        <span>ค่าจัดส่ง ({detailOrder.shippingMethod})</span>
                                        <span>
                                            {Number(detailOrder.shippingFee) === 0
                                                ? "ฟรี (฿0)"
                                                : money(detailOrder.shippingFee)}
                                        </span>
                                    </div>
                                    <div className="receipt-divider" />
                                    <div
                                        className="receipt-row receipt-total"
                                        style={{ marginBottom: 0 }}
                                    >
                                        <strong>ยอดรวมทั้งหมด</strong>
                                        <strong>{money(detailOrder.totalAmount)}</strong>
                                    </div>
                                </div>
                            </div>

                            {/* Status Timeline */}
                            {detailOrder.statusLogs && detailOrder.statusLogs.length > 0 && (
                                <div className="order-detail-section">
                                    <h3>ประวัติสถานะคำสั่งซื้อ</h3>
                                    <ol className="order-timeline">
                                        {[...detailOrder.statusLogs]
                                            .sort(
                                                (a, b) =>
                                                    new Date(a.createdAt).getTime() -
                                                    new Date(b.createdAt).getTime()
                                            )
                                            .map((log) => (
                                                <li key={log.id}>
                                                    <div className="order-timeline-dot" />
                                                    <div>
                                                        <strong>
                                                            {log.fromStatus
                                                                ? `${getStatusMeta(log.fromStatus).label} → ${getStatusMeta(log.toStatus).label}`
                                                                : getStatusMeta(log.toStatus).label}
                                                        </strong>
                                                        <small>
                                                            {formatDateTime(log.createdAt)}
                                                        </small>
                                                    </div>
                                                </li>
                                            ))}
                                    </ol>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
