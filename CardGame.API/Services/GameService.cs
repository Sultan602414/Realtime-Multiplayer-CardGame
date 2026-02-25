using CardGame.API.DTOs.Game;
using CardGame.API.Models;
using CardGame.API.Repositories.Interfaces;
using CardGame.API.Services.Interfaces;
using Newtonsoft.Json;

namespace CardGame.API.Services;

public class GameService : IGameService
{
    private readonly IGameRepository _gameRepository;
    private readonly IGameRoomRepository _roomRepository;
    private readonly IRedisService _redisService;
    private readonly ILogger<GameService> _logger;

    public GameService(
        IGameRepository gameRepository,
        IGameRoomRepository roomRepository,
        IRedisService redisService,
        ILogger<GameService> logger)
    {
        _gameRepository = gameRepository;
        _roomRepository = roomRepository;
        _redisService = redisService;
        _logger = logger;
    }

    public async Task<GameStateDto> StartGameAsync(int roomId)
    {
        var room = await _roomRepository.GetByIdWithPlayersAsync(roomId)
            ?? throw new KeyNotFoundException("Room not found.");

        if (room.Players.Count < 2)
            throw new InvalidOperationException("Need at least 2 players to start.");

        // Create game record
        var game = new Game { RoomId = roomId, StartTime = DateTime.UtcNow };
        await _gameRepository.CreateAsync(game);

        // Update room status
        room.Status = RoomStatus.InProgress;
        await _roomRepository.UpdateAsync(room);

        // Generate and deal cards
        var deck = GenerateDeck();
        ShuffleDeck(deck);

        var playerStates = new List<PlayerStateDto>();
        var players = room.Players.OrderBy(p => p.Id).ToList();
        var cardsPerPlayer = deck.Count / players.Count;

        int cardIndex = 0;
        foreach (var player in players)
        {
            var hand = deck.Skip(cardIndex).Take(cardsPerPlayer).ToList();
            cardIndex += cardsPerPlayer;

            playerStates.Add(new PlayerStateDto
            {
                UserId = player.UserId,
                Username = player.User.Username,
                Hand = hand,
                CardsRemaining = hand.Count,
                IsConnected = player.IsConnected
            });
        }

        var gameState = new GameStateDto
        {
            GameId = game.Id,
            RoomId = roomId,
            Players = playerStates,
            CurrentTurnUserId = players.First().UserId,
            CurrentTurnUsername = players.First().User.Username,
            PlayedCards = new List<string>(),
            IsGameOver = false
        };

        // Cache in Redis
        await _redisService.SetAsync($"game:{roomId}", gameState, TimeSpan.FromHours(2));

        _logger.LogInformation("Game started in room {RoomId}. Game ID: {GameId}.", roomId, game.Id);
        return gameState;
    }

    public async Task<GameStateDto> PlayCardAsync(int roomId, int userId, string card)
    {
        var gameState = await _redisService.GetAsync<GameStateDto>($"game:{roomId}")
            ?? throw new InvalidOperationException("No active game found.");

        if (gameState.CurrentTurnUserId != userId)
            throw new InvalidOperationException("It's not your turn.");

        var currentPlayer = gameState.Players.FirstOrDefault(p => p.UserId == userId)
            ?? throw new InvalidOperationException("Player not in game.");

        if (!currentPlayer.Hand.Contains(card))
            throw new InvalidOperationException("Card not in hand.");

        // Remove from hand and add to played
        currentPlayer.Hand.Remove(card);
        currentPlayer.CardsRemaining = currentPlayer.Hand.Count;
        gameState.PlayedCards.Add(card);

        // Persist move to SQL
        var activeGame = await _gameRepository.GetActiveGameByRoomIdAsync(roomId);
        if (activeGame != null)
        {
            var player = (await _roomRepository.GetByIdWithPlayersAsync(roomId))!
                .Players.FirstOrDefault(p => p.UserId == userId);

            if (player != null)
            {
                await _gameRepository.AddMoveAsync(new GameMove
                {
                    GameId = activeGame.Id,
                    PlayerId = player.Id,
                    CardPlayed = card,
                    MoveTime = DateTime.UtcNow
                });
            }
        }

        // Check for winner (player who runs out of cards first wins)
        if (currentPlayer.CardsRemaining == 0)
        {
            gameState.IsGameOver = true;
            gameState.WinnerUserId = userId;
            gameState.WinnerUsername = currentPlayer.Username;

            if (activeGame != null)
            {
                await EndGameAsync(activeGame.Id, userId);
            }
        }
        else
        {
            // Advance turn
            var players = gameState.Players;
            var currentIdx = players.FindIndex(p => p.UserId == userId);
            var nextIdx = (currentIdx + 1) % players.Count;
            gameState.CurrentTurnUserId = players[nextIdx].UserId;
            gameState.CurrentTurnUsername = players[nextIdx].Username;
        }

        // Update Redis
        await _redisService.SetAsync($"game:{roomId}", gameState, TimeSpan.FromHours(2));

        return gameState;
    }

    public async Task<GameStateDto?> GetGameStateAsync(int roomId) =>
        await _redisService.GetAsync<GameStateDto>($"game:{roomId}");

    public async Task EndGameAsync(int gameId, int winnerId)
    {
        var game = await _gameRepository.GetByIdAsync(gameId);
        if (game == null) return;

        game.EndTime = DateTime.UtcNow;
        game.WinnerId = winnerId;
        await _gameRepository.UpdateAsync(game);

        // Update room status
        var room = await _roomRepository.GetByIdAsync(game.RoomId);
        if (room != null)
        {
            room.Status = RoomStatus.Finished;
            await _roomRepository.UpdateAsync(room);
        }

        _logger.LogInformation("Game {GameId} ended. Winner: userId={WinnerId}.", gameId, winnerId);
    }

    private static List<string> GenerateDeck()
    {
        var suits = new[] { "♠", "♥", "♦", "♣" };
        var ranks = new[] { "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A" };
        return suits.SelectMany(s => ranks.Select(r => $"{r}{s}")).ToList();
    }

    private static void ShuffleDeck(List<string> deck)
    {
        var rng = new Random();
        for (int i = deck.Count - 1; i > 0; i--)
        {
            int j = rng.Next(i + 1);
            (deck[i], deck[j]) = (deck[j], deck[i]);
        }
    }
}
