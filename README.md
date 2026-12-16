# AB Playroom

A live team bonding quiz for AB Consulting. Hosts create a room, share its six digit code, and run randomized quiz and Pictionary rounds with a live leaderboard.

## Game format

- 8,455 quiz questions across Bible Quiz, Office Games, Riddles & Puzzles, World History, World Facts, and Countries & Geography.
- Hosts choose a question bank, difficulty (Mixed, Easy, Medium, or Hard), quiz question count, optional Pictionary count, and a 10 to 90 second quiz timer.
- Game cards show the number of available questions. Pictionary is optional and off by default; hosts can add picture cards when they want them.
- Mixed difficulty draws from Easy, Medium, and Hard questions. **Mix All Games** shuffles questions from all quiz categories into one game.
- Hosts can upload a CSV or JSON game with up to 300 multiple-choice questions. The setup page includes a downloadable CSV template. Each question needs four distinct choices and a correct answer.
- Questions and Pictionary cards are shuffled for each new room; selected questions are not repeated within that room.
- 786 questions use four options printed in the question bank. The rest have answer choices assembled from answers in the same topic and difficulty round. Hosts can inspect the answer in the three second reveal after each quiz question.
- When a timer expires, the answer appears for three seconds before the next round. The host can reveal early or move on.
- The reveal ranks every answer submitted by response time and marks each response correct or incorrect. The fastest correct response earns a 0.5-point bonus, displayed in the live score.
- Pictionary has no countdown. Guesses stream to the host as players type, with server recorded response times. The host selects the closest answer for one point and advances when ready.
- Team mode supports up to 10 custom teams. One captain and one phone represent each team; teams discuss together and the captain submits the answer.
- Individual mode lets each player submit their own answer. No participant account is needed.
- Players can join from any internet connection; they do not need to share the host's Wi-Fi.

The question bank is generated content supplied by AB Consulting. Review answers for your event, especially changing facts and items that use generated answer choices, before using the game in a formal competition.

## Host controls and rules

Choose team or individual mode, game category, difficulty, round counts, and the quiz timer before creating a room. Quiz questions are auto-scored. Pictionary guesses are saved live with a server recorded response time; the host chooses the closest correct guess for one point. Starting the game closes the room to new players.

## Future paid tiers

The current release has no accounts, checkout, or paid feature gates. When paid plans are introduced, plan entitlements should be attached to the host's organization and enforced by the server. Participants joining a hosted session should not need their own paid plan. Pricing and tier-specific limits/features are still to be decided; no payment provider or tier restrictions are enabled yet.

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

- `server.js` - room codes, realtime events, game state, random question selection, timers, and scoring.
- `data/question-bank/` - 8,455 questions with four playable answer choices, separated by category.
- `scripts/import-question-bank.py` - rebuilds the compact question bank from an approved DOCX source.
- `public/` - host, player, and live dashboard interfaces, including SVG icons.
- `render.yaml` - Render service configuration.

