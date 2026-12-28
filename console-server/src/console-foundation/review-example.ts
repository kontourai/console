import type { InitiativeReview } from "@kontourai/console-core";

// Same input as a real producer. Reserved destinations never leave the demo.
export function exampleReview(now: number): InitiativeReview {
  return {
    schema: "kontour.initiatives/1", observedAt: now, refreshBy: now + 900_000,
    projects: [
      {
        name: "Delivery tracker", phase: "monitored", href: "https://delivery.invalid/",
        checks: [{ label: "Map loads", state: "pass" }, { label: "Arrival time on mobile", state: "missing" }],
        next: "Ask for a phone recording showing the arrival time. The desktop map alone cannot confirm it.",
      },
      {
        name: "Checkout", phase: "monitored", href: "https://checkout.invalid/",
        checks: [{ label: "Order placed", state: "pass" }, { label: "Receipt includes delivery fee", state: "fail" }],
        next: "Customers could see a different total on their receipt. Compare a paid order with its receipt before release.",
      },
      {
        name: "Returns", phase: "monitored", href: "https://returns.invalid/",
        checks: [{ label: "Return label downloads", state: "pass" }],
        next: "Check the next build after it ships.",
      },
    ],
  };
}
