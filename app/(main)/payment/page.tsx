/**
 * app/(main)/payment/page.tsx
 * หน้าชำระเงินคำสั่งซื้อ (ขั้นที่ 2: ชำระเงิน -> ขั้นที่ 3: ผลการชำระเงิน)
 * รับข้อมูล Order/Payment ผ่าน CheckoutContext (+ sessionStorage) โดยไม่ส่ง params ผ่าน URL
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
    ArrowRightIcon,
    CheckIcon,
    XMarkIcon,
} from "@heroicons/react/24/outline";
import { useCart } from "../../../context/CartContext";
import { useCheckout } from "../../../context/CheckoutContext";
import { money } from "../../../components/ProductCard";
import {
    CheckoutStepper,
    OrderedItemsSidebar,
    getPaymentMethodInfo,
} from "../../../components/CheckoutShared";
import { getToken } from "../../../lib/auth";
import { Payment } from "../../../lib/types";

export default function PaymentPage() {
    const router = useRouter();
    const { cart, cartCount } = useCart();
    const {
        hydrated,
        paymentSession,
        setPaidResult,
        clearPaymentSession,
    } = useCheckout();

    const [error, setError] = useState("");
    const [submittingStatus, setSubmittingStatus] = useState<"COMPLETED" | "FAILED" | null>(
        null
    );

    useEffect(() => {
        if (!getToken()) {
            router.replace("/login");
        }
    }, [router]);

    async function handleSimulatePayment(targetStatus: "COMPLETED" | "FAILED") {
        if (!paymentSession) return;
        const { order, payment } = paymentSession.checkoutResult;

        setError("");
        setSubmittingStatus(targetStatus);
        try {
            const { data: paymentRes } = await axios.patch<Payment>(
                `/api/payment/${payment.id}/pay`,
                {
                    orderId: order.id,
                    status: targetStatus,
                }
            );

            setPaidResult(paymentRes);
        } catch (err: any) {
            setError(
                err?.response?.data?.message ??
                    err?.message ??
                    "เกิดข้อผิดพลาดในการดำเนินการชำระเงิน"
            );
        } finally {
            setSubmittingStatus(null);
        }
    }

    if (!hydrated) {
        return (
            <div className="cart-page">
                <div className="cart-empty">
                    <p>กำลังโหลดข้อมูลการชำระเงิน…</p>
                </div>
            </div>
        );
    }

    if (!paymentSession) {
        return (
            <div className="cart-page">
                <div className="cart-empty">
                    <h2>ไม่พบคำสั่งซื้อที่รอชำระเงิน</h2>
                    <p>กรุณาเลือกสินค้าและยืนยันที่อยู่จัดส่งจากหน้าตะกร้าสินค้าก่อนดำเนินการชำระเงิน</p>
                    <div
                        style={{
                            display: "flex",
                            gap: 12,
                            justifyContent: "center",
                            flexWrap: "wrap",
                        }}
                    >
                        <Link href="/cart" className="solid-button">
                            กลับไปหน้าตะกร้าสินค้า <ArrowRightIcon />
                        </Link>
                        <Link href="/products" className="outline-button">
                            เลือกซื้อสินค้า
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const { checkoutResult, orderedLines, paidResult } = paymentSession;
    const { order, payment } = checkoutResult;
    const paymentInfo = getPaymentMethodInfo(paidResult?.method ?? payment.method);

    // ============================================================
    // STAGE 3: PAYMENT RESULT (COMPLETED / FAILED / EXPIRED)
    // ============================================================
    if (paidResult) {
        const finalStatus = paidResult.status;
        const isCompleted = finalStatus === "COMPLETED";
        const isExpired = finalStatus === "EXPIRED";

        const introText = isCompleted
            ? "ORDER CONFIRMED"
            : isExpired
            ? "PAYMENT EXPIRED"
            : "PAYMENT FAILED (SIMULATED)";

        const titleText = isCompleted
            ? "ขอบคุณสำหรับคำสั่งซื้อ"
            : isExpired
            ? "คำสั่งซื้อหมดเวลาชำระเงิน"
            : "การชำระเงินไม่สำเร็จ";

        const descText = isCompleted
            ? "คำสั่งซื้อของคุณได้รับการชำระเงินเรียบร้อยแล้ว"
            : isExpired
            ? "คำสั่งซื้อนี้เกินเวลาชำระเงินที่กำหนด (15 นาที) ระบบได้ยกเลิกคำสั่งซื้อและคืนสต็อกสินค้าเรียบร้อยแล้ว"
            : "จำลองผลการชำระเงินไม่สำเร็จ (FAILED) คำสั่งซื้อของคุณยังอยู่ในสถานะรอชำระเงิน (PENDING)";

        return (
            <div className="cart-page">
                <div className="checkout-columns">
                    {/* Column 1: ปุ่มย้อนกลับสู่ตะกร้า */}
                    <div className="checkout-back-col">
                        <button
                            type="button"
                            className="back-to-cart-top-btn"
                            onClick={() => {
                                clearPaymentSession();
                                router.push("/cart");
                            }}
                        >
                            ← ย้อนกลับสู่ตะกร้าสินค้า
                        </button>
                    </div>

                    {/* Column 2: ผลการชำระเงิน */}
                    <div className="checkout-main-col">
                        <CheckoutStepper currentStep={3} />
                        <div className="success-wrap" style={{ padding: "20px 0 0" }}>
                            <div
                                className={`success-icon ${
                                    !isCompleted ? "failed-icon" : ""
                                }`}
                            >
                                {isCompleted ? <CheckIcon /> : <XMarkIcon />}
                            </div>
                            <p className="intro">{introText}</p>
                            <h1>{titleText}</h1>
                            <p>{descText}</p>

                            <div className="order-receipt">
                                <div className="receipt-row">
                                    <span>หมายเลขคำสั่งซื้อ</span>
                                    <code>{order.id}</code>
                                </div>
                                <div className="receipt-row">
                                    <span>รหัสการชำระเงิน</span>
                                    <code>{paidResult.id ?? payment.id}</code>
                                </div>
                                <div className="receipt-row">
                                    <span>ช่องทางการชำระเงิน</span>
                                    <span>
                                        <strong>{paymentInfo.code}</strong> ({paymentInfo.label})
                                    </span>
                                </div>
                                <div className="receipt-row">
                                    <span>สถานะการชำระเงิน</span>
                                    <strong
                                        className={`receipt-badge ${
                                            !isCompleted ? "receipt-badge-failed" : ""
                                        }`}
                                    >
                                        {finalStatus}
                                    </strong>
                                </div>
                                <div className="receipt-row">
                                    <span>ผู้รับสินค้า</span>
                                    <span>
                                        {order.shippingName} ({order.shippingPhone})
                                    </span>
                                </div>
                                <div className="receipt-row">
                                    <span>ที่อยู่จัดส่ง</span>
                                    <span>
                                        {order.shippingAddressLine}, {order.shippingDistrict},{" "}
                                        {order.shippingProvince} {order.shippingPostalCode}
                                    </span>
                                </div>
                                <div className="receipt-row">
                                    <span>รูปแบบการจัดส่ง</span>
                                    <span>{order.shippingMethod}</span>
                                </div>
                            </div>

                            <div className="receipt-actions">
                                <Link
                                    href="/orders"
                                    className="solid-button"
                                    onClick={() => clearPaymentSession()}
                                >
                                    ดูรายการคำสั่งซื้อของฉัน <ArrowRightIcon />
                                </Link>
                                <Link
                                    href="/products"
                                    className="outline-button"
                                    onClick={() => clearPaymentSession()}
                                >
                                    เลือกซื้อสินค้าต่อ
                                </Link>
                                {cart.length > 0 && (
                                    <button
                                        type="button"
                                        className="outline-button"
                                        onClick={() => {
                                            clearPaymentSession();
                                            router.push("/cart");
                                        }}
                                    >
                                        กลับไปดูตะกร้าสินค้า ({cartCount} ชิ้นที่เหลือ)
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Column 3: รายการสินค้าที่สั่งซื้อ */}
                    <OrderedItemsSidebar
                        items={orderedLines}
                        subtotalVal={order.subtotalAmount}
                        shippingVal={order.shippingFee}
                        totalVal={order.totalAmount}
                        methodVal={order.shippingMethod}
                        paymentMethodVal={paymentInfo.code}
                    />
                </div>
            </div>
        );
    }

    // ============================================================
    // STAGE 2: PAYMENT
    // ============================================================
    const expiresText = order.expiresAt
        ? new Date(order.expiresAt).toLocaleTimeString("th-TH", {
              hour: "2-digit",
              minute: "2-digit",
          })
        : "15 นาที";

    return (
        <div className="cart-page">
            <div className="checkout-columns">
                {/* Column 1: ปุ่มย้อนกลับสู่ตะกร้า */}
                <div className="checkout-back-col">
                    <button
                        type="button"
                        className="back-to-cart-top-btn"
                        onClick={() => router.push("/cart")}
                    >
                        ← ย้อนกลับสู่ตะกร้าสินค้า
                    </button>
                </div>

                {/* Column 2: ข้อมูลการชำระเงิน */}
                <div className="checkout-main-col">
                    <CheckoutStepper currentStep={2} />
                    <h1>ชำระเงินคำสั่งซื้อ</h1>

                    <div className="order-meta-box">
                        <div>
                            <span>ORDER ID</span>
                            <code>{order.id}</code>
                        </div>
                        <div>
                            <span>PAYMENT ID</span>
                            <code>{payment.id}</code>
                        </div>
                        <div>
                            <span>กรุณาชำระภายใน</span>
                            <strong>{expiresText} น.</strong>
                        </div>
                    </div>

                    <div className="payment-card">
                        <span>ATELIER PAY · {paymentInfo.code}</span>
                        <strong>{paymentInfo.cardPreview}</strong>
                        <small>
                            AMOUNT DUE: {money(order.totalAmount)} · STATUS: {payment.status}
                        </small>
                    </div>

                    {/* สรุปช่องทางการชำระเงินที่เลือกมาจากหน้า /checkout */}
                    <div className="payment-summary-box">
                        <p className="field-label" style={{ marginBottom: 12 }}>
                            สรุปข้อมูลการชำระเงิน (PAYMENT METHOD SUMMARY)
                        </p>
                        <div className="receipt-row">
                            <span>ช่องทางการชำระเงินที่เลือก</span>
                            <strong>
                                {paymentInfo.label} (<code>{paymentInfo.code}</code>)
                            </strong>
                        </div>
                        <div className="receipt-row">
                            <span>รายละเอียด</span>
                            <span>{paymentInfo.description}</span>
                        </div>
                        <div className="receipt-row">
                            <span>รูปแบบการจัดส่ง</span>
                            <span>{order.shippingMethod}</span>
                        </div>
                        <div className="receipt-row">
                            <span>สถานะการชำระเงิน</span>
                            <strong className="receipt-badge">{payment.status}</strong>
                        </div>
                        <div className="receipt-divider" />
                        <div className="receipt-row receipt-total" style={{ marginBottom: 0 }}>
                            <strong>ยอดที่ต้องชำระทั้งหมด</strong>
                            <strong>{money(order.totalAmount)}</strong>
                        </div>
                    </div>

                    {error && (
                        <div className="login-error" style={{ marginTop: 14 }}>
                            {error}
                        </div>
                    )}

                    <div className="payment-sim-section">
                        <p className="field-label" style={{ marginBottom: 10 }}>
                            จำลองผลการชำระเงินเพื่อทดสอบระบบ (PAYMENT SIMULATION)
                        </p>
                        <div className="payment-sim-actions">
                            <button
                                id="confirm-pay-btn"
                                type="button"
                                className="solid-button full"
                                onClick={() => void handleSimulatePayment("COMPLETED")}
                                disabled={submittingStatus !== null}
                            >
                                {submittingStatus === "COMPLETED" ? (
                                    "กำลังยืนยันการชำระเงิน…"
                                ) : (
                                    <>
                                        จ่ายเงินสำเร็จ ({money(order.totalAmount)}){" "}
                                        <CheckIcon />
                                    </>
                                )}
                            </button>

                            <button
                                id="fail-pay-btn"
                                type="button"
                                className="fail-sim-button full"
                                onClick={() => void handleSimulatePayment("FAILED")}
                                disabled={submittingStatus !== null}
                            >
                                {submittingStatus === "FAILED" ? (
                                    "กำลังจำลองการชำระเงินไม่สำเร็จ…"
                                ) : (
                                    <>
                                        จ่ายไม่สำเร็จ (จำลองการชำระเงินล้มเหลว){" "}
                                        <XMarkIcon />
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Column 3: รายการสินค้าที่สั่งซื้อ */}
                <OrderedItemsSidebar
                    items={orderedLines}
                    subtotalVal={order.subtotalAmount}
                    shippingVal={order.shippingFee}
                    totalVal={order.totalAmount}
                    methodVal={order.shippingMethod}
                    paymentMethodVal={paymentInfo.code}
                />
            </div>
        </div>
    );
}
