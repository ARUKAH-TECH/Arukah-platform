// Teacher-submission status labels. "Published" and "Completed" come from the
// examination itself once one has been created from the submission.

export type SubStatus = "draft" | "pending_review" | "rejected_no_scheme" | "returned" | "resubmitted" | "approved" | "rejected" | "scheduled";

export type SubGroup = "draft" | "pending" | "returned" | "approved" | "rejected";

export function subStatus(status: string, examStatus?: string | null): { label: string; group: SubGroup; tone: string } {
  if (status === "scheduled") {
    if (examStatus === "published") return { label: "Published", group: "approved", tone: "bg-green-100 text-green-900" };
    if (examStatus === "closed") return { label: "Completed", group: "approved", tone: "bg-zinc-200 text-zinc-900" };
    if (examStatus === "cancelled") return { label: "Cancelled by the administrator", group: "rejected", tone: "bg-red-100 text-red-900" };
    return { label: "Approved · Scheduled", group: "approved", tone: "bg-green-100 text-green-900" };
  }
  switch (status) {
    case "draft":
      return { label: "Draft", group: "draft", tone: "bg-zinc-100 text-zinc-800" };
    case "pending_review":
      return { label: "Submitted · Pending administrator review", group: "pending", tone: "bg-blue-100 text-blue-900" };
    case "resubmitted":
      return { label: "Resubmitted · Pending administrator review", group: "pending", tone: "bg-blue-100 text-blue-900" };
    case "rejected_no_scheme":
      return { label: "Rejected — No marking scheme", group: "returned", tone: "bg-amber-100 text-amber-950" };
    case "returned":
      return { label: "Returned for correction", group: "returned", tone: "bg-amber-100 text-amber-950" };
    case "approved":
      return { label: "Approved", group: "approved", tone: "bg-green-100 text-green-900" };
    default:
      return { label: "Rejected", group: "rejected", tone: "bg-red-100 text-red-900" };
  }
}

export const ghanaShow = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" })
    : "—";

/** ISO → "yyyy-mm-ddThh:mm" in Ghana time (UTC) for a datetime-local field. */
export const toLocalField = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16) : "");
