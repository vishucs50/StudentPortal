# ExamShield

An academic cloud security monitoring prototype for a fictional university examination office. Users handle scheduled papers and keys. Administrators investigate access decisions, revoke sessions and run controlled experiments.

## Run locally

Use Node.js 22.12+ LTS with npm, a writable local disk and port 3000. The supplied workspace already has an initialized .env and database. For a fresh checkout run these commands from the project directory.

```sh
npm ci
node -e "const fs=require('fs');fs.writeFileSync('.env',fs.readFileSync('.env.example','utf8').replace(/=\r?$/gm,()=> '='+require('crypto').randomBytes(32).toString('hex')),{flag:'wx'})"
node -e "require('fs').closeSync(require('fs').openSync('prisma/portal.db','a'))"
npx prisma db push
npm run seed
npm run dev
```

Open [localhost](http://localhost:3000) using that exact origin. The .env generator creates independent NextAuth and lab secrets. Never commit it. SQLite paths are relative to prisma/schema.prisma. The existing local verification workspace uses prisma/demo.db. Repeating the seed resets seeded passwords and rolls the ten exam schedules forward while retaining logs, assignments and uploaded files. Stop the server before schema changes.

| Demo role | Email | Local password |
|---|---|---|
| Examination administrator | admin1@campus.test | CampusDemo!42 |
| Faculty | faculty1@campus.test | CampusDemo!42 |
| Student | student1@campus.test | CampusDemo!42 |

There are 50 students, five faculty, two admins and nine reserved lab identities. Only fictional content belongs here. Student 1 has all ten exams. Student 2 has a subset. Users can request locked files to demonstrate enforcement. The server rejects early or late requests. Faculty replace assigned documents with small UTF-8 text files. Administrators edit enrollment and schedules in Examinations. Remove assignments before changing a role. Use the second admin to manage the first.

## Design

Next.js App Router and TypeScript serve a responsive Tailwind interface with an adapted shadcn/ui Button built on Radix Slot and CVA, Lucide icons, Sonner and Recharts. Credentials authenticate via NextAuth and bcrypt. The signed-in browser sends an encrypted HTTP-only cookie. Every protected POST verifies its origin, token and active database session, reloads the role and validates input with Zod. NextAuth handles login and logout CSRF. Use HTTPS in deployment for secure cookies. The portal returns a digest reference for session management. No document lives in public.

Prisma and SQLite store normalized assignments, private bytes, session state and evidence. Server time controls access in [start, end) for papers and from release onward for keys. Times display in the browser's local zone. Refresh availability after a boundary. See lib/rules.ts for thresholds and weights. Five failures in a rolling five minutes lock an account for ten minutes. The sixth download and 41st protected request within a minute are blocked. Events of one type per user coalesce for 60 seconds. Risk sums distinct types in 24 hours, including resolved events, capped at 100. Cross-exam access adds 30. Device overlap and volume are review signals. Device IDs are browser-generated and untrusted.

Overview includes lab events. Security events count incident records. Blocked resources count denied file operations. Audit origin distinguishes Lab and Portal. The lab signs into fixed accounts via loopback NextAuth HTTP, maintains isolated cookies, calls the same API and checks persisted incidents. Keep loopback available. Each scenario has a 70-second lease except failed logins at 605 seconds. Use one run at a time. Evaluation reports cumulative outcomes including failures. Duration covers sign-in, requests, session cleanup and incident lookup. HTTP 0 means no response. Alert latency is not separately measured.

## Verification

```sh
npm test
npm run build
npm start -- -H 127.0.0.1
```

Stop dev before building. Vitest uses a disposable SQLite file. In a second terminal with Microsoft Edge installed, use these scripts **only on a fresh disposable local seed**. They write events, replace the first assigned paper, change an incident status and revoke a demo session. Use a fresh seed with an active exam and wait for cooldowns before repeating.

```sh
node tests/browser.mjs --lab
node tests/admin.mjs
```

Inspect screenshots/ and the printed result rows. Check all nine outcomes in Evaluation. The admin check expects the API burst incident from the lab.

## Existing private EC2 deployment

For a new checkout, copy deploy/host.example.json to deploy/host.local.json and set your SSH destination and the filename of your key under ~/.ssh. Verify the host fingerprint before using the scripts. The host file is ignored by Git.

ExamShield runs as examshield.service on 127.0.0.1 port 3100. From Windows PowerShell run .\deploy\connect.ps1 and keep it open. Visit http://localhost:3100 in a private window. In another terminal use .\deploy\connect.ps1 -ShowPassword to retrieve the generated demo password privately. SSH access is required. Avoid showing the credential on recordings. The private installer is for first use only. The separate public HTTPS template below would conflict with Pennywise on port 3000 if installed unchanged.

## Ubuntu EC2 preparation

No cloud resources are required for local use. The following is a proposed single-host setup. Review and approve infrastructure separately.

1. Use an Ubuntu host with persistent encrypted storage. Limit inbound HTTPS to intended viewers, allow HTTP only for redirect or certificate validation, restrict SSH to a trusted administrator address or use Systems Manager. Keep port 3000 private. Review [AWS security group examples](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-rules-reference.html).
2. Install Node, npm, Nginx and sqlite3. Create a dedicated unprivileged examshield account and group. Place source in /opt/examshield and create /var/lib/examshield on the persistent volume, writable only by that account. Exclude local databases, .env, node_modules, screenshots and .next from transfer. Run npm ci on Ubuntu.
3. Generate a fresh .env as above. Set DATABASE_URL=file:/var/lib/examshield/portal.db, NEXTAUTH_URL to the exact public HTTPS origin, TRUST_PROXY=true behind the supplied proxy and replace DEMO_PASSWORD with a private random value. Use simple hex secrets compatible with systemd. Restrict .env to the service account with mode 600. Keep this shared-password prototype behind a private access gate. Do not expose it publicly.
4. As the service user, run touch /var/lib/examshield/portal.db, npx prisma db push, npm run seed and npm run build from the project directory. Confirm /usr/bin/node matches the installed executable. Install a valid TLS certificate and replace YOUR_HOST and certificate paths in deploy/nginx.conf. Review for conflicting default sites.

```sh
sudo install -m 644 deploy/examshield.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now examshield
sudo install -m 644 deploy/nginx.conf /etc/nginx/sites-available/examshield
sudo ln -s /etc/nginx/sites-available/examshield /etc/nginx/sites-enabled/examshield
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl status examshield
```

5. Verify HTTPS, sign-in, denial, real IP capture, lab and logout. Use journalctl -u examshield for service diagnostics. The proxy overwrites client IP headers. Local mode records loopback. Bind only to loopback.
6. For a consistent backup use SQLite's online backup command as the DB owner. Use a new protected path each time, encrypt and copy backups off the instance. Test recovery on a separate host. Stop the service before replacing a database and preserve the old database and any sidecar files together.

```sh
umask 077
sqlite3 /var/lib/examshield/portal.db ".backup '/var/lib/examshield/backup.db'"
sqlite3 /var/lib/examshield/backup.db 'PRAGMA integrity_check;'
```

For optional S3 storage, replace files.read/write in lib/exams.ts with server-side object operations. Store an opaque object key and version in ExaminationResource, migrate private bytes, and keep policy checks before each read. Enable [S3 Block Public Access](https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html), encryption and a narrowly scoped instance role for the document prefix. Stream through the authorized handler to preserve revocation and time checks. S3 is unimplemented.

## Limits

Academic demo for one process and small datasets. SQLite, client-side pagination and non-atomic rolling counts limit concurrency. Parallel requests can overshoot thresholds. Prototype audit records cover login decisions and protected operations, not every framework request. A locked login is logged internally as 423 while NextAuth returns a generic credential error. Unknown accounts have no account-level incidents. Lab fixtures depend on faculty1. Browser identifiers can be changed. There is no independent tamper-proof log, malware scanner, MFA, password recovery, retention job or production key management. Before real use replace shared demo credentials and seed workflows, disable lab access, add distributed rate controls, migrations, retention, security review and load testing. The private deployment was verified on EC2. The public HTTPS template remains untested.
