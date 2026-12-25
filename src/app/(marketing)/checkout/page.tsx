"use client";
import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ShoppingCart,
  Trash2,
  CreditCard,
  ArrowLeft,
  Shield,
  CheckCircle,
  Loader2,
  Tag,
  ChevronRight,
  Sparkles,
  Lock,
  Landmark,
  XCircle,
  Clock,
} from "lucide-react";
import cartStore, { CartItem } from "@/store/CartStore";
import { paymentApi } from "@/features/series/api/payment.api";
import authenticationStore from "@/store/AuthenticationStore";
import { toast } from "sonner";
import { useTranslation } from "@/app/hook/useTranslation";

const STATUS_CHECKS = 8;
const STATUS_CHECK_DELAY_MS = 2500;

type PaymentGateway = "demo" | "payos" | "stripe" | "momo";

// Local testing only. The backend also refuses demo payments in production.
const DEMO_PAYMENT_ENABLED =
  process.env.NEXT_PUBLIC_ALLOW_DEMO_PAYMENT === "true";

const ALL_GATEWAYS: {
  id: PaymentGateway;
  label: string;
  desc: string;
  available: boolean;
}[] = [
  {
    id: "payos",
    label: "checkoutPage.bank",
    desc: "checkoutPage.bankDesc",
    available: true,
  },
  {
    id: "demo",
    label: "checkoutPage.demo",
    desc: "checkoutPage.demoDesc",
    available: true,
  },
  {
    id: "stripe",
    label: "Stripe",
    desc: "checkoutPage.stripeDesc",
    available: false,
  },
  { id: "momo", label: "MoMo", desc: "checkoutPage.momoDesc", available: false },
];

const GATEWAYS = ALL_GATEWAYS.filter(
  (gateway) => gateway.id !== "demo" || DEMO_PAYMENT_ENABLED,
);

// ─── Cart Item Row ──────────────────────────────────────────────────────────

