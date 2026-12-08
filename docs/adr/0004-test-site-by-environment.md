# The test site is the same code with DEMO_MODE=true

Backlog 1.2. The live site and the test site run the same build. `DEMO_MODE=true` (test site only) turns on the
account switcher, the seeded demo data, the reset button and the dev outbox. Every demo server function checks the
flag on the server, so the live site has none of them whatever the browser sends. The test site has its own database.
