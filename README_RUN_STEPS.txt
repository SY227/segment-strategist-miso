SEGMENT STRATEGIST — RUN STEPS

Project path:
/Users/sy1127/Desktop/segment-strategist-v1-master

Development:
cd /Users/sy1127/Desktop/segment-strategist-v1-master
npm run dev

Open:
http://localhost:3000

Production preview:
cd /Users/sy1127/Desktop/segment-strategist-v1-master
npm run build
npm run start -- --port 3002

Open preview:
http://127.0.0.1:3002

Stress demo against preview:
cd /Users/sy1127/Desktop/segment-strategist-v1-master
BASE_URL=http://127.0.0.1:3002 npm run stress:demo

Notes:
- Guided demo only starts when the user clicks.
- Focus Mode remains on by default.
- If another Next server is already using a port, stop it or choose a different port.