const CartItemRow = ({
  item,
  onRemove,
  isRemoving,
}: {
  item: CartItem;
  onRemove: (id: string) => void;
  isRemoving: boolean;
}) => {
  const { t } = useTranslation();
  const effectivePrice =
    item.discountPrice && item.discountPrice > 0
      ? item.discountPrice
      : item.price;

  return (
    <div className="flex gap-4 py-5 border-b border-border last:border-0 group">
      {/* Thumbnail */}
      <div className="w-28 h-16 bg-muted rounded-lg overflow-hidden flex-shrink-0">
        {item.thumbnail?.url ? (
          <img
            src={item.thumbnail.url}
            alt={item.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground">
            <ShoppingCart size={20} />
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex-1 min-w-0">
        <Link
          href={`/courses/${item.slug}`}
          className="font-bold text-foreground text-sm leading-tight line-clamp-1 hover:text-primary transition-colors"
        >
          {item.title}
        </Link>
        <p className="text-xs text-muted-foreground mt-1">
          {item.instructor?.name || t("checkoutPage.instructor")}
        </p>
      </div>

      {/* Price + Remove */}
      <div className="flex flex-col items-end justify-between flex-shrink-0">
        <div className="text-right">
          <div className="font-bold text-foreground">
            {effectivePrice === 0
              ? t("checkoutPage.free")
              : `₫${effectivePrice.toLocaleString()}`}
          </div>
          {item.discountPrice &&
            item.discountPrice > 0 &&
            item.price > item.discountPrice && (
              <div className="text-xs text-muted-foreground line-through">
                ₫{item.price.toLocaleString()}
              </div>
            )}
        </div>
        <button
          onClick={() => onRemove(item._id)}
          disabled={isRemoving}
          className="text-muted-foreground hover:text-red-500 transition-colors p-2 disabled:opacity-50"
          aria-label={t("checkoutPage.remove")}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
};

// ─── Success State ──────────────────────────────────────────────────────────

const PaymentSuccess = () => {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50 to-white dark:from-emerald-950/20 dark:to-background flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <div className="relative mb-8">
          <div className="w-24 h-24 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto relative">
            <CheckCircle size={48} className="text-emerald-500" />
            <div className="absolute -top-2 -right-2">
              <Sparkles size={24} className="text-amber-400 animate-pulse" />
            </div>
          </div>
        </div>
        <h1 className="text-3xl font-extrabold text-foreground mb-3">
          {t("checkoutPage.successTitle")}
        </h1>
        <p className="text-muted-foreground mb-8 leading-relaxed">
          {t("checkoutPage.successDesc")}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => router.push("/my-learning")}
            className="bg-primary text-primary-foreground font-bold px-8 py-3.5 rounded-xl hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 flex items-center justify-center gap-2"
          >
            {t("checkoutPage.goLearning")} <ChevronRight size={18} />
          </button>
          <button
            onClick={() => router.push("/courses")}
            className="border border-border text-foreground/80 font-bold px-8 py-3.5 rounded-xl hover:bg-muted/30 transition-colors"
          >
            {t("checkoutPage.browse")}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Empty Cart ─────────────────────────────────────────────────────────────

const EmptyCart = () => {
  const { t } = useTranslation();
  return (
  <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
    <div className="w-20 h-20 bg-muted rounded-2xl flex items-center justify-center mb-6">
      <ShoppingCart size={36} className="text-muted-foreground" />
    </div>
    <h2 className="text-2xl font-bold text-foreground mb-2">{t("checkoutPage.emptyTitle")}</h2>
    <p className="text-muted-foreground mb-8 max-w-sm">
      {t("checkoutPage.emptyDesc")}
    </p>
    <Link
      href="/courses"
      className="bg-primary text-primary-foreground font-bold px-8 py-3.5 rounded-xl hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5"
    >
      {t("checkoutPage.browse")}
    </Link>
  </div>
  );
};

// ─── Skeleton ───────────────────────────────────────────────────────────────

const CartSkeleton = () => (
  <div className="space-y-4 animate-pulse">
    {[1, 2, 3].map((i) => (
      <div key={i} className="flex gap-4 py-5 border-b border-border">
        <div className="w-28 h-16 bg-muted rounded-lg" />
        <div className="flex-1">
          <div className="h-4 bg-muted rounded w-3/4 mb-2" />
          <div className="h-3 bg-muted rounded w-1/3" />
        </div>
        <div className="w-20 h-4 bg-muted rounded" />
      </div>
    ))}
  </div>
);

// ─── Payment Cancelled State ────────────────────────────────────────────────

const PaymentCancelled = () => {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/20 dark:to-background flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <div className="relative mb-8">
          <div className="w-24 h-24 bg-amber-500/10 rounded-full flex items-center justify-center mx-auto relative">
            <XCircle size={48} className="text-amber-500" />
          </div>
        </div>
        <h1 className="text-3xl font-extrabold text-foreground mb-3">
          {t("checkoutPage.cancelTitle")}
        </h1>
        <p className="text-muted-foreground mb-8 leading-relaxed">
          {t("checkoutPage.cancelDesc")}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => router.push("/checkout")}
            className="bg-primary text-primary-foreground font-bold px-8 py-3.5 rounded-xl hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 flex items-center justify-center gap-2"
          >
            {t("checkoutPage.retry")} <ChevronRight size={18} />
          </button>
          <button
            onClick={() => router.push("/courses")}
            className="border border-border text-foreground/80 font-bold px-8 py-3.5 rounded-xl hover:bg-muted/30 transition-colors"
          >
            {t("checkoutPage.browse")}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Payment Not Confirmed / Failed ─────────────────────────────────────────

const PaymentIssue = ({
  kind,
  orderCode,
  onCheckAgain,
}: {
  kind: "pending" | "failed";
  orderCode: string;
  onCheckAgain: () => void;
}) => {
  const { t } = useTranslation();
  const isPending = kind === "pending";
  const Icon = isPending ? Clock : XCircle;

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <div className="text-center max-w-md" role="status">
        <div className="w-24 h-24 bg-amber-500/10 rounded-full flex items-center justify-center mx-auto mb-8">
          <Icon size={48} className="text-amber-500" aria-hidden="true" />
        </div>
        <h1 className="text-3xl font-extrabold text-foreground mb-3">
          {t(isPending ? "checkoutPage.pendingTitle" : "checkoutPage.failedTitle")}
        </h1>
        <p className="text-muted-foreground mb-4 leading-relaxed">
          {t(isPending ? "checkoutPage.pendingDesc" : "checkoutPage.failedDesc")}
        </p>
        <p className="text-sm text-muted-foreground mb-8">
          {t("checkoutPage.orderCode")}{" "}
          <span className="font-mono font-semibold text-foreground">{orderCode}</span>
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {isPending ? (
            <button
              type="button"
              onClick={onCheckAgain}
              className="bg-primary text-primary-foreground font-bold px-8 py-3.5 rounded-xl hover:bg-primary/90 transition-colors"
            >
              {t("checkoutPage.checkAgain")}
            </button>
          ) : (
            // Full load on purpose: it clears the old order from the page
            <a
              href="/checkout"
              className="bg-primary text-primary-foreground font-bold px-8 py-3.5 rounded-xl hover:bg-primary/90 transition-colors"
            >
              {t("checkoutPage.retry")}
            </a>
          )}
          <Link
            href="/help/support-inbox"
            className="border border-border text-foreground/80 font-bold px-8 py-3.5 rounded-xl hover:bg-muted/30 transition-colors"
          >
            {t("checkoutPage.contactSupport")}
          </Link>
        </div>
      </div>
    </div>
  );
};

// ─── Main Checkout Page ─────────────────────────────────────────────────────

const CheckoutPageInner = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { items, isLoading, fetchCart, removeFromCart, clearLocalCart } =
    cartStore();
  const currentUser = authenticationStore((state) => state.currentUser);
  const [selectedGateway, setSelectedGateway] =
    useState<PaymentGateway>("payos");
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [paymentCancelled, setPaymentCancelled] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [paymentIssue, setPaymentIssue] = useState<"pending" | "failed" | null>(null);
  const [checkRound, setCheckRound] = useState(0);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Calculate totals
  const subtotal = items.reduce((total, item) => total + item.price, 0);
  const totalDiscount = items.reduce((total, item) => {
    if (item.price > 0 && item.discountPrice && item.discountPrice > 0) {
      return total + (item.price - item.discountPrice);
    }
    return total;
  }, 0);
  const finalTotal = subtotal - totalDiscount;
  const isFreeOrder = items.length > 0 && finalTotal === 0;

  // Handle return URL from payOS
  useEffect(() => {
    const status = searchParams.get("status");
    const orderCode = searchParams.get("orderCode");

    if (!status || !orderCode || !currentUser?._id) return;
    if (status === "cancel") {
      setPaymentCancelled(true);
      toast.info(t("feedback.paymentCancelled"), { id: "payment" });
      return;
    }
    if (status !== "success") return;

    // The bank confirms to our server a few seconds after the redirect, so ask
    // again for a while. Only a "paid" answer counts as a successful payment.
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setIsVerifying(true);
    setPaymentIssue(null);

    const check = async (attempt: number) => {
      const res = await paymentApi.getPaymentStatus(orderCode);
      if (stopped) return;
      const paymentState = res.success ? res.data?.data?.status : undefined;

      if (paymentState === "paid") {
        clearLocalCart();
        setPaymentSuccess(true);
        toast.success(t("feedback.paymentOk"), { id: "payment" });
      } else if (paymentState && paymentState !== "pending") {
        setPaymentIssue("failed");
        toast.error(t("feedback.paymentFailed"), { id: "payment" });
      } else if (attempt < STATUS_CHECKS) {
        timer = setTimeout(() => check(attempt + 1), STATUS_CHECK_DELAY_MS);
        return;
      } else {
        setPaymentIssue("pending");
        toast.warning(t("feedback.paymentPending"), { id: "payment" });
      }
      setIsVerifying(false);
    };
    check(1);

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [searchParams, currentUser?._id, checkRound]);

  useEffect(() => {
    if (!currentUser?._id) {
      return;
    }
    // Don't fetch cart if we're coming back from payOS
    const status = searchParams.get("status");
    if (!status) {
      fetchCart();
    }
  }, [currentUser?._id]);

  const handleRemove = async (courseId: string) => {
    setRemovingId(courseId);
    const result = await removeFromCart(courseId);
    if (result.success) {
      toast.info(t("checkoutPage.removed"));
    } else {
      toast.error(result.message || t("checkoutPage.removeFailed"));
    }
    setRemovingId(null);
  };

  const handlePayment = async () => {
    if (items.length === 0) return;
    setIsProcessing(true);

    try {
      if (selectedGateway === "payos" && !isFreeOrder) {
        // payOS flow: create checkout → redirect to payOS
        const checkoutRes = await paymentApi.createCheckout("payos");
        if (!checkoutRes.success) {
          toast.error(checkoutRes.message || t("checkoutPage.createFailed"));
          setIsProcessing(false);
          return;
        }

        const checkoutUrl = checkoutRes.data?.data?.checkoutUrl;
        if (!checkoutUrl) {
          toast.error(t("checkoutPage.createFailed"));
          setIsProcessing(false);
          return;
        }

        // Redirect to payOS checkout page
        window.location.href = checkoutUrl;
        return; // Don't setIsProcessing(false) — page is navigating away
      }

      // Free order (or demo payment in local testing): complete instantly
      const checkoutRes = await paymentApi.createCheckout("demo");
      if (!checkoutRes.success) {
        toast.error(checkoutRes.message || t("checkoutPage.createFailed"));
        setIsProcessing(false);
        return;
      }

      const paymentId = checkoutRes.data?.data?._id;
      if (!paymentId) {
        toast.error(t("checkoutPage.createFailed"));
        setIsProcessing(false);
        return;
      }

      const payRes = await paymentApi.processDemoPayment(paymentId);
      if (payRes.success) {
        clearLocalCart();
        setPaymentSuccess(true);
        toast.success(t("feedback.paymentOk"), { id: "payment" });
      } else {
        toast.error(payRes.message || t("checkoutPage.payFailed"));
      }
    } catch (error: any) {
      toast.error(error?.message || t("checkoutPage.payFailed"));
    } finally {
      setIsProcessing(false);
    }
  };

  // Verifying return from payOS
  if (isVerifying) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Loader2 size={48} className="animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">{t("checkoutPage.verifying")}</p>
        </div>
      </div>
    );
  }

  // Payment success view
  if (paymentSuccess) {
    return <PaymentSuccess />;
  }

  // Not confirmed yet, or refused by the bank
  if (paymentIssue) {
    return (
      <PaymentIssue
        kind={paymentIssue}
        orderCode={searchParams.get("orderCode") || ""}
        onCheckAgain={() => setCheckRound((round) => round + 1)}
      />
    );
  }

  // Payment cancelled view
  if (paymentCancelled) {
    return <PaymentCancelled />;
  }

  // Auth check
  if (!currentUser?._id) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
        <Lock size={48} className="text-muted-foreground mb-4" />
        <h1 className="text-2xl font-bold text-foreground mb-2">
          {t("checkoutPage.signInTitle")}
        </h1>
        <p className="text-muted-foreground mb-6">
          {t("checkoutPage.signInDesc")}
        </p>
        <button
          type="button"
          onClick={() => {
            authenticationStore.getState().setState(1);
            authenticationStore.getState().setIsAuthenFromDisplay(true);
          }}
          className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          {t("checkoutPage.signIn")}
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Header */}
      <div className="bg-background border-b border-border shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button aria-label={t("a11y.back")}
              onClick={() => router.back()}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft size={22} />
            </button>
            <h1 className="text-xl font-bold text-foreground">{t("checkoutPage.title")}</h1>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <ShoppingCart size={16} />
            <span>{t("checkoutPage.count", { count: items.length })}</span>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {isLoading ? (
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <CartSkeleton />
            </div>
            <div className="h-64 bg-muted rounded-2xl animate-pulse" />
          </div>
        ) : items.length === 0 ? (
          <EmptyCart />
        ) : (
          <div className="grid lg:grid-cols-3 gap-8">
            {/* Cart Items */}
            <div className="lg:col-span-2">
              <div className="bg-background rounded-2xl border border-border shadow-sm p-6">
                <h2 className="font-bold text-lg text-foreground mb-4">
                  {t("checkoutPage.cart")} ({items.length})
                </h2>
                {items.map((item) => (
                  <CartItemRow
                    key={item._id}
                    item={item}
                    onRemove={handleRemove}
                    isRemoving={removingId === item._id}
                  />
                ))}
              </div>

              {/* Payment Methods */}
              {!isFreeOrder && (
              <div className="bg-background rounded-2xl border border-border shadow-sm p-6 mt-6">
                <h2 className="font-bold text-lg text-foreground mb-4">
                  {t("checkoutPage.methods")}
                </h2>
                <div className="space-y-3">
                  {GATEWAYS.map((gw) => (
                    <label
                      key={gw.id}
                      className={`flex items-center gap-4 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                        !gw.available
                          ? "border-border bg-muted/30 opacity-60 cursor-not-allowed"
                          : selectedGateway === gw.id
                            ? "border-primary bg-primary/5"
                            : "border-border hover:border-border"
                      }`}
                    >
                      <input
                        type="radio"
                        name="gateway"
                        value={gw.id}
                        checked={selectedGateway === gw.id}
                        onChange={() =>
                          gw.available && setSelectedGateway(gw.id)
                        }
                        disabled={!gw.available}
                        className="w-4 h-4 text-primary focus:ring-primary"
                      />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-foreground">
                            {gw.label.startsWith("checkoutPage.") ? t(gw.label) : gw.label}
                          </span>
                          {!gw.available && (
                            <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full font-medium">
                              {t("checkoutPage.soon")}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {t(gw.desc)}
                        </p>
                      </div>
                      {gw.id === "payos" && (
                        <Landmark
                          size={20}
                          className="text-primary"
                        />
                      )}
                      {gw.id === "demo" && (
                        <CreditCard
                          size={20}
                          className="text-muted-foreground"
                        />
                      )}
                    </label>
                  ))}
                </div>
              </div>
              )}
            </div>

            {/* Order Summary Sidebar */}
            <div className="lg:col-span-1">
              <div className="bg-background rounded-2xl border border-border shadow-sm p-6 sticky top-8">
                <h2 className="font-bold text-lg text-foreground mb-5">
                  {t("checkoutPage.summary")}
                </h2>

                <div className="space-y-3 mb-5">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{t("checkoutPage.subtotal")}:</span>
                    <span className="text-foreground">
                      ₫{subtotal.toLocaleString()}
                    </span>
                  </div>
                  {totalDiscount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-emerald-600 flex items-center gap-1">
                        <Tag size={14} /> {t("checkoutPage.discount")}:
                      </span>
                      <span className="text-emerald-600 font-medium">
                        -₫{totalDiscount.toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="border-t border-border pt-3 flex justify-between">
                    <span className="font-bold text-foreground">
                      {t("checkoutPage.total")}:
                    </span>
                    <span className="font-extrabold text-xl text-foreground">
                      {finalTotal === 0
                        ? t("checkoutPage.free")
                        : `₫${finalTotal.toLocaleString()}`}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handlePayment}
                  disabled={isProcessing || items.length === 0}
                  className="w-full bg-primary text-primary-foreground font-bold py-4 rounded-xl hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg hover:shadow-xl hover:-translate-y-0.5 text-base"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 size={20} className="animate-spin" /> {t("checkoutPage.processing")}
                    </>
                  ) : (
                    <>
                      <CreditCard size={20} />{" "}
                      {isFreeOrder ? t("checkoutPage.enrollFree") : t("checkoutPage.pay")}
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-2 mt-4 text-xs text-muted-foreground">
                  <Shield size={14} />
                  <span>{t("checkoutPage.secure")}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// Wrap with Suspense for useSearchParams
const CheckoutPage = () => (
  <Suspense fallback={
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 size={32} className="animate-spin text-muted-foreground" />
    </div>
  }>
    <CheckoutPageInner />
  </Suspense>
);

export default CheckoutPage;
