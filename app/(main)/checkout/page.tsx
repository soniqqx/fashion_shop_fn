/**
 * app/(main)/checkout/page.tsx
 * หน้าดำเนินการสั่งซื้อ — ขั้นที่ 1: เลือกที่อยู่จัดส่ง, รูปแบบการจัดส่ง, และช่องทางการชำระเงิน
 * เมื่อสร้าง Order สำเร็จ จะบันทึกสถานะลง CheckoutContext และพาไปยังหน้า /payment
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { ArrowRightIcon } from "@heroicons/react/24/outline";
import { isUuid, useCart } from "../../../context/CartContext";
import { useCheckout } from "../../../context/CheckoutContext";
import { money } from "../../../components/ProductCard";
import {
    CheckoutStepper,
    OrderedItemsSidebar,
    PAYMENT_METHOD_OPTIONS,
    PaymentMethodCode,
} from "../../../components/CheckoutShared";
import { getToken } from "../../../lib/auth";
import {
    Address,
    CartLine,
    CheckoutResponse,
    CreateAddressInput,
    ShippingMethod,
} from "../../../lib/types";

const FREE_SHIPPING_THRESHOLD = 500;

function isLineUnavailable(line: CartLine): boolean {
    return (
        line.product.isActive === false ||
        line.variant.isActive === false ||
        line.variant.inventory?.quantity == 0
    );
}

function calculateShippingFee(method: ShippingMethod, subtotal: number): number {
    if (subtotal <= 0) return 0;
    if (method === "EXPRESS") return 100;
    return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : 40;
}

function generateIdempotencyKey(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `checkout-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function CheckoutPage() {
    const router = useRouter();
    const { cart, cartVersion, cartLoading, refreshCart } = useCart();
    const {
        hydrated,
        draft,
        clearCheckoutDraft,
        startPaymentSession,
    } = useCheckout();

    const [shippingMethod, setShippingMethod] = useState<ShippingMethod>("STANDARD");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [draftApplied, setDraftApplied] = useState(false);

    // ข้อมูลที่อยู่จัดส่ง
    const [addresses, setAddresses] = useState<Address[]>([]);
    const [addressLoading, setAddressLoading] = useState(false);
    const [addressMode, setAddressMode] = useState<"select" | "create">("create");
    const [selectedAddressId, setSelectedAddressId] = useState<string>("");
    const [newAddress, setNewAddress] = useState<CreateAddressInput>({
        recipientName: "",
        phone: "",
        addressLine: "",
        district: "",
        province: "",
        postalCode: "",
    });

    const [paymentMethodChoice, setPaymentMethodChoice] = useState<PaymentMethodCode>("CARD");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    // เก็บ Idempotency-Key ต่อรอบการกดสั่งซื้อ (รีเซ็ตเมื่อข้อมูลการสั่งซื้อเปลี่ยน)
    const idempotencyKeyRef = useRef<string | null>(null);

    useEffect(() => {
        if (!getToken()) {
            router.replace("/login");
            return;
        }
        void refreshCart();
    }, [refreshCart, router]);

    useEffect(() => {
        if (!hydrated || draftApplied) return;
        setShippingMethod(draft.shippingMethod);
        if (draft.selectedIds.length > 0) {
            setSelectedIds(draft.selectedIds);
        }
        setDraftApplied(true);
    }, [hydrated, draftApplied, draft]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const validIds = cart
                .filter((line) => !isLineUnavailable(line))
                .map((line) => line.id);
            if (prev.length === 0) return validIds;
            const filtered = prev.filter((id) => validIds.includes(id));
            return filtered.length > 0 ? filtered : validIds;
        });
    }, [cart]);

    useEffect(() => {
        async function fetchAddresses() {
            if (!getToken()) return;
            setAddressLoading(true);
            try {
                const { data } = await axios.get<Address[]>("/api/address/find-all");
                const activeList = (Array.isArray(data) ? data : []).filter(
                    (a) => a.isActive !== false
                );
                setAddresses(activeList);
                if (activeList.length > 0) {
                    const defaultAddr = activeList.find((a) => a.isDefault) ?? activeList[0];
                    setSelectedAddressId(defaultAddr.id);
                    setAddressMode("select");
                } else {
                    setAddressMode("create");
                }
            } catch {
                // ignore
            } finally {
                setAddressLoading(false);
            }
        }
        void fetchAddresses();
    }, []);

    // รีเซ็ต idempotency key เมื่อมีการเปลี่ยนตัวเลือกการสั่งซื้อ
    useEffect(() => {
        idempotencyKeyRef.current = null;
    }, [selectedIds, selectedAddressId, addressMode, shippingMethod, paymentMethodChoice, cartVersion]);

    const availableLines = useMemo(
        () => cart.filter((line) => !isLineUnavailable(line)),
        [cart]
    );

    const selectedLines = useMemo(
        () => availableLines.filter((line) => selectedIds.includes(line.id)),
        [availableLines, selectedIds]
    );

    const selectedSubtotal = useMemo(
        () =>
            selectedLines.reduce(
                (sum, line) => sum + Number(line.variant.price) * line.quantity,
                0
            ),
        [selectedLines]
    );

    const shippingFee = useMemo(
        () => calculateShippingFee(shippingMethod, selectedSubtotal),
        [shippingMethod, selectedSubtotal]
    );

    const grandTotal = selectedSubtotal + shippingFee;

    function validateAddressInput(input: CreateAddressInput): string | null {
        if (input.recipientName.trim().length < 2) {
            return "ชื่อผู้รับต้องมีความยาวอย่างน้อย 2 ตัวอักษร";
        }
        if (!/^0[0-9]{9}$/.test(input.phone.trim())) {
            return "เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก และขึ้นต้นด้วย 0 (เช่น 0812345678)";
        }
        if (input.addressLine.trim().length < 5) {
            return "ที่อยู่ต้องมีความยาวอย่างน้อย 5 ตัวอักษร";
        }
        if (input.district.trim().length < 2) {
            return "เขต/อำเภอ ต้องมีความยาวอย่างน้อย 2 ตัวอักษร";
        }
        if (input.province.trim().length < 2) {
            return "จังหวัดต้องมีความยาวอย่างน้อย 2 ตัวอักษร";
        }
        if (!/^[0-9]{5}$/.test(input.postalCode.trim())) {
            return "รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก";
        }
        return null;
    }

    async function handleCheckout() {
        if (!getToken()) {
            setError("กรุณาเข้าสู่ระบบก่อนดำเนินการชำระเงิน");
            return;
        }

        if (selectedLines.length === 0) {
            setError("กรุณาเลือกสินค้าอย่างน้อย 1 รายการ");
            return;
        }

        setError("");
        setLoading(true);

        try {
            let addressIdToUse = selectedAddressId;

            if (addressMode === "create" || !isUuid(addressIdToUse)) {
                const validationMsg = validateAddressInput(newAddress);
                if (validationMsg) {
                    setError(validationMsg);
                    setLoading(false);
                    return;
                }

                const { data: addrData } = await axios.post<Address>("/api/address/create", {
                    recipientName: newAddress.recipientName.trim(),
                    phone: newAddress.phone.trim(),
                    addressLine: newAddress.addressLine.trim(),
                    district: newAddress.district.trim(),
                    province: newAddress.province.trim(),
                    postalCode: newAddress.postalCode.trim(),
                });

                addressIdToUse = addrData.id;
                setAddresses((prev) => [addrData, ...prev]);
                setSelectedAddressId(addrData.id);
            }

            const checkoutItemIds = selectedLines
                .map((l) => l.id)
                .filter((id) => isUuid(id));

            if (checkoutItemIds.length === 0) {
                throw new Error(
                    "ไม่พบรายการสินค้าที่สามารถสั่งซื้อได้ กรุณาเข้าสู่ระบบแล้วลองอีกครั้ง"
                );
            }

            if (!idempotencyKeyRef.current) {
                idempotencyKeyRef.current = generateIdempotencyKey();
            }

            const { data } = await axios.post<CheckoutResponse>(
                "/api/checkout",
                {
                    cartItemId: checkoutItemIds,
                    addressId: addressIdToUse,
                    shippingMethod,
                    paymentMethod: paymentMethodChoice,
                    cartVersion,
                },
                {
                    headers: {
                        "idempotency-key": idempotencyKeyRef.current,
                    },
                }
            );

            idempotencyKeyRef.current = null;
            startPaymentSession(data, selectedLines);
            clearCheckoutDraft();
            await refreshCart();
            router.replace("/payment");
        } catch (err: any) {
            const status: number | undefined = err?.response?.status;
            const backendMsg: string | undefined = err?.response?.data?.message ?? err?.message;
            if (status === 409 || (backendMsg && backendMsg.toLowerCase().includes("cart"))) {
                idempotencyKeyRef.current = null;
                await refreshCart();
                setError(
                    backendMsg ??
                        "ข้อมูลในตะกร้ามีการเปลี่ยนแปลง กรุณาตรวจสอบรายการสินค้าแล้วกดยืนยันอีกครั้ง"
                );
            } else if (backendMsg && backendMsg.toLowerCase().includes("address not found")) {
                setAddressMode("create");
                setError("ที่อยู่ที่เลือกไม่ตรงกับบัญชีของคุณ กรุณากรอกที่อยู่จัดส่งใหม่");
            } else if (backendMsg && backendMsg.toLowerCase().includes("insufficient stock")) {
                setError(`สต็อกสินค้าไม่เพียงพอ (${backendMsg}) กรุณาปรับลดจำนวนสินค้าในตะกร้า`);
            } else {
                setError(backendMsg ?? "เกิดข้อผิดพลาดในการสั่งซื้อ");
            }
        } finally {
            setLoading(false);
        }
    }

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

                {/* Column 2: ข้อมูลสำหรับจัดส่ง */}
                <div className="checkout-main-col">
                    <CheckoutStepper currentStep={1} />
                    <h1>ข้อมูลสำหรับจัดส่ง</h1>

                    {addresses.length > 0 && (
                        <div className="address-tabs">
                            <button
                                type="button"
                                className={addressMode === "select" ? "active" : ""}
                                onClick={() => setAddressMode("select")}
                            >
                                เลือกจากที่อยู่ที่บันทึกไว้ ({addresses.length})
                            </button>
                            <button
                                type="button"
                                className={addressMode === "create" ? "active" : ""}
                                onClick={() => setAddressMode("create")}
                            >
                                + เพิ่มที่อยู่จัดส่งใหม่
                            </button>
                        </div>
                    )}

                    {addressLoading ? (
                        <p className="cart-status-text">กำลังโหลดข้อมูลที่อยู่…</p>
                    ) : addressMode === "select" && addresses.length > 0 ? (
                        <div className="saved-address-list">
                            {addresses.map((addr) => (
                                <label
                                    key={addr.id}
                                    className={`saved-address-card ${
                                        selectedAddressId === addr.id ? "selected" : ""
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="savedAddress"
                                        checked={selectedAddressId === addr.id}
                                        onChange={() => setSelectedAddressId(addr.id)}
                                    />
                                    <div>
                                        <div className="saved-address-head">
                                            <strong>{addr.recipientName}</strong>
                                            <span>{addr.phone}</span>
                                        </div>
                                        <p>
                                            {addr.addressLine}, {addr.district}, {addr.province}{" "}
                                            {addr.postalCode}
                                        </p>
                                    </div>
                                </label>
                            ))}
                        </div>
                    ) : (
                        <div className="address-grid">
                            <input
                                placeholder="ชื่อ-นามสกุลผู้รับ (อย่างน้อย 2 ตัวอักษร)"
                                value={newAddress.recipientName}
                                onChange={(e) =>
                                    setNewAddress({
                                        ...newAddress,
                                        recipientName: e.target.value,
                                    })
                                }
                            />
                            <input
                                placeholder="เบอร์โทรศัพท์ 10 หลัก (เช่น 0812345678)"
                                maxLength={10}
                                value={newAddress.phone}
                                onChange={(e) =>
                                    setNewAddress({ ...newAddress, phone: e.target.value })
                                }
                            />
                            <input
                                className="wide"
                                placeholder="บ้านเลขที่ ซอย ถนน แขวง/ตำบล (อย่างน้อย 5 ตัวอักษร)"
                                value={newAddress.addressLine}
                                onChange={(e) =>
                                    setNewAddress({
                                        ...newAddress,
                                        addressLine: e.target.value,
                                    })
                                }
                            />
                            <input
                                placeholder="เขต / อำเภอ"
                                value={newAddress.district}
                                onChange={(e) =>
                                    setNewAddress({
                                        ...newAddress,
                                        district: e.target.value,
                                    })
                                }
                            />
                            <input
                                placeholder="จังหวัด"
                                value={newAddress.province}
                                onChange={(e) =>
                                    setNewAddress({
                                        ...newAddress,
                                        province: e.target.value,
                                    })
                                }
                            />
                            <input
                                className="wide"
                                placeholder="รหัสไปรษณีย์ 5 หลัก (เช่น 10110)"
                                maxLength={5}
                                value={newAddress.postalCode}
                                onChange={(e) =>
                                    setNewAddress({
                                        ...newAddress,
                                        postalCode: e.target.value,
                                    })
                                }
                            />
                        </div>
                    )}

                    <div className="shipping-methods-box">
                        <p className="field-label" style={{ marginBottom: 10 }}>
                            รูปแบบการจัดส่ง (SHIPPING METHOD)
                        </p>
                        <label
                            className={`shipping-option ${
                                shippingMethod === "STANDARD" ? "selected" : ""
                            }`}
                        >
                            <input
                                type="radio"
                                name="shippingMethod"
                                checked={shippingMethod === "STANDARD"}
                                onChange={() => setShippingMethod("STANDARD")}
                            />
                            <div>
                                <span>STANDARD</span>
                                <strong>
                                    จัดส่งมาตรฐาน 2–4 วันทำการ (ครบ ฿500 ส่งฟรี)
                                </strong>
                            </div>
                            <b>
                                {selectedSubtotal >= FREE_SHIPPING_THRESHOLD
                                    ? "ฟรี (฿0)"
                                    : "฿40"}
                            </b>
                        </label>

                        <label
                            className={`shipping-option ${
                                shippingMethod === "EXPRESS" ? "selected" : ""
                            }`}
                        >
                            <input
                                type="radio"
                                name="shippingMethod"
                                checked={shippingMethod === "EXPRESS"}
                                onChange={() => setShippingMethod("EXPRESS")}
                            />
                            <div>
                                <span>EXPRESS</span>
                                <strong>จัดส่งด่วนพิเศษ 1–2 วันทำการ</strong>
                            </div>
                            <b>฿100</b>
                        </label>
                    </div>

                    <div className="shipping-methods-box">
                        <p className="field-label" style={{ marginBottom: 10 }}>
                            ช่องทางการชำระเงิน (PAYMENT METHOD)
                        </p>
                        {PAYMENT_METHOD_OPTIONS.map((opt) => (
                            <label
                                key={opt.code}
                                className={`shipping-option ${
                                    paymentMethodChoice === opt.code ? "selected" : ""
                                }`}
                            >
                                <input
                                    type="radio"
                                    name="paymentMethod"
                                    checked={paymentMethodChoice === opt.code}
                                    onChange={() => setPaymentMethodChoice(opt.code)}
                                />
                                <div>
                                    <span>{opt.code}</span>
                                    <strong>{opt.label}</strong>
                                    <small style={{ color: "var(--muted)", fontSize: 11 }}>
                                        {opt.description}
                                    </small>
                                </div>
                                <b>{money(grandTotal)}</b>
                            </label>
                        ))}
                    </div>

                    {error && (
                        <div className="login-error" style={{ marginBottom: 12 }}>
                            {error}
                        </div>
                    )}

                    <button
                        id="go-payment-btn"
                        className="solid-button full"
                        onClick={handleCheckout}
                        disabled={loading || cartLoading || selectedLines.length === 0}
                    >
                        {loading ? (
                            "กำลังดำเนินการสั่งซื้อ…"
                        ) : (
                            <>
                                ยืนยันที่อยู่และไปหน้าชำระเงิน ({money(grandTotal)}){" "}
                                <ArrowRightIcon />
                            </>
                        )}
                    </button>
                </div>

                {/* Column 3: รายการสินค้าที่สั่งซื้อ */}
                <OrderedItemsSidebar
                    items={selectedLines}
                    subtotalVal={selectedSubtotal}
                    shippingVal={shippingFee}
                    totalVal={grandTotal}
                    methodVal={shippingMethod}
                    paymentMethodVal={paymentMethodChoice}
                />
            </div>
        </div>
    );
}
