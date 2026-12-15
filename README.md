# AB Playroom

A live team bonding quiz for AB Consulting. Host a room, share its six digit code, and follow answers and scores on the shared screen.

## Game format

- 100 multiple choice trivia questions across five rounds.
- Hosts choose a timer from 10 to 90 seconds per question (15 seconds by default); each correct answer earns one point.
- Team mode supports up to 10 custom teams. One captain and one phone represent each team. Teams discuss together; the captain submits one answer per question.
- Individual mode lets each player submit their own answer.
- Players can join from any internet connection; they do not need to share the host's Wi-Fi.

## Host controls and rules

Choose individual or team mode and set the timer before creating a room. The host starts the game, reveals each answer, and advances to the next question. Starting the game closes the room to new players.

## Deploy online

The app includes its web interface and realtime Node.js backend. GitHub Pages can link to the app, but it cannot run this Node server. Deploy this repository as a **Web Service** on Render using the included `render.yaml`. Render builds with `npm install` and starts with `npm start`.

Open the Render URL on the presentation screen. Players open the same URL on their phones, tap **Join with a code**, and enter the code shown by the host.

The game state is held in server memory. Keep one Render service instance running for the session. Restarting or redeploying the service ends the room. Render's free service may sleep after inactivity, so open it shortly before the event.

## Run locally

1. Install Node.js.
2. Run `npm start` from this folder.
3. Open `http://localhost:4173` on the host computer.
4. For local-network play, players open the same address using the host computer's LAN IP. For remote play, deploy the app first and share its public URL.

## Project files

- `server.js` - room codes, realtime events, game state, timers, and scoring.
- `data/trivia.json` - 100 questions and answer choices.
- `public/` - host, player, and live dashboard interfaces.
- `render.yaml` - Render service configuration.

