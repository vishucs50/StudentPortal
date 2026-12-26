import { limits } from "./rules";
export const scenarios = [
  ["Authorized paper download", "None", 200],
  ["Repeated login failures", "Failed logins", 401],
  ["Premature paper request", "Early paper", 403],
  ["Restricted admin API", "Role violation", 403],
  ["Answer key before release", "Unpublished key", 403],
  ["Overlapping device sessions", "Concurrent devices", 200],
  ["Excessive paper downloads", "Download burst", 429],
  ["Unassigned examination", "Cross-exam access", 403],
  ["Excessive API activity", "API burst", 429],
] as const;
export const repetitions = (n: number) =>
  n === 2
    ? limits.failed
    : n === 7
      ? limits.downloads + 1
      : n === 9
        ? limits.requests + 1
        : 1;
