# Realtime Multiplayer Card Game

## Overview
A real-time multiplayer card game where players can create game rooms, join lobbies from a live dashboard, and play against each other synchronously. The application features a rich, responsive, and highly dynamic user interface designed to feel like a premium, immersive digital poker table.

## Core Features
- **Real-Time Gameplay**: Seamless turn-based card actions, synchronized across all connected clients instantly using WebSockets.
- **Room Management**: Ability to create custom rooms, search for active sessions, join them, and ready-up before the host starts the match.
- **Live Synchronization**: "Ready" checks, player leaves, disconnects, and turn transfers update in real-time. If someone creates or leaves a lobby, the Dashboard list updates automatically with zero page refreshes.
- **State Persistence**: The current deck, active player turns, hands, and scores are meticulously managed via high-speed memory caching.
- **In-Game Chat**: Real-time text messaging between active participants during a live game.
- **Disconnect Handling**: Graceful routing and game continuation logic even if a player abruptly leaves or drops connectivity mid-game.
- **Modern UI/UX**: Hand-crafted styling featuring glassmorphism, glowing micro-animations, structured Flexbox HUDs, responsive overlapping card fans, and intuitive visual cues.

---

## Technical Stack & Technologies Used

### Backend (The Brains)
- **C# / .NET 8 Web API**: The main backend framework structured with RESTful endpoints and service-oriented architecture.
- **SignalR**: Microsoft's real-time communication framework utilizing WebSockets to push live game events (card drops, chat, player leaves) simultaneously to multiple clients.
- **Redis**: High-performance, in-memory data store used to save and retrieve active `GameState` with minimal latency—critical for fast-paced multiplayer.
- **Entity Framework Core**: The Object-Relational Mapper (ORM) used to seamlessly interact with the SQL database.
- **SQL Server**: Persistent database used to store robust data like User Accounts, passwords, long-term stats, and Room meta logic.
- **JWT (JSON Web Tokens)**: Secure token-based authentication handling user login sessions and verifying permissions mapped onto the SignalR WebSocket connection.

### Frontend (The Face)
- **Angular 18**: The robust frontend framework utilizing the modern **Standalone Components** approach. Data management relies heavily on Angular's newest **Signals** paradigm to update the UI efficiently.
- **TypeScript**: The strict, strongly-typed superset of JavaScript ensuring safe data modeling between the Frontend and Backend DTOs.
- **RxJS**: Reactive programming libraries heavily used with Observables and Subjects to manage continuous event streams coming from SignalR.
- **Vanilla CSS / SCSS**: All UI effects, card layout overlapping algorithms, fan rotations, glowing drop-shadows, and layout responsiveness were hand-crafted natively using pure CSS Flexbox, CSS Grid, and custom `@keyframes` without defaulting to generic UI libraries.

---

## How it Works (System Flow)
1. **Authentication**: Players register and log in, receiving a JWT which is locally stored.
2. **Dashboard**: Evaluates the database using REST to show active rooms. SignalR watches for broadcast pulses (`RoomsUpdated`) directly injected by other players' actions to auto-refresh the visual list.
3. **Lobby & Ready-Up**: Players connect to a `Room Hub Group`. The frontend broadcasts `PlayerReady` events, updating live checkmarks. Synchronization gracefully updates if a player joins late.
4. **Game Loop**: 
   - The Host fires `StartGame`.
   - The Backend initializes a fresh deck, distributes cards into Redis state, and transmits individual secret hands to respective players.
   - Players click a card; it validates against Redis state and broadcasts the play to everyone.
   - Trick-taking logic determines the winner, allocates points, sweeps the table, and assigns the next turn.

---

## Instructions to Run

1. **Database & Redis**: Ensure Docker / SQL Server and Redis are running locally.
2. **Backend**: Navigate to `CardGame.API` and run `dotnet run` (Port 5000).
3. **Frontend**: Navigate to `card-game-frontend`, install dependencies (`npm install`), and serve the Angular app using `ng serve` (Port 4200).
