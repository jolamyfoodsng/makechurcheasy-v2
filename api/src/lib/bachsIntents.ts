import clientPromise from "@/lib/mongodb";
import { COLLECTIONS } from "@/lib/db";
import { getBachsCheckoutSession } from "@/lib/bachs";
import { completeBachsPayment } from "@/lib/completeMtnMomoPayment";
import { paymentDetailsFromIntent, reportPaymentToTelegram } from "@/lib/paymentTelegramNotifications";
import type { BachsIntent, BachsIntentStore, BachsSettlementDeps } from "@/lib/bachsSettlement";

export async function getBachsIntentsCollection() {
  const db = (await clientPromise).db();
  return db.collection<any>(COLLECTIONS.BACHS_INTENTS);
}

/** Wires settlement to MongoDB, Bachs.io and the shared plan-completion path. */
export async function createBachsSettlementDeps(source: string): Promise<BachsSettlementDeps> {
  const intents = await getBachsIntentsCollection();
  const store: BachsIntentStore = {
    async transition(id, fromStatuses, set) {
      const result = await intents.updateOne({ _id: id, status: { $in: fromStatuses } }, { $set: set });
      return result.modifiedCount === 1;
    },
    async findById(id) {
      return (await intents.findOne({ _id: id })) as BachsIntent | null;
    },
  };
  return {
    store,
    getCheckoutSession: (checkoutId) => getBachsCheckoutSession(checkoutId),
    completePayment: (input) => completeBachsPayment(input) as Promise<Record<string, unknown>>,
    reportFailure: (intent, reason) => {
      reportPaymentToTelegram(paymentDetailsFromIntent(intent, {
        outcome: "failed",
        provider: "bachs",
        reference: intent.reference,
        failureReason: reason,
        source,
      }));
    },
  };
}
