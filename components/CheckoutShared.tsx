/**
 * components/CheckoutShared.tsx
 * คอมโพเนนต์และค่าคงที่ร่วมระหว่างหน้า /checkout (ขั้นที่ 1) และหน้า /payment (ขั้นที่ 2-3)
 */
"use client";

import { CheckIcon } from "@heroicons/react/24/outline";
import { money, tone } from "./ProductCard";
import { CartLine, ShippingMethod } from "../lib/types";

export type PaymentMethodCode = "CARD" | "PROMPTPAY" | "BANKTRANSFER";

export const PAYMENT_METHOD_OPTIONS: {
    code: PaymentMethodCode;
    label: string;
    description: string;
    cardPreview: string;
}[] = [
    {
        code: "CARD",
        label: "บัตรเครดิต / เดบิต (Credit / Debit Card)",
        description: "รองรับ Visa, Mastercard และ JCB",
        cardPreview: "••••  ••••  ••••  4242",
    },
    {
        code: "PROMPTPAY",
        label: "QR พร้อมเพย์ (PromptPay)",
        description: "สแกนจ่ายผ่านแอปธนาคารได้ทันที",
        cardPreview: "PROMPTPAY QR · INSTANT",
    },
    {
        code: "BANKTRANSFER",
        label: "โอนเงินผ่านบัญชีธนาคาร (Bank Transfer)",
        description: "โอนเงินผ่าน Mobile Banking",
        cardPreview: "BANK TRANSFER · DIRECT",
    },
];

export function getPaymentMethodInfo(method?: string | null) {
    const found = PAYMENT_METHOD_OPTIONS.find(
        (opt) => opt.code.toUpperCase() === (method ?? "").toUpperCase()
    );
    if (found) return found;
    return {
        code: (method || "CARD") as PaymentMethodCode,
        label: method || "บัตรเครดิต / เดบิต",
        description: "ช่องทางการชำระเงินที่เลือกไว้",
        cardPreview: method || "PAYMENT",
    };
}

export function CheckoutStepper({ currentStep }: { currentStep: 1 | 2 | 3 }) {
    const steps = [
        { num: 1, title: "ขั้นที่ 1", subtitle: "ที่อยู่ จัดส่ง และวิธีชำระเงิน" },
        { num: 2, title: "ขั้นที่ 2", subtitle: "ชำระเงิน" },
        { num: 3, title: "ขั้นที่ 3", subtitle: "เสร็จสมบูรณ์" },
    ];

    return (
        <div className="checkout-top-header">
            <div className="checkout-stepper" aria-label="ขั้นตอนการสั่งซื้อ">
                {steps.map((s, idx) => {
                    const isCompleted = currentStep > s.num;
                    const isActive = currentStep === s.num;
                    return (
                        <div
                            key={s.num}
                            className={`stepper-item ${isActive ? "active" : ""} ${
                                isCompleted ? "completed" : ""
                            }`}
                        >
                            <div className="stepper-circle">
                                {isCompleted ? <CheckIcon /> : s.num}
                            </div>
                            <div className="stepper-label">
                                <span>{s.title}</span>
                                <strong>{s.subtitle}</strong>
                            </div>
                            {idx < steps.length - 1 && (
                                <div
                                    className={`stepper-line ${
                                        isCompleted ? "completed" : ""
                                    }`}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

interface OrderedItemsSidebarProps {
    items: CartLine[];
    subtotalVal: number | string;
    shippingVal: number | string;
    totalVal: number | string;
    methodVal: ShippingMethod;
    paymentMethodVal?: string | null;
}

export function OrderedItemsSidebar({
    items,
    subtotalVal,
    shippingVal,
    totalVal,
    methodVal,
    paymentMethodVal,
}: OrderedItemsSidebarProps) {
    const totalQty = items.reduce((sum, l) => sum + l.quantity, 0);
    const paymentInfo = getPaymentMethodInfo(paymentMethodVal);

    return (
        <aside className="checkout-order-sidebar" aria-label="รายการสินค้าที่สั่งซื้อ">
            <h2>รายการสินค้าที่สั่งซื้อ ({totalQty} ชิ้น)</h2>
            <div className="checkout-items-list">
                {items.map((line) => (
                    <div className="checkout-item-row" key={line.id}>
                        <div
                            className="checkout-item-swatch"
                            style={{ background: tone(line.variant.color) }}
                        >
                            <span>{line.variant.size}</span>
                        </div>
                        <div className="checkout-item-info">
                            <strong>{line.product.name}</strong>
                            <p>
                                สี: {line.variant.color} · ไซส์: {line.variant.size}
                            </p>
                            <small>
                                {money(line.variant.price)} × {line.quantity}{" "}
                                {line.variant.unit ?? "ตัว"}
                            </small>
                        </div>
                        <div className="checkout-item-subtotal">
                            {money(Number(line.variant.price) * line.quantity)}
                        </div>
                    </div>
                ))}
            </div>

            <div className="checkout-sidebar-summary">
                <div className="summary-row">
                    <span>ราคาสินค้า ({totalQty} ชิ้น)</span>
                    <span>{money(subtotalVal)}</span>
                </div>
                <div className="summary-row">
                    <span>ค่าจัดส่ง ({methodVal})</span>
                    <span>
                        {Number(shippingVal) === 0 ? "ฟรี (฿0)" : money(shippingVal)}
                    </span>
                </div>
                <div className="summary-row">
                    <span>ช่องทางชำระเงิน</span>
                    <span>{paymentInfo.code}</span>
                </div>
                <div className="summary-divider" />
                <div className="summary-row summary-total">
                    <strong>ยอดรวมคำสั่งซื้อ</strong>
                    <strong>{money(totalVal)}</strong>
                </div>
            </div>
        </aside>
    );
}
