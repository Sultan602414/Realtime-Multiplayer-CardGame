using System.Security.Claims;
using CardGame.API.DTOs.Game;
using CardGame.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace CardGame.API.Hubs;

[Authorize]
public class GameHub : Hub
{
    private readonly IGameService _gameService;
    private readonly IGameRoomService _roomService;
    private readonly IRedisService _redisService;
    private readonly ILogger<GameHub> _logger;

    // Track connection → user/room mapping in Redis
    private const string ConnMapKey = "connections";

    public GameHub(
        IGameService gameService,
        IGameRoomService roomService,
        IRedisService redisService,
        ILogger<GameHub> logger)
    {
        _gameService = gameService;
        _roomService = roomService;
        _redisService = redisService;
        _logger = logger;
    }

    private int GetUserId() =>
        int.Parse(Context.User!.FindFirst(ClaimTypes.NameIdentifier)!.Value);

    private string GetUsername() =>
        Context.User!.FindFirst(ClaimTypes.Name)!.Value;

    // ─── CreateRoom ────────────────────────────────────────────────────────────
    public async Task CreateRoom(string roomName, int maxPlayers)
    {
        try
        {
            var dto = new CreateRoomDto { RoomName = roomName, MaxPlayers = maxPlayers };
            var room = await _roomService.CreateRoomAsync(dto, GetUserId());

            await Groups.AddToGroupAsync(Context.ConnectionId, $"room-{room.Id}");
            await _redisService.SetHashAsync(ConnMapKey, Context.ConnectionId,
                System.Text.Json.JsonSerializer.Serialize(new { userId = GetUserId(), roomId = room.Id }));

            await Clients.Caller.SendAsync("RoomCreated", room);
            await Clients.Group($"room-{room.Id}").SendAsync("PlayerJoined", new
            {
                userId = GetUserId(),
                username = GetUsername(),
                room
            });
            await Clients.All.SendAsync("RoomsUpdated");
        }
        catch (Exception ex)
        {
            await Clients.Caller.SendAsync("Error", ex.Message);
        }
    }

    // ─── JoinRoom ──────────────────────────────────────────────────────────────
    public async Task JoinRoom(int roomId)
    {
        try
        {
            // Always add to SignalR group (for real-time updates)
            await Groups.AddToGroupAsync(Context.ConnectionId, $"room-{roomId}");
            await _redisService.SetHashAsync(ConnMapKey, Context.ConnectionId,
                System.Text.Json.JsonSerializer.Serialize(new { userId = GetUserId(), roomId }));

            // Try to join as a player (may already be in room if creator)
            RoomDto room;
            try
            {
                var dto = new JoinRoomDto { RoomId = roomId };
                room = await _roomService.JoinRoomAsync(dto, GetUserId());
            }
            catch (InvalidOperationException ex) when (ex.Message.Contains("already in this room"))
            {
                // User is already in the room (e.g. creator) — just get the room data
                room = (await _roomService.GetRoomAsync(roomId))!;
                await Clients.Caller.SendAsync("RoomJoined", room);
                // Notify others that this player reconnected
                await Clients.Group($"room-{roomId}").SendAsync("PlayerJoined", new
                {
                    userId = GetUserId(),
                    username = GetUsername(),
                    room
                });
                return;
            }

            await Clients.Caller.SendAsync("RoomJoined", room);
            await Clients.Group($"room-{roomId}").SendAsync("PlayerJoined", new
            {
                userId = GetUserId(),
                username = GetUsername(),
                room
            });
            await Clients.All.SendAsync("RoomsUpdated");
        }
        catch (Exception ex)
        {
            await Clients.Caller.SendAsync("Error", ex.Message);
        }
    }

    // ─── PlayerReady ─────────────────────────────────────────────────────────
    public async Task PlayerReady(int roomId)
    {
        await Clients.Group($"room-{roomId}").SendAsync("PlayerReady", new
        {
            userId = GetUserId(),
            username = GetUsername()
        });
    }

    // ─── PlayerNotReady ──────────────────────────────────────────────────────
    public async Task PlayerNotReady(int roomId)
    {
        await Clients.Group($"room-{roomId}").SendAsync("PlayerNotReady", new
        {
            userId = GetUserId(),
            username = GetUsername()
        });
    }

