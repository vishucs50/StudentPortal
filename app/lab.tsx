import { useState } from "react";
import { Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Row, Chart, counts, Table, Metrics, CSV, api, when } from "./views";
import { scenarios, repetitions } from "../lib/scenarios";
export function Lab({
  d,
  evaluation,
  refresh,
}: {
  d: Row;
  evaluation: boolean;
  refresh: () => void;
}) {
  const [running, set] = useState(0);
  const runs: Row[] = d.runs;
  async function run(ids: number[]) {
    for (const n of ids) {
      set(n);
      try {
        const result = await api("Run", String(n));
        toast(result.scenario + (result.passed ? " passed" : " failed"));
      } catch (e) {
        toast.error(String(e));
      }
    }
    set(0);
    refresh();
  }
  const rate = (list: Row[]) =>
    list.length
      ? Math.round((100 * list.filter((x) => x.passed).length) / list.length) +
        "%"
      : "—";
  const suspicious = runs.filter((x) => x.expected !== "None");
  return (
    <>
      <div className="flex flex-wrap items-center gap-4 mb-5">
        <p className="mr-auto">
          Measured requests from dedicated fictional accounts
        </p>
        {!evaluation && (
          <Button
            disabled={!!running}
            onClick={() => run(scenarios.map((_, k) => k + 1))}
          >
            <Play />
            {running ? "Running " + running + "…" : "Run All Scenarios"}
          </Button>
        )}
        <CSV rows={runs} />
      </div>
      {evaluation ? (
        <>
          <Metrics
            items={[
              ["Scenario pass rate", rate(runs)],
              [
                "Suspicious detected",
                suspicious.filter((x) => x.expected === x.observed).length +
                  " / " +
                  suspicious.length,
              ],
              [
                "Normal flagged",
                runs.filter(
                  (x) => x.expected === "None" && x.observed !== "None",
                ).length,
              ],
              [
                "Authorization pass rate",
                rate(
                  runs.filter((x) => x.wanted === 403 || x.expected === "None"),
                ),
              ],
              [
                "Mean execution",
                runs.length
                  ? Math.round(
                      runs.reduce((sum, x) => sum + x.duration, 0) /
                        runs.length,
                    ) + " ms"
                  : "—",
              ],
              ["Measured runs", runs.length],
            ]}
          />
          <div className="split">
            <Chart
              title="Lab incidents by category"
              rows={counts(
                d.incidents.filter((x: Row) => x.origin === "Lab"),
                "type",
              )}
            />
            <Chart
              title="Scenario outcomes"
              rows={counts(
                runs.map((x) => ({ result: x.passed ? "Passed" : "Failed" })),
                "result",
              )}
            />
          </div>
        </>
      ) : (
        <>
          <p className="mb-4">
            Cooldown of 70 seconds per scenario, or 10 minutes 5 seconds for
            failed logins.
          </p>
          <div className="split">
            {scenarios.map(([title, t, status], i) => (
              <section key={title}>
                <h2>
                  {i + 1}. {title}
                </h2>
                <p>
                  Expected · HTTP {status} · {t === "None" ? "No incident" : t}{" "}
                  {repetitions(i + 1) > 1
                    ? " · " + repetitions(i + 1) + " attempts"
                    : ""}
                </p>
                <Button
                  className="mt-4"
                  variant="outline"
                  disabled={!!running}
                  onClick={() => run([i + 1])}
                >
                  <Play />
                  {running === i + 1 ? "Running…" : "Run scenario"}
                </Button>
              </section>
            ))}
          </div>
        </>
      )}
      <Table
        title="Measured results"
        heads="Scenario|Result|Expected|Observed|Duration|Time"
        rows={runs.map((x) => [
          x.scenario,
          <span className={x.passed ? "tag" : "tag High"}>
            {x.passed ? "Pass" : "Fail"}
          </span>,
          x.wanted + " · " + x.expected,
          (x.actual || "No response") + " · " + x.observed,
          x.duration + " ms",
          when(x.time),
        ])}
      />
    </>
  );
}
