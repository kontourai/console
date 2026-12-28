import type { TrustBundle, VerificationPolicy } from "@kontourai/surface";

/** Survey names its review policy explicitly. Extend it for this claim so
 * Surface requires both the review and the demo's source validity rule. */
export function bindReviewPolicy(
  bundle: TrustBundle,
  claimId: string,
  validity: "commit" | "historical",
) {
  const matches = bundle.claims.filter((c) => c.id === claimId);
  const claim = matches[0];
  const producers = bundle.policies.filter((p) => p.id === claim?.verificationPolicyId);
  const review = producers[0];
  if (matches.length !== 1 || producers.length !== 1 ||
      review.id !== "survey.review-outcome.v1" || review.validityRule.kind !== "manual" ||
      !review.requiredMethods?.includes("attestation")) {
    throw new Error("Expected a unique Survey review with an attestation policy");
  }

  const policy: VerificationPolicy = {
    ...review,
    id: `policy.${claim.claimType}.${validity}.review-v1`,
    claimType: claim.claimType,
    reviewAuthority: "revenue-ops",
    impactLevel: "high",
    validityRule: { kind: validity },
    acceptanceCriteria: [
      ...review.acceptanceCriteria,
      validity === "commit"
        ? "the grounding snapshot's integrity-ref still matches the source's current content hash"
        : "the amount is read from the system-of-record entry for the stated quarter",
    ],
    stalenessTriggers: validity === "commit"
      ? [...review.stalenessTriggers, "source content hash advanced past the grounding snapshot"]
      : review.stalenessTriggers,
  };
  bundle.policies.push(policy);
  claim.verificationPolicyId = policy.id;
  return claim;
}