    // ─── LeaveRoom ────────────────────────────────────────────────────────────
    public async Task LeaveRoom(int roomId)
    {
        var leavingUserId = GetUserId();
        var leavingUsername = GetUsername();
        _logger.LogInformation("Player {Username} (ID:{UserId}) leaving room {RoomId}", leavingUsername, leavingUserId, roomId);

        try
        {
            // 1. Handle active game state FIRST (before anything that could throw)
            var gameState = await _redisService.GetAsync<GameStateDto>($"game:{roomId}");
            _logger.LogInformation("Game state found: {Found}", gameState != null);

            if (gameState != null && !gameState.IsGameOver)
            {
                var leavingPlayer = gameState.Players.FirstOrDefault(p => p.UserId == leavingUserId);
                if (leavingPlayer != null)
                {
                    gameState.Players.Remove(leavingPlayer);
                    _logger.LogInformation("Removed player {UserId} from game. Remaining: {Count}", leavingUserId, gameState.Players.Count);

                    // Also remove from current trick if they've played
                    if (gameState.TrickPlayerIds.Contains(leavingUserId))
                    {
                        var idx = gameState.TrickPlayerIds.IndexOf(leavingUserId);
                        gameState.TrickPlayerIds.RemoveAt(idx);
                        if (idx < gameState.CurrentTrickCards.Count)
                            gameState.CurrentTrickCards.RemoveAt(idx);
                    }

                    // If it was the leaving player's turn, advance to next
                    if (gameState.CurrentTurnUserId == leavingUserId && gameState.Players.Count > 0)
                    {
                        gameState.CurrentTurnUserId = gameState.Players[0].UserId;
                        gameState.CurrentTurnUsername = gameState.Players[0].Username;
                    }

                    // Auto-win if only 1 player left
                    if (gameState.Players.Count <= 1)
                    {
                        gameState.IsGameOver = true;
                        if (gameState.Players.Count == 1)
                        {
                            gameState.WinnerUserId = gameState.Players[0].UserId;
                            gameState.WinnerUsername = gameState.Players[0].Username;
                        }
                    }

                    await _redisService.SetAsync($"game:{roomId}", gameState, TimeSpan.FromHours(2));

                    // Broadcast to remaining players
                    await Clients.Group($"room-{roomId}").SendAsync("PlayerLeftGame", new
                    {
                        userId = leavingUserId,
                        username = leavingUsername,
                        currentTurnUserId = gameState.CurrentTurnUserId,
                        currentTurnUsername = gameState.CurrentTurnUsername,
                        isGameOver = gameState.IsGameOver,
                        winnerUserId = gameState.WinnerUserId,
                        winnerUsername = gameState.WinnerUsername,
                        scores = gameState.Scores,
                        players = gameState.Players.Select(p => new
                        {
                            p.UserId, p.Username, p.CardsRemaining, p.IsConnected
                        }).ToList()
                    });
                    _logger.LogInformation("PlayerLeftGame broadcast sent for user {UserId}", leavingUserId);
                }
            }

            // 2. Now clean up room/connection (can safely fail)
            try
            {
                await _roomService.LeaveRoomAsync(roomId, leavingUserId);
            }
            catch (Exception ex)
            {
                _logger.LogWarning("LeaveRoomAsync failed: {Error}", ex.Message);
            }

            await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"room-{roomId}");
            await _redisService.DeleteHashAsync(ConnMapKey, Context.ConnectionId);

            await Clients.Group($"room-{roomId}").SendAsync("PlayerLeft", new
            {
                userId = leavingUserId,
                username = leavingUsername
            await Clients.Caller.SendAsync("LeftRoom", roomId);
            await Clients.All.SendAsync("RoomsUpdated");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error in LeaveRoom for room {RoomId}", roomId);
            await Clients.Caller.SendAsync("Error", ex.Message);
        }
    }

    // ─── Chat ────────────────────────────────────────────────────────────────
    public async Task SendChatMessage(int roomId, string message)
    {
        await Clients.Group($"room-{roomId}").SendAsync("ChatMessage", new
        {
            userId = GetUserId(),
            username = GetUsername(),
            message,
            timestamp = DateTime.UtcNow.ToString("HH:mm")
        });
    }

    // ─── StartGame ────────────────────────────────────────────────────────────
    public async Task StartGame(int roomId)
    {
        try
        {
            var gameState = await _gameService.StartGameAsync(roomId);

            // Include ALL hands in the broadcast — each client picks their own
            var handsDict = gameState.Players.ToDictionary(p => p.UserId, p => p.Hand);

            var gameStartPayload = new
            {
                gameState.GameId,
                gameState.RoomId,
                gameState.CurrentTurnUserId,
                gameState.CurrentTurnUsername,
                gameState.PlayedCards,
                gameState.IsGameOver,
                gameState.Scores,
                gameState.CurrentTrickCards,
                Hands = handsDict,
                Players = gameState.Players.Select(p => new
                {
                    p.UserId,
                    p.Username,
                    p.CardsRemaining,
                    p.IsConnected
                })
            };
            await Clients.Group($"room-{roomId}").SendAsync("GameStarted", gameStartPayload);
        }
        catch (Exception ex)
        {
            await Clients.Caller.SendAsync("Error", ex.Message);
        }
    }

    // ─── PlayCard ────────────────────────────────────────────────────────────
    public async Task PlayCard(int roomId, string card)
    {
        try
        {
            var gameState = await _gameService.PlayCardAsync(roomId, GetUserId(), card);

            var playersSummary = gameState.Players.Select(p => new
            {
                p.UserId, p.Username, p.CardsRemaining, p.IsConnected
            });

            bool trickComplete = gameState.LastTrickResult != null;

            if (trickComplete)
            {
                var fullUpdate = new
                {
                    gameState.GameId, gameState.RoomId,
                    gameState.CurrentTurnUserId, gameState.CurrentTurnUsername,
                    gameState.PlayedCards, gameState.IsGameOver,
                    gameState.WinnerUserId, gameState.WinnerUsername,
                    gameState.Scores, gameState.CurrentTrickCards,
                    gameState.LastTrickWinner, gameState.LastTrickResult,
                    gameState.RevealedTrickCards, gameState.RevealedTrickPlayerIds,
                    CardPlayedBy = GetUserId(), CardPlayedByName = GetUsername(),
                    CardPlayed = card, TrickRevealed = true,
                    Players = playersSummary
                };
                await Clients.Group($"room-{roomId}").SendAsync("CardPlayed", fullUpdate);
            }
            else
            {
                var callerUpdate = new
                {
                    gameState.GameId, gameState.RoomId,
                    gameState.CurrentTurnUserId, gameState.CurrentTurnUsername,
                    gameState.PlayedCards, gameState.IsGameOver,
                    gameState.WinnerUserId, gameState.WinnerUsername,
                    gameState.Scores, gameState.CurrentTrickCards,
                    gameState.TrickPlayerIds,
                    LastTrickWinner = (string?)null, LastTrickResult = (string?)null,
                    CardPlayedBy = GetUserId(), CardPlayedByName = GetUsername(),
                    CardPlayed = card, TrickRevealed = false,
                    Players = playersSummary
                };
                await Clients.Caller.SendAsync("CardPlayed", callerUpdate);

                var hiddenUpdate = new
                {
                    gameState.GameId, gameState.RoomId,
                    gameState.CurrentTurnUserId, gameState.CurrentTurnUsername,
                    gameState.PlayedCards, gameState.IsGameOver,
                    gameState.WinnerUserId, gameState.WinnerUsername,
                    gameState.Scores, gameState.CurrentTrickCards,
                    gameState.TrickPlayerIds,
                    LastTrickWinner = (string?)null, LastTrickResult = (string?)null,
                    CardPlayedBy = GetUserId(), CardPlayedByName = GetUsername(),
                    CardPlayed = "HIDDEN", TrickRevealed = false,
                    Players = playersSummary
                };
                await Clients.OthersInGroup($"room-{roomId}").SendAsync("CardPlayed", hiddenUpdate);
            }

            // Send personal hand update to caller
            var myState = gameState.Players.FirstOrDefault(p => p.UserId == GetUserId());
            if (myState != null)
                await Clients.Caller.SendAsync("HandUpdated", myState.Hand);

            if (gameState.IsGameOver)
                await Clients.Group($"room-{roomId}").SendAsync("GameOver", new
                {
                    gameState.WinnerUserId,
                    gameState.WinnerUsername,
                    gameState.Scores
                });
        }
        catch (Exception ex)
        {
            await Clients.Caller.SendAsync("Error", ex.Message);
        }
    }

    // ─── EndGame ─────────────────────────────────────────────────────────────
    public async Task EndGame(int gameId, int winnerId)
    {
        try
        {
            await _gameService.EndGameAsync(gameId, winnerId);
            await Clients.Caller.SendAsync("GameEnded", new { gameId, winnerId });
        }
        catch (Exception ex)
        {
            await Clients.Caller.SendAsync("Error", ex.Message);
        }
    }

    // ─── Disconnect ──────────────────────────────────────────────────────────
    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        try
        {
            var mapJson = await _redisService.GetHashAsync(ConnMapKey, Context.ConnectionId);
            if (mapJson != null)
            {
                var map = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, int>>(mapJson);
                if (map != null && map.TryGetValue("roomId", out int roomId) && map.TryGetValue("userId", out int userId))
                {
                    _logger.LogInformation("Player (ID:{UserId}) disconnected abruptly from room {RoomId}", userId, roomId);
                    await CleanupPlayerFromGame(roomId, userId, "Unknown");
                }
                await _redisService.DeleteHashAsync(ConnMapKey, Context.ConnectionId);
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error during disconnect handling for connection {ConnectionId}.", Context.ConnectionId);
        }

        await base.OnDisconnectedAsync(exception);
    }

    private async Task CleanupPlayerFromGame(int roomId, int leavingUserId, string leavingUsername)
    {
        try
        {
            var gameState = await _redisService.GetAsync<GameStateDto>($"game:{roomId}");
            if (gameState != null && !gameState.IsGameOver)
            {
                var leavingPlayer = gameState.Players.FirstOrDefault(p => p.UserId == leavingUserId);
                if (leavingPlayer != null)
                {
                    if (leavingUsername == "Unknown")
                    {
                        leavingUsername = leavingPlayer.Username;
                    }

                    gameState.Players.Remove(leavingPlayer);
                    _logger.LogInformation("Removed player {UserId} from game. Remaining: {Count}", leavingUserId, gameState.Players.Count);

                    if (gameState.TrickPlayerIds.Contains(leavingUserId))
                    {
                        var idx = gameState.TrickPlayerIds.IndexOf(leavingUserId);
                        gameState.TrickPlayerIds.RemoveAt(idx);
                        if (idx < gameState.CurrentTrickCards.Count)
                            gameState.CurrentTrickCards.RemoveAt(idx);
                    }

                    if (gameState.CurrentTurnUserId == leavingUserId && gameState.Players.Count > 0)
                    {
                        gameState.CurrentTurnUserId = gameState.Players[0].UserId;
                        gameState.CurrentTurnUsername = gameState.Players[0].Username;
                    }

                    if (gameState.Players.Count <= 1)
                    {
                        gameState.IsGameOver = true;
                        if (gameState.Players.Count == 1)
                        {
                            gameState.WinnerUserId = gameState.Players[0].UserId;
                            gameState.WinnerUsername = gameState.Players[0].Username;
                        }
                    }

                    await _redisService.SetAsync($"game:{roomId}", gameState, TimeSpan.FromHours(2));

                    await Clients.Group($"room-{roomId}").SendAsync("PlayerLeftGame", new
                    {
                        userId = leavingUserId,
                        username = leavingUsername,
                        currentTurnUserId = gameState.CurrentTurnUserId,
                        currentTurnUsername = gameState.CurrentTurnUsername,
                        isGameOver = gameState.IsGameOver,
                        winnerUserId = gameState.WinnerUserId,
                        winnerUsername = gameState.WinnerUsername,
                        scores = gameState.Scores,
                        players = gameState.Players.Select(p => new
                        {
                            p.UserId, p.Username, p.CardsRemaining, p.IsConnected
                        }).ToList()
                    });
                }
            }

            try
            {
                await _roomService.LeaveRoomAsync(roomId, leavingUserId);
            }
            catch (Exception ex)
            {
                _logger.LogWarning("LeaveRoomAsync failed during cleanup: {Error}", ex.Message);
            }

            await Clients.Group($"room-{roomId}").SendAsync("PlayerLeft", new
            {
                userId = leavingUserId,
                username = leavingUsername
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error cleaning up player {UserId} from room {RoomId}", leavingUserId, roomId);
        }
    }
}
