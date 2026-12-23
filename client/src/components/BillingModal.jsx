import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useState } from "react";
import { PLANS } from "../lib/data.js";
import { useDispatch, useSelector } from "react-redux";
import createOrder from "../features/createOrder.js";
import verifyPayment from "../features/verifyPayment.js";
import getCurrentUser from "../features/getCurrentUser.js";
import { setUserData } from "../redux/userSlice.js";

export default function BillingModal({ open, onClose }) {
  const { userData } = useSelector((state) => state.user);
  const plan = PLANS[userData?.planId] ?? PLANS["free"];
  const credits = userData?.credits ?? plan?.credits ?? 125;
  const totalCredits = userData?.totalCredits ?? plan?.totalCredits ?? 125;
  const dispatch = useDispatch();
  const [isUpgrading, setIsUpgrading] = useState(false);

  async function handleUpgradeButton(planId) {
    setIsUpgrading(true);

    try {
      const payload = {
        planId,
      };

      const { order, plan } = await createOrder(payload);

      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: order?.amount,
        currency: order?.currency,
        name: "Choreograph AI",
        description: `${plan?.name} Plan`,
        order_id: order?.id,
        handler: async (res) => {
          try {
            await verifyPayment(res);

            const updatedUser = await getCurrentUser();
            dispatch(setUserData(updatedUser));
          } catch (error) {
            console.error("[Plan-Purchase-Handler Error", {
              status: error.response?.status,
              message: error.message,
              data: error.response?.data,
            });

            alert(
              "Could not confirm your payment. Refresh the page before paying again.",
            );
          }
        },
        theme: {
          color: "#446388",
        },
      };

      const razorpay = new window.Razorpay(options);
      razorpay.open();
    } catch (error) {
      console.error("[Plan-Purchase Error]", error.message);
      alert("Could not start the payment. Please try again.");
    } finally {
      setIsUpgrading(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="billing-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black z-50"
          />

          {/* Billing Drawer */}
          <motion.div
            key="billing-drawer"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.25 }}
            className="fixed right-0 top-0 z-50 flex h-dvh w-full max-w-[380px] flex-col gap-6 overflow-y-auto p-6 bg-app sm:rounded-l-[28px]"
            onKeyDown={(e) => e.key === "Escape" && onClose()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="billing-title"
          >
            {/* Header */}
            <div className="flex items-center justify-between">
              <h2
                id="billing-title"
                className="text-xl font-semibold tracking-tight"
              >
                Plans and credits
              </h2>

              <button
                autoFocus
                onClick={onClose}
                aria-label="Close billing"
                className="w-9 h-9 -mr-2 rounded-full text-ink-muted hover:bg-hover flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Current Plan */}
            <div>
              <div className="flex justify-between items-baseline text-sm mb-2.5">
                <span className="font-semibold">{plan.name} plan</span>
                <span className="text-ink-soft tabular-nums">
                  {credits} of {totalCredits} credits left
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-fill overflow-hidden">
                <div
                  className="h-full rounded-full bg-marker transition-all duration-500"
                  style={{
                    width: `${((credits || 0) / (totalCredits || 1)) * 100}%`,
                  }}
                ></div>
              </div>
            </div>

            {/* Paid Plans */}
            <div className="flex flex-col gap-2.5">
              {[PLANS.starter, PLANS.pro].map((paidPlan) => (
                <div
                  key={paidPlan.id}
                  className="flex items-center justify-between gap-4 py-4.5 pl-5 pr-4 rounded-[22px] bg-surface"
                >
                  <div>
                    <h3 className="text-[15px] font-semibold">
                      {paidPlan.name}
                    </h3>
                    <p className="text-2xl font-semibold tracking-tight tabular-nums">
                      ₹{paidPlan.amount}
                    </p>
                    <p className="text-[13px] text-ink-soft">
                      {paidPlan.credits} credits for {paidPlan.validity} days
                    </p>
                  </div>
                  <button
                    onClick={() => handleUpgradeButton(paidPlan.id)}
                    disabled={isUpgrading}
                    className="px-4.5 py-2.5 rounded-full text-sm font-semibold bg-accent text-on-accent hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                  >
                    Upgrade
                  </button>
                </div>
              ))}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
