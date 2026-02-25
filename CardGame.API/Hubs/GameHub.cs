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
            var dto = new JoinRoomDto { RoomId = roomId };
            var room = await _roomService.JoinRoomAsync(dto, GetUserId());

            await Groups.AddToGroupAsync(Context.ConnectionId, $"room-{roomId}");
            await _redisService.SetHashAsync(ConnMapKey, Context.ConnectionId,
                System.Text.Json.JsonSerializer.Serialize(new { userId = GetUserId(), roomId }));

            await Clients.Caller.SendAsync("RoomJoined", room);
            await Clients.Group($"room-{roomId}").SendAsync("PlayerJoined", new
            {
                userId = GetUserId(),
                username = GetUsername(),
                room
            });
        }
        catch (Exception ex)
        {
            await Clients.Caller.SendAsync("Error", ex.Message);
        }
    }

    // ─── LeaveRoom ────────────────────────────────────────────────────────────
    public async Task LeaveRoom(int roomId)
    {
        try
        {
            await _roomService.LeaveRoomAsync(roomId, GetUserId());
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"room-{roomId}");
            await _redisService.DeleteHashAsync(ConnMapKey, Context.ConnectionId);

            await Clients.Group($"room-{roomId}").SendAsync("PlayerLeft", new
            {
                userId = GetUserId(),
                username = GetUsername()
            });
            await Clients.Caller.SendAsync("LeftRoom", roomId);
        }
        catch (Exception ex)
        {
            await Clients.Caller.SendAsync("Error", ex.Message);
        }
    }

    // ─── StartGame ────────────────────────────────────────────────────────────
    public async Task StartGame(int roomId)
    {
        try
        {
            var gameState = await _gameService.StartGameAsync(roomId);

            // Send full state to each player (only their hand)
            foreach (var player in gameState.Players)
            {
                var personalState = new
                {
                    gameState.GameId,
                    gameState.RoomId,
                    gameState.CurrentTurnUserId,
                    gameState.CurrentTurnUsername,
                    gameState.PlayedCards,
                    gameState.IsGameOver,
                    YourHand = player.Hand,
                    Players = gameState.Players.Select(p => new
                    {
                        p.UserId,
                        p.Username,
                        p.CardsRemaining,
                        p.IsConnected
                    })
                };
                await Clients.User(player.UserId.ToString()).SendAsync("GameStarted", personalState);
            }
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

            // Broadcast public update to all in room
            var publicUpdate = new
            {
                gameState.GameId,
                gameState.RoomId,
                gameState.CurrentTurnUserId,
                gameState.CurrentTurnUsername,
                gameState.PlayedCards,
                gameState.IsGameOver,
                gameState.WinnerUserId,
                gameState.WinnerUsername,
                CardPlayedBy = GetUserId(),
                CardPlayedByName = GetUsername(),
                CardPlayed = card,
                Players = gameState.Players.Select(p => new
                {
                    p.UserId,
                    p.Username,
                    p.CardsRemaining,
                    p.IsConnected
                })
            };

            await Clients.Group($"room-{roomId}").SendAsync("CardPlayed", publicUpdate);

            // Send personal hand update to caller
            var myState = gameState.Players.FirstOrDefault(p => p.UserId == GetUserId());
            if (myState != null)
                await Clients.Caller.SendAsync("HandUpdated", myState.Hand);

            if (gameState.IsGameOver)
                await Clients.Group($"room-{roomId}").SendAsync("GameOver", new
                {
                    gameState.WinnerUserId,
                    gameState.WinnerUsername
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
                if (map != null && map.TryGetValue("roomId", out int roomId))
                {
                    await Clients.Group($"room-{roomId}").SendAsync("PlayerDisconnected", new
                    {
                        userId = GetUserId(),
                        username = GetUsername()
                    });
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
}
