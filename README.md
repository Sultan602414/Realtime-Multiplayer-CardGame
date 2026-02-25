# Real-Time Multiplayer Card Game (Production-Level)

A premium, full-stack real-time multiplayer card game built with **ASP.NET Core 8**, **SignalR**, **SQL Server**, **Redis**, and **Angular 17+**.

## 🚀 Features

- **Real-Time Synchronized Gameplay**: Powered by SignalR Hub for instant updates across all connected players.
- **Fast State Management**: Active game states are cached in **Redis** for sub-millisecond access.
- **Permanent Data Persistence**: All games, moves, and user data are stored in **SQL Server**.
- **JWT Authentication**: Secure login and registration with token-based authorization.
- **Lobby & Room System**: Support for creating, joining, and listing game rooms (2-4 players).
- **Premium UI**: Clean, modern dark gaming theme with glassmorphism and smooth animations.
- **Docker Support**: Full containerization for easy deployment.

## 🛠 Tech Stack

- **Backend**: C#, ASP.NET Core 8 Web API, Entity Framework Core, SignalR.
- **Frontend**: Angular 17, TypeScript, Angular Material, SignalR Client.
- **Database**: SQL Server.
- **Caching**: Redis.
- **DevOps**: Docker, Docker Compose.

---

## 🏗 Project Structure

- `CardGame.API/`: Backend Web API using Clean Architecture.
- `card-game-frontend/`: Angular standalone frontend.
- `docker-compose.yml`: Orchestration for the entire system.

---

## 🏃 Quick Start (with Docker)

The easiest way to run the entire system is using Docker Compose.

1.  **Clone the project** (or download files).
2.  **Open terminal** in the root directory.
3.  **Run Docker Compose**:
    ```bash
    docker-compose up --build
    ```
4.  **Access the application**:
    - **Frontend**: [http://localhost:4200](http://localhost:4200)
    - **Swagger (Backend API)**: [http://localhost:5000/swagger](http://localhost:5000/swagger)

---

## 🔧 Manual Setup (Development)

### 1. Requirements
- .NET 8 SDK
- Node.js 22+ & Angular CLI
- SQL Server
- Redis

### 2. Backend Setup
```bash
cd CardGame.API
dotnet restore
dotnet ef database update
dotnet run
```

### 3. Frontend Setup
```bash
cd card-game-frontend
npm install
ng serve
```

---

## 🃏 How to Play

1.  **Register** an account and **Login**.
2.  **Dashboard**: Create a new room or browse the **Lobby**.
3.  **Room**: Wait for at least one other player to join.
4.  **Start Game**: Once enough players are in, hit Start.
5.  **Gameplay**: 
    - Cards are dealt to all players.
    - Turns are synchronized.
    - Select a card and click **Play Selected Card**.
    - First player to run out of cards wins the trophy! 🏆

---

## 📝 License
Production-ready code provided for the Real-Time Multiplayer Card Game project.
