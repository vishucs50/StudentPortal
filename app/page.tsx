"use client";
import { useEffect, useState } from "react";
import { signIn, signOut } from "next-auth/react";
import { toast } from "sonner";
import {
  ShieldCheck,
  LayoutDashboard,
  Users,
  FileClock,
  TriangleAlert,
  BookOpen,
  FlaskConical,
  ChartColumn,
  Settings2,
  LogOut,
  PanelLeft,
  UserRound,
  RefreshCw,
  ArrowRight,
  GraduationCap,
  School,
  Eye,
  EyeOff,
  LockKeyhole,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Admin, Exams, Table, when, api, Row } from "./views";
import { Lab } from "./lab";
const nav = [
  "Overview",
  "Incidents",
  "Audit logs",
  "Users & sessions",
  "Examinations",
  "Security policies",
  "Simulation lab",
  "Evaluation",
  "My account",
];
const icons = [
  LayoutDashboard,
  TriangleAlert,
  FileClock,
  Users,
  BookOpen,
  Settings2,
  FlaskConical,
  ChartColumn,
  UserRound,
];
function Brand() {
  return (
    <div className="brand">
      <ShieldCheck size={32} />
      ExamShield
    </div>
  );
}
function Login({ reload }: { reload: () => void }) {
  const [email, set] = useState("admin1@campus.test"),
    [busy, wait] = useState(false),
    [show, toggle] = useState(false),
    [error, msg] = useState("");
  return (
    <div className="login">
      <section>
        <Brand />
        <div className="hero">
          <svg viewBox="0 0 400 290" aria-hidden="true">
            <defs>
              <pattern
                id="grid"
                width="22"
                height="22"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="1" cy="1" r="1" fill="#79d8eb" opacity=".27" />
              </pattern>
              <linearGradient id="fill" x2="1" y2="1">
                <stop stopColor="#20ccbc" />
                <stop offset="1" stopColor="#114477" />
              </linearGradient>
            </defs>
            <rect width="400" height="290" fill="url(#grid)" />
            {[80, 111, 139].map((r) => (
              <circle
                key={r}
                cx="200"
                cy="145"
                r={r}
                fill="none"
                stroke="#51c6c6"
                opacity=".32"
                strokeDasharray={r === 111 ? "4 6" : ""}
              />
            ))}
            <g stroke="#67e7d5" fill="none">
              <path
                d="M42 96H94L145 145H255L310 90H366M36 202H100L156 155H250L300 204H365"
                opacity=".7"
              />
              {[
                [42, 96],
                [366, 90],
                [36, 202],
                [365, 204],
                [200, 34],
                [200, 256],
              ].map(([x, y]) => (
                <circle key={y} cx={x} cy={y} r="4" fill="#4bdccb" />
              ))}
              <path
                d="M200 45Q240 72 281 77V141Q278 208 200 244Q122 208 119 141V77Q160 72 200 45Z"
                fill="url(#fill)"
                strokeWidth="2"
              />
              <path
                d="M200 61Q237 85 267 89V141Q266 197 200 228Q134 197 133 141V89Q163 85 200 61Z"
                fill="#112f50"
                opacity=".85"
              />
            </g>
            <School
              x="158"
              y="102"
              width="84"
              height="84"
              color="#c3fff7"
              strokeWidth="1.25"
            />
          </svg>
          <h1>
            Examination security
            <br />
            in one place.
          </h1>
          <p>
            Manage exam resources, monitor access and investigate suspicious
            activity.
          </p>
        </div>
        <small>UNIVERSITY EXAMINATION PORTAL</small>
      </section>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          msg("");
          try {
            const device = (localStorage.device ??= crypto.randomUUID());
            const result = await signIn("credentials", {
              redirect: false,
              email,
              password: new FormData(e.currentTarget).get("password"),
              device,
            });
            if (result?.ok && !result.error) reload();
            else msg("Invalid credentials or temporarily locked account.");
          } catch {
            msg("Unable to connect. Try again.");
          } finally {
            wait(false);
          }
        }}
      >
        <div className="mobile">
          <Brand />
        </div>
        <h1>Welcome back</h1>
        <p>Sign in to your ExamShield account.</p>
        <label>
          Email address
          <input
            required
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Password
          <div className="relative">
            <input
              required
              type={show ? "text" : "password"}
              name="password"
              placeholder="Enter your password"
              autoComplete="current-password"
            />
            <button
              aria-label="Show or hide password"
              type="button"
              className="eye"
              onClick={() => toggle(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </label>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy}>
          {busy ? "Signing in…" : "Sign in"} <ArrowRight />
        </Button>
        <fieldset>
          <legend>Demo accounts</legend>
          <div className="flex gap-2">
            {[ShieldCheck, BookOpen, GraduationCap].map((Icon, i) => {
              const role = ["Admin", "Faculty", "Student"][i],
                id = role.toLowerCase() + "1@campus.test";
              return (
                <button
                  key={role}
                  type="button"
                  className={email === id ? "selected" : ""}
                  onClick={() => set(id)}
                >
                  <Icon />
                  {role}
                </button>
              );
            })}
          </div>
          <small className="flex gap-2 mt-4 items-center">
            <LockKeyhole size={15} />
            Use the demo password from README.md
          </small>
        </fieldset>
      </form>
    </div>
  );
}
export default function Page() {
  const [user, U] = useState<Row | null>(),
    [page, P] = useState(0),
    [data, D] = useState<Row>(),
    [collapsed, C] = useState(false),
    [loading, L] = useState(false);
  async function load(p: number, me = user) {
    if (!me) return;
    L(true);
    try {
      const result = await api(
        p === 4
          ? "Exams"
          : p === 8
            ? "Account"
            : p === 2
              ? "Logs"
              : "Dashboard",
      );
      P(p);
      D(result);
    } catch (e) {
      toast.error(String(e));
      if (String(e).includes("expired")) U(null);
    } finally {
      L(false);
    }
  }
  async function init() {
    try {
      const me = await api("Account");
      U(me);
      await load(me.role === "Admin" ? 0 : 4, me);
    } catch {
      U(null);
    }
  }
  useEffect(() => {
    init();
  }, []);
  if (user === undefined) return <div className="skeleton" />;
  if (!user) return <Login reload={init} />;
  const refresh = () => load(page);
  return (
    <div className={collapsed ? "shell folded" : "shell"}>
      <aside>
        <Brand />
        {nav.map((title, i) => {
          const Icon = icons[i];
          return user.role === "Admin" || [4, 8].includes(i) ? (
            <div key={i}>
              {[0, 4, 6].includes(i) && (
                <small>
                  {i === 0 ? "MONITORING" : i === 4 ? "MANAGEMENT" : "TESTING"}
                </small>
              )}
              <button
                title={title}
                className={page === i ? "selected" : ""}
                onClick={() => {
                  load(i);
                  if (innerWidth < 800) C(false);
                }}
              >
                <Icon />
                <span>{title}</span>
              </button>
            </div>
          ) : null;
        })}
        <button className="mt-auto" title="Sign out" onClick={() => signOut()}>
          <LogOut />
          <span>Sign out</span>
        </button>
      </aside>
      <main>
        <header>
          <button aria-label="Toggle navigation" onClick={() => C(!collapsed)}>
            <PanelLeft />
          </button>
          <span>ExamShield &nbsp; / &nbsp; {nav[page]}</span>
          <button
            className="ml-auto flex items-center gap-3"
            onClick={() => load(8)}
          >
            <div className="text-right">
              {user.name}
              <small className="block">{user.role}</small>
            </div>
            <b className="avatar">
              {user.name
                .split(" ")
                .map((x: string) => x[0])
                .join("")}
            </b>
          </button>
        </header>
        <article>
          <div className="flex items-center justify-between mb-6">
            <h1>
              {page === 0
                ? "Security overview"
                : page === 6
                  ? "Security Simulation Lab"
                  : nav[page]}
            </h1>
            <Button
              variant="outline"
              aria-label="Refresh"
              disabled={loading}
              onClick={refresh}
            >
              <RefreshCw size={16} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
          {loading ? (
            <div className="skeleton" />
          ) : !data ? (
            <p>Unable to load. Refresh to retry.</p>
          ) : page === 4 ? (
            <Exams d={data} role={user.role} refresh={refresh} />
          ) : page === 8 ? (
            <>
              <section>
                <h2>{user.name}</h2>
                {user.email} · {user.role}
              </section>
              <Table
                title="Active sessions"
                heads="Device|Last active|Expires"
                rows={data.sessions.map((s: Row) => [
                  s.device + (s.current ? " (current)" : ""),
                  when(s.last),
                  when(s.expires),
                ])}
              />
            </>
          ) : page === 6 || page === 7 ? (
            <Lab d={data} evaluation={page === 7} refresh={refresh} />
          ) : (
            <Admin key={page} d={data} p={page} refresh={refresh} />
          )}
        </article>
      </main>
    </div>
  );
}
