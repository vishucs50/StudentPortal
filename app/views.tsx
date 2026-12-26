import { useState, useEffect, ReactNode } from "react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  Activity,
  ShieldAlert,
  Lock,
  Users,
  Monitor,
  TriangleAlert,
  Download,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { toast } from "sonner";
import { limits, rules } from "../lib/rules";
export type Row = Record<string, any>;
export const when = (s: string) => new Date(s).toLocaleString();
export async function api(
  action: string,
  id?: string,
  value?: unknown,
  kind?: string,
) {
  const res = await fetch("/api/portal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, id, value, kind }),
  });
  const body = await res.json();
  if (!res.ok) throw Error(body.error);
  return body;
}
function file(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function CSV({ rows }: { rows: Row[] }) {
  return (
    <Button
      variant="outline"
      disabled={!rows.length}
      onClick={() =>
        file(
          "examshield.csv",
          [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))]
            .map((line) =>
              line
                .map(
                  (x) =>
                    '"' +
                    String(x)
                      .replace(/^[=+@-]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(","),
            )
            .join("\r\n"),
        )
      }
    >
      <Download />
      Export CSV
    </Button>
  );
}
export function Table({
  title,
  heads,
  rows,
}: {
  title: string;
  heads: string;
  rows: ReactNode[][];
}) {
  const [index, set] = useState(0),
    page = Math.min(index, Math.max(0, Math.ceil(rows.length / 10) - 1));
  return (
    <section>
      <h2>{title}</h2>
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {heads.split("|").map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * 10, page * 10 + 10).map((r, i) => (
              <tr key={i}>
                {r.map((cell, k) => (
                  <td key={k}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length ? (
        <p className="py-6 text-center">No records to display</p>
      ) : (
        rows.length > 10 && (
          <div className="flex gap-4 mt-4">
            <button disabled={!page} onClick={() => set(page - 1)}>
              Previous
            </button>
            {page + 1} / {Math.ceil(rows.length / 10)}
            <button
              disabled={(page + 1) * 10 >= rows.length}
              onClick={() => set(page + 1)}
            >
              Next
            </button>
          </div>
        )
      )}
    </section>
  );
}
export function Metrics({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="metrics">
      {items.map(([name, value], i) => {
        const Icon = [
          Activity,
          Lock,
          ShieldAlert,
          TriangleAlert,
          Monitor,
          Users,
        ][i];
        return (
          <section key={name}>
            <Icon />
            <div>
              <p>{name}</p>
              <strong>{value}</strong>
            </div>
          </section>
        );
      })}
    </div>
  );
}
export function Chart({
  title,
  rows,
  area = false,
}: {
  title: string;
  rows: Row[];
  area?: boolean;
}) {
  return (
    <section>
      <h2>{title}</h2>
      {!rows.length ? (
        <p className="py-16 text-center">No measurements yet</p>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          {area ? (
            <AreaChart data={rows}>
              <CartesianGrid vertical={false} stroke="#e5edf4" />
              <XAxis dataKey="name" fontSize={11} />
              <YAxis width={28} allowDecimals={false} />
              <Tooltip />
              <Area
                isAnimationActive={false}
                dataKey="Count"
                fill="#b1ebe6"
                stroke="#08877f"
                strokeWidth={3}
                type="monotone"
                dot
              />
            </AreaChart>
          ) : (
            <BarChart layout="vertical" data={rows}>
              <XAxis type="number" allowDecimals={false} fontSize={11} />
              <YAxis type="category" width={122} fontSize={11} dataKey="name" />
              <Tooltip />
              <Bar
                isAnimationActive={false}
                dataKey="Count"
                fill="#157f85"
                radius={[0, 5, 5, 0]}
                barSize={14}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      )}
    </section>
  );
}
export function counts(items: Row[], key: string) {
  return [...new Set<string>(items.map((i) => i[key]))].map((name) => ({
    name,
    Count: items.filter((i) => i[key] === name).length,
  }));
}
type Props = { d: Row; refresh: () => void };
async function change(
  refresh: () => void,
  action: string,
  id: string,
  value?: unknown,
  kind?: string,
) {
  if (!confirm(action + " — confirm this change?")) return;
  try {
    await api(action, id, value, kind);
    toast.success("Changes saved");
    refresh();
  } catch (e) {
    toast.error(String(e));
  }
}
const tag = (t: string) => <span className={"tag " + t}>{t}</span>;
export function Admin({ p, d, refresh }: Props & { p: number }) {
  const [filters, set] = useState<Row>({}),
    [detail, select] = useState<Row>();
  const list: Row[] = p === 2 ? (d as Row[]) : p === 1 ? d.incidents : d.users;
  const rows = list.filter((x) =>
    Object.entries(filters).every(
      ([k, v]) =>
        !v ||
        (k === "date"
          ? local(x.time).startsWith(v)
          : k === "q"
            ? Object.values(x).join(" ").toLowerCase().includes(v.toLowerCase())
            : x[k] === v),
    ),
  );
  function filter(keys: string[]) {
    return (
      <div className="flex flex-wrap gap-2 mb-4">
        <input
          placeholder="Search records"
          aria-label="Search"
          onChange={(e) => set({ ...filters, q: e.target.value })}
        />
        {keys.map((k) => (
          <select
            key={k}
            aria-label={k}
            onChange={(e) => set({ ...filters, [k]: e.target.value })}
          >
            <option value="">All · {k}</option>
            {counts(list, k).map((x) => (
              <option key={x.name}>{x.name}</option>
            ))}
          </select>
        ))}
        {p !== 3 && (
          <input
            aria-label="Date"
            type="date"
            onChange={(e) => set({ ...filters, date: e.target.value })}
          />
        )}
        {p === 2 && <CSV rows={rows} />}
      </div>
    );
  }
  function logs(items: Row[]) {
    return (
      <Table
        title={p === 2 ? "Access history" : "Recent activity"}
        heads="Action|User|Decision|HTTP|Time|Origin|Resource|Role|IP|Device"
        rows={items.map((x) => [
          x.action,
          x.userId,
          tag(x.decision),
          x.status,
          when(x.time),
          x.origin,
          x.resource,
          x.role,
          x.ip,
          x.device,
        ])}
      />
    );
  }
  if (p === 2)
    return (
      <>
        {filter(["role", "action", "decision", "origin"])}
        {logs(rows)}
      </>
    );
  if (p === 1)
    return (
      <>
        {filter(["severity", "type", "status", "origin"])}
        {detail && (
          <section>
            <button className="float-right" onClick={() => select(undefined)}>
              Close
            </button>
            <h2>
              #{detail.id} · {detail.type}
            </h2>
            {detail.reason}
            <p>
              {detail.userId} · {detail.resource} · {detail.ip} ·{" "}
              {when(detail.time)}
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              {["Acknowledged", "Resolved", "Open"]
                .filter((v) => v !== detail.status)
                .map((v) => (
                  <Button
                    key={v}
                    variant="outline"
                    onClick={() =>
                      change(refresh, "Incident", String(detail.id), v)
                    }
                  >
                    {v === "Open"
                      ? "Reopen"
                      : v === "Resolved"
                        ? "Resolve"
                        : "Acknowledge"}
                  </Button>
                ))}
            </div>
          </section>
        )}
        <Table
          title="Incident queue"
          heads="Detection|Severity|Status|Account|Time|Origin"
          rows={rows.map((x) => [
            <button onClick={() => select(x)}>{x.type}</button>,
            tag(x.severity),
            tag(x.status),
            x.userId,
            when(x.time),
            x.origin,
          ])}
        />
      </>
    );
  if (p === 5)
    return (
      <>
        <section>
          <h2>Access rules</h2>Students need enrollment and an active paper
          window. Keys open at publication. Faculty manage assigned files.
          Administrators manage all exams, permissions and monitoring.
          <p className="mt-3">
            Lockout lasts {limits.lockMinutes} minutes. Risk counts each
            detection once over {limits.riskHours} hours, capped at 100. Low
            0–29 · Medium 30–69 · High 70–100. Device and volume signals require
            review.
          </p>
        </section>
        <Table
          title="Detection rules"
          heads="Event|Trigger|Points"
          rows={Object.entries(rules).map(([t, [w, r]]) => [t, r, w])}
        />
      </>
    );
  const {
    incidents: i,
    users: u,
    sessions: s,
  }: { incidents: Row[]; users: Row[]; sessions: Row[] } = d as any;
  function accounts(items: Row[]) {
    return (
      <Table
        title={p === 3 ? "Directory" : "Highest-risk accounts"}
        heads="Account|Role|Risk|Contributing events|Lock|Sessions"
        rows={items.map((x) => [
          x.email,
          p !== 3 || x.lab ? (
            x.role
          ) : (
            <select
              aria-label={"Role " + x.id}
              value={x.role}
              onChange={(e) => change(refresh, "Role", x.id, e.target.value)}
            >
              {["Faculty", "Student", "Admin"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          ),
          <>
            {tag(x.level)} {x.score}
          </>,
          x.reasons.map((r: string) => r + " +" + rules[r][0]).join(", ") ||
            "—",
          Date.parse(x.locked) > Date.now() ? (
            <button onClick={() => change(refresh, "Unlock", x.id)}>
              Unlock
            </button>
          ) : (
            "Clear"
          ),
          s.filter((y) => y.userId === x.id).length,
        ])}
      />
    );
  }
  if (p === 3)
    return (
      <>
        {filter(["role", "level"])}
        {accounts(rows)}
        <Table
          title="Active sessions"
          heads="Account|Device|Last activity|Action"
          rows={s
            .filter((y) => rows.some((x) => x.id === y.userId))
            .map((y) => [
              y.userId,
              y.device,
              when(y.last),
              <button onClick={() => change(refresh, "Revoke", y.id)}>
                Revoke {y.current ? "(current)" : ""}
              </button>,
            ])}
        />
      </>
    );
  return (
    <>
      <Metrics
        items={[
          ["Security events", i.length],
          ["Failed logins", d.failed],
          ["Blocked resources", d.blocked],
          ["Open incidents", i.filter((x) => x.status === "Open").length],
          ["Active sessions", s.length],
          ["High-risk accounts", u.filter((x) => x.score >= 70).length],
        ]}
      />
      <div className="charts">
        <Chart
          title="Incidents · last 7 days"
          area
          rows={Array.from({ length: 7 }, (_, k) => {
            const t = new Date();
            t.setDate(t.getDate() + k - 6);
            return {
              name: t.toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
              }),
              Count: i.filter(
                (x) => new Date(x.time).toDateString() === t.toDateString(),
              ).length,
            };
          })}
        />
        <Chart title="Threat types" rows={counts(i, "type")} />
      </div>
      <section>
        <div className="flex flex-wrap gap-4 items-center">
          <b>Incident severity</b>
          {["High", "Medium"].map((t) => (
            <span key={t}>
              {tag(t)} {i.filter((x) => x.severity === t).length}
            </span>
          ))}
          <small className="ml-auto">
            All activity including simulation lab
          </small>
        </div>
      </section>
      {logs(d.recent)}
      {accounts(
        u
          .filter((x) => x.score)
          .sort((a, b) => b.score - a.score)
          .slice(0, 5),
      )}
    </>
  );
}
function local(s: string) {
  const t = new Date(s);
  return new Date(+t - t.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export function Exams({ d, role, refresh }: Props & { role: string }) {
  const [edit, set] = useState<Row>(),
    [now, tick] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      {role === "Admin" && (
        <Button className="mb-4" onClick={() => set({})}>
          Create examination
        </Button>
      )}
      {edit && (
        <section>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                v: Row = Object.fromEntries(f);
              for (const k of ["start", "end", "release"])
                v[k] = new Date(v[k]);
              if (!(v.start < v.end && v.end <= v.release))
                return toast.error("Start before end, release at or after end");
              change(refresh, "Save", "none", {
                ...v,
                id: edit.id,
                students: f.getAll("students"),
              });
            }}
          >
            {["subject", "code", "start", "end", "release"].map((k) => (
              <label className="capitalize" key={k}>
                {k}
                <input
                  type={
                    ["subject", "code"].includes(k) ? "text" : "datetime-local"
                  }
                  name={k}
                  required
                  defaultValue={
                    edit[k] &&
                    (["subject", "code"].includes(k) ? edit[k] : local(edit[k]))
                  }
                />
              </label>
            ))}
            {["Faculty", "Student"].map((r) => (
              <label key={r}>
                {r === "Student"
                  ? "Enrolled students (Ctrl / Cmd to select multiple)"
                  : r}
                <select
                  name={r === "Faculty" ? "facultyId" : "students"}
                  multiple={r === "Student"}
                  required={r === "Faculty"}
                  defaultValue={
                    r === "Faculty"
                      ? edit.facultyId
                      : edit.students?.map((s: Row) => s.userId)
                  }
                >
                  {d.people
                    .filter((x: Row) => x.role === r)
                    .map((x: Row) => (
                      <option key={x.id} value={x.id}>
                        {x.name} · {x.id}
                      </option>
                    ))}
                </select>
              </label>
            ))}
            <Button>Save schedule</Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => set(undefined)}
            >
              Cancel
            </Button>
          </form>
        </section>
      )}
      <div className="split">
        {[...d.exams]
          .sort(
            (a, b) =>
              Number(Date.parse(a.end) <= now) -
              Number(Date.parse(b.end) <= now),
          )
          .map((e) => {
            const start = Date.parse(e.start),
              end = Date.parse(e.end),
              delta = Math.ceil(((now < start ? start : end) - now) / 1000);
            return (
              <section key={e.id}>
                {role === "Admin" && (
                  <button
                    className="float-right"
                    onClick={() => {
                      set(e);
                      window.scrollTo(0, 0);
                    }}
                  >
                    Edit
                  </button>
                )}
                <small>
                  {e.code} · {e.faculty.name}
                </small>
                <h2>{e.subject}</h2>
                {tag(
                  delta <= 0
                    ? "Completed"
                    : (now < start ? "Starts in " : "Ends in ") +
                        Math.floor(delta / 3600) +
                        "h " +
                        (Math.floor(delta / 60) % 60) +
                        "m " +
                        (delta % 60) +
                        "s",
                )}
                <p className="my-4">
                  {when(e.start)} – {when(e.end)}
                  <br />
                  Key release · {when(e.release)}
                </p>
                {["paper", "key"].map((k, j) => {
                  const exists = e.resources.some((r: Row) => r.kind === k);
                  return (
                    <div
                      key={k}
                      className="flex flex-wrap items-center gap-2 border-t py-2"
                    >
                      <b>{j ? "Answer key" : "Question paper"}</b>
                      <small>
                        {exists ? e.access[j] || "Available" : "Missing"}
                      </small>
                      <Button
                        variant="outline"
                        disabled={!exists}
                        onClick={async () => {
                          try {
                            file(
                              e.code + "-" + k + ".txt",
                              (await api("Download", e.id, undefined, k)).text,
                            );
                          } catch (err) {
                            toast.error(String(err));
                          }
                        }}
                      >
                        <Download />
                        Request
                      </Button>
                      {role !== "Student" && (
                        <label className="my-1">
                          Upload .txt
                          <input
                            type="file"
                            accept=".txt"
                            onChange={async (ev) => {
                              const f = ev.target.files?.[0];
                              if (f && f.size <= 100000)
                                change(
                                  refresh,
                                  "Upload",
                                  e.id,
                                  await f.text(),
                                  k,
                                );
                              else toast.error("Choose up to 100 KB");
                            }}
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
              </section>
            );
          })}
      </div>
      {!d.exams.length && <section>No exams assigned</section>}
    </>
  );
}
