/**
 * context/CheckoutContext.tsx
 * จัดการสถานะข้ามหน้า Cart -> Checkout -> Payment ผ่าน React Context + sessionStorage
 * เพื่อไม่ต้องส่ง params ยาวๆ ผ่าน URL และทนต่อการกด Refresh (F5)
 */
"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    ReactNode,
} from "react";
import { CartLine, CheckoutResponse, Payment, ShippingMethod } from "../lib/types";

const CHECKOUT_DRAFT_KEY = "atelier_checkout_draft";
const ACTIVE_PAYMENT_KEY = "atelier_active_payment";

export type CheckoutDraft = {
    selectedIds: string[];
    shippingMethod: ShippingMethod;
};

export type ActivePaymentSession = {
    checkoutResult: CheckoutResponse;
    orderedLines: CartLine[];
    paidResult: Payment | null;
};

interface CheckoutContextValue {
    hydrated: boolean;
    draft: CheckoutDraft;
    setCheckoutDraft: (draft: CheckoutDraft) => void;
    clearCheckoutDraft: () => void;
    paymentSession: ActivePaymentSession | null;
    startPaymentSession: (checkoutResult: CheckoutResponse, orderedLines: CartLine[]) => void;
    setPaidResult: (payment: Payment | null) => void;
    clearPaymentSession: () => void;
}

const DEFAULT_DRAFT: CheckoutDraft = {
    selectedIds: [],
    shippingMethod: "STANDARD",
};

const CheckoutContext = createContext<CheckoutContextValue | null>(null);

function readSession<T>(key: string): T | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = sessionStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}

function writeSession<T>(key: string, value: T | null) {
    if (typeof window === "undefined") return;
    try {
        if (value === null) {
            sessionStorage.removeItem(key);
        } else {
            sessionStorage.setItem(key, JSON.stringify(value));
        }
    } catch {
        // ignore storage errors
    }
}

export function CheckoutProvider({ children }: { children: ReactNode }) {
    const [hydrated, setHydrated] = useState(false);
    const [draft, setDraftState] = useState<CheckoutDraft>(DEFAULT_DRAFT);
    const [paymentSession, setPaymentSessionState] = useState<ActivePaymentSession | null>(null);

    useEffect(() => {
        const savedDraft = readSession<CheckoutDraft>(CHECKOUT_DRAFT_KEY);
        if (savedDraft) {
            setDraftState({
                selectedIds: Array.isArray(savedDraft.selectedIds) ? savedDraft.selectedIds : [],
                shippingMethod:
                    savedDraft.shippingMethod === "EXPRESS" ? "EXPRESS" : "STANDARD",
            });
        }

        const savedPayment = readSession<ActivePaymentSession>(ACTIVE_PAYMENT_KEY);
        if (savedPayment?.checkoutResult?.order && savedPayment?.checkoutResult?.payment) {
            setPaymentSessionState({
                checkoutResult: savedPayment.checkoutResult,
                orderedLines: Array.isArray(savedPayment.orderedLines)
                    ? savedPayment.orderedLines
                    : [],
                paidResult: savedPayment.paidResult ?? null,
            });
        }

        setHydrated(true);
    }, []);

    const setCheckoutDraft = useCallback((nextDraft: CheckoutDraft) => {
        setDraftState(nextDraft);
        writeSession(CHECKOUT_DRAFT_KEY, nextDraft);
    }, []);

    const clearCheckoutDraft = useCallback(() => {
        setDraftState(DEFAULT_DRAFT);
        writeSession(CHECKOUT_DRAFT_KEY, null);
    }, []);

    const startPaymentSession = useCallback(
        (checkoutResult: CheckoutResponse, orderedLines: CartLine[]) => {
            const next: ActivePaymentSession = {
                checkoutResult,
                orderedLines,
                paidResult: null,
            };
            setPaymentSessionState(next);
            writeSession(ACTIVE_PAYMENT_KEY, next);
        },
        []
    );

    const setPaidResult = useCallback((payment: Payment | null) => {
        setPaymentSessionState((prev) => {
            if (!prev) return prev;
            const next: ActivePaymentSession = {
                ...prev,
                paidResult: payment,
            };
            writeSession(ACTIVE_PAYMENT_KEY, next);
            return next;
        });
    }, []);

    const clearPaymentSession = useCallback(() => {
        setPaymentSessionState(null);
        writeSession(ACTIVE_PAYMENT_KEY, null);
    }, []);

    return (
        <CheckoutContext.Provider
            value={{
                hydrated,
                draft,
                setCheckoutDraft,
                clearCheckoutDraft,
                paymentSession,
                startPaymentSession,
                setPaidResult,
                clearPaymentSession,
            }}
        >
            {children}
        </CheckoutContext.Provider>
    );
}

export function useCheckout(): CheckoutContextValue {
    const ctx = useContext(CheckoutContext);
    if (!ctx) throw new Error("useCheckout must be inside <CheckoutProvider>");
    return ctx;
}
