export const ACTION_CODES = [
  "reorder_urgent",
  "reorder_standard",
  "expedite_supplier",
  "investigate_demand_spike",
  "pause_replenishment",
  "promote_overstock",
  "verify_stock_count",
] as const;

export type ActionCode = (typeof ACTION_CODES)[number];

export const ACTION_LABELS: Record<ActionCode, string> = {
  reorder_urgent: "Reorder today",
  reorder_standard: "Place a reorder now",
  expedite_supplier: "Ask the supplier to expedite",
  investigate_demand_spike: "Check what drove the spike",
  pause_replenishment: "Pause replenishment",
  promote_overstock: "Promote to clear stock",
  verify_stock_count: "Verify the on-hand count",
};

export const ACTION_DESCRIPTIONS: Record<ActionCode, string> = {
  reorder_urgent: "Less than a day of stock at this week's run rate. Place the order today.",
  reorder_standard: "Coverage is under three days. Reorder before the next delivery cycle.",
  expedite_supplier: "Demand rose and stock will not cover the usual lead time.",
  investigate_demand_spike: "Demand moved far from last week. Find the cause before changing the order.",
  pause_replenishment: "Sales fell sharply. Hold the next replenishment until the trend is clear.",
  promote_overstock: "Sales fell while stock stays high. Move the stock before it ages.",
  verify_stock_count: "The numbers look inconsistent with the shelf. Recount before acting.",
};
