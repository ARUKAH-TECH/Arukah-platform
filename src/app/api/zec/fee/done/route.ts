import { confirmFee } from "@/server/zec/fees";

// Paystack sends the payer here after paying (?reference=ZF-…). We ask
// Paystack directly before adding the month, then return to the dashboard.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = (url.searchParams.get("reference") ?? url.searchParams.get("trxref") ?? "").toUpperCase();
  const { state } = await confirmFee(reference);
  return Response.redirect(new URL(`/zec/home?tab=exams&paid=${state}`, url.origin), 303);
}
