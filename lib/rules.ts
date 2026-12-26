export const limits = {
  failed: 5,
  loginMinutes: 5,
  lockMinutes: 10,
  downloads: 5,
  requests: 40,
  riskHours: 24,
};
export const rules: Record<string, [number, string]> = {
  "Failed logins": [
    25,
    limits.failed + " failed attempts in " + limits.loginMinutes + " minutes",
  ],
  "Early paper": [30, "Paper requested before the exam started"],
  "Unpublished key": [40, "Key requested before publication"],
  "Role violation": [30, "Role cannot use this operation"],
  "Cross-exam access": [30, "Exam is outside assigned resources"],
  "Concurrent devices": [15, "Overlapping sessions on different devices"],
  "Download burst": [
    20,
    "More than " + limits.downloads + " downloads per minute",
  ],
  "API burst": [15, "More than " + limits.requests + " requests per minute"],
};
export function risk(events: { type: string; time: Date }[]) {
  const reasons = [
    ...new Set(
      events
        .filter((e) => +e.time > Date.now() - limits.riskHours * 3600000)
        .map((e) => e.type),
    ),
  ];
  const score = Math.min(
    100,
    reasons.reduce((sum, t) => sum + rules[t][0], 0),
  );
  return {
    score,
    level: score >= 70 ? "High" : score >= 30 ? "Medium" : "Low",
    reasons,
  };
}
