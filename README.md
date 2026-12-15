# AB Playroom

A live team-bonding quiz for AB Consulting. Players join a host's room with a six-digit code. It supports individual or team play, a live host dashboard, timed multiple-choice questions, and a leaderboard.

## Deploy online

The app includes both its web interface and realtime Node.js backend. GitHub Pages can link to the app, but it cannot run this Node server. Deploy this repository as a **Web Service** on Render using the included `render.yaml` (Blueprint). Render builds with `npm install` and starts with `npm start`.

After deployment, open the Render URL on the presentation screen. Players can open the same URL from any internet connection, choose **Join with a code**, and enter the code shown by the host. They do not need to be on the same Wi-Fi.

The game state is held in the server's memory. Keep a single service instance running for a session; restarting or redeploying the service ends the room. Render's free service can sleep after inactivity and takes time to wake, so wake it shortly before the event and avoid relying on it for a just-in-time start. A paid always-on instance is more dependable for a scheduled event.

## Run locally

1. Install Node.js.
2. Run `npm start` from this folder.
3. Open `http://localhost:4173` on the host computer.
4. For local-network play, players open the same address using the host computer's LAN IP. For remote play, deploy the app first and share its public URL.

## Questions

This first version uses eight sample questions defined in `server.js`. Uploading a question file is not enabled yet. The quick format to prepare is a CSV with columns `question,optionA,optionB,optionC,optionD,correct` where `correct` is A, B, C, or D.

## Project files

- `server.js` — room codes, realtime event stream, game state, timers, and scoring.
- `public/` — host, player, and live dashboard interfaces.
- `render.yaml` — one-click Render service configuration.

