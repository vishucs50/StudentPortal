# ExamShield · CO3 L3

## 1. Cloud specifications

ExamShield runs on an existing AWS EC2 instance (IaaS, public cloud) with private SSH access to the application. Ubuntu 26.04.1 LTS reports 2 logical CPUs, 1.9 GiB RAM and a 19 GiB root filesystem. Next.js runs under systemd on loopback port 3100. SSH forwards connections through port 22. SQLite persists at /var/lib/examshield/portal.db. The database occupied 140 KiB and service memory was about 82.8 MiB at a post-test snapshot. The build job peaked at 833.7 MiB. Confirm region, instance type, provisioned volume capacity and billing in AWS before reporting them.

## 2. Implementation steps

1. Follow README.md to install dependencies, generate secrets, initialize SQLite and seed fictional users, faculty assignments and ten schedules across five subjects.
2. Show Credentials authentication, bcrypt verification and a database session lookup. Demonstrate how revocation takes effect on the next protected request.
3. Explain the order of authorization checks. Role limits the operation, assignment limits the object and the server clock limits release.
4. Demonstrate the detection rules, audit history and deduplicated 24-hour risk scores.
5. Run npm test and npm run build, then start the production server. Run the nine scenarios with loopback available. Wait for all results before exporting.
6. Discuss how Nginx, private port binding, a service account and persistent backups would apply to the EC2 design.

## 3. Source code

| Evidence | Source |
|---|---|
| Session creation, verification and sign-out | lib/auth.ts, app/api/auth/[...nextauth]/route.ts |
| Request authorization and validation | app/api/portal/route.ts |
| Enrollment, document storage and schedule policy | lib/exams.ts |
| Users, sessions, exams, enrollment, files, attempts, logs, incidents, leases and results | prisma/schema.prisma, prisma/seed.ts |
| Detection and scoring | lib/security.ts, lib/rules.ts |
| Controlled experiment definitions and HTTP client | lib/scenarios.ts, lib/lab.ts |
| User experience, charts and results | app/page.tsx, app/views.tsx, app/lab.tsx |
| Verification | tests/security.test.ts, tests/browser.mjs, tests/admin.mjs |
| Hosting proposals | deploy/nginx.conf, deploy/examshield.service |

Submit source and lockfile. Exclude secrets, databases, browser cookies and dependency directories.

## 4. Screenshots to capture

Use the local screenshots/ directory or recapture with the browser scripts. Include role selection, the student countdown with published and restricted resources, faculty upload, overview, incident details, audit filter, active sessions, lab controls, measured results and test output. Crop identifiers where appropriate. Label browser captures as localhost. Add cloud console evidence only after deployment and redact infrastructure identifiers.

## 5. Results and performance evaluation

### EC2 run

Edge connected through the private tunnel and verified all three roles. All nine scenarios passed, with eight suspicious detections and zero alerts on one normal run. Mean scenario duration was 629.11 ms. See screenshots/cloud/results.csv for the recorded outcomes, plus Overview.png and Evaluation.png in that folder. The localhost URL in the browser is the local end of the tunnel.

### Earlier local run

The seeded data contained no fabricated incidents. An initial sandboxed run recorded nine no-response failures because the server could not connect to loopback. Those development records remain in the local portal.db. After enabling loopback, a fresh local demo.db produced these results in one controlled run. The table reports the final HTTP response for each scenario.

| Scenario | Expected | Observed | Incident observed | Time (ms) |
|---|---:|---:|---|---:|
| Authorized activity | 200 | 200 | None | 269 |
| Failed credentials | 401 | 401 | Failed logins | 1182 |
| Early paper | 403 | 403 | Early paper | 267 |
| Restricted operation | 403 | 403 | Role violation | 261 |
| Unreleased answer | 403 | 403 | Unpublished key | 267 |
| Two devices | 200 | 200 | Concurrent devices | 486 |
| Download burst | 429 | 429 | Download burst | 344 |
| Unassigned exam | 403 | 403 | Cross-exam access | 265 |
| API burst | 429 | 429 | API burst | 854 |

The fresh run passed 9/9 scenarios. Suspicious detections were 8/8, normal alerts 0/1 and authorization checks 5/5 (one allowed and four denied). The arithmetic mean was 466.11 ms rounded to 466 ms. Each duration includes authentication, the scenario requests, cleanup and evidence lookup. Alert latency was not measured independently. Concurrent sessions returned success while producing a review signal.

Five Vitest tests and the production build passed. Edge verified role flows, mobile and desktop rendering, incident state changes, CSV download and revocation. For the submitted experiment, export Evaluation CSV, state the run count and environment and retain failed results. Use passed rows divided by all rows for pass rate. One normal scenario provides limited evidence about false positives. These local experiments cannot establish production accuracy, throughput or AWS latency.

## 6. Video demonstration instructions

1. Introduce the assignment and distinguish authentication, authorization and time-based access.
2. Sign in as a student. Download the active paper and request a future one to show denial.
3. Switch to faculty. Show the assigned list and upload a fictional text file.
4. Switch to admin. Show the student's audit decision, risk explanation and incident. Acknowledge and resolve it.
5. Use another browser context for a student session. Revoke it from Users & sessions and refresh the student page.
6. Run the lab after cooldowns expire. Compare expected and observed status codes, explain the device signal and export Evaluation CSV.
7. Close with the deployed cloud topology and limitations. Keep passwords and secrets out of the recording.
