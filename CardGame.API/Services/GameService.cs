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

        var game = new Game { RoomId = roomId, StartTime = DateTime.UtcNow };
        await _gameRepository.CreateAsync(game);

        room.Status = RoomStatus.InProgress;
        await _roomRepository.UpdateAsync(room);

        var deck = GenerateDeck();
        ShuffleDeck(deck);

        var playerStates = new List<PlayerStateDto>();
        var players = room.Players.OrderBy(p => p.Id).ToList();
        var cardsPerPlayer = deck.Count / players.Count;
        var scores = new Dictionary<int, int>();

        int cardIndex = 0;
        foreach (var player in players)
        {
            var hand = deck.Skip(cardIndex).Take(cardsPerPlayer).ToList();
            cardIndex += cardsPerPlayer;
            scores[player.UserId] = 0;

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
            CurrentTrickCards = new List<string>(),
            Scores = scores,
            IsGameOver = false
        };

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

        // Remove card from hand
        currentPlayer.Hand.Remove(card);
        currentPlayer.CardsRemaining = currentPlayer.Hand.Count;
        gameState.PlayedCards.Add(card);
        gameState.CurrentTrickCards.Add(card);
        gameState.TrickPlayerIds.Add(userId);

        // Persist move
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

        // Clear previous trick result
        gameState.LastTrickWinner = null;
        gameState.LastTrickResult = null;
        gameState.RevealedTrickCards.Clear();
        gameState.RevealedTrickPlayerIds.Clear();

        // Check if a trick is complete (all players have played one card)
        if (gameState.CurrentTrickCards.Count >= gameState.Players.Count)
        {
            var trickCards = gameState.CurrentTrickCards.ToList();
            var trickPlayerIds = gameState.TrickPlayerIds.ToList();

            // Find the highest card
            int bestRank = -1;
            int bestIdx = 0;
            for (int i = 0; i < trickCards.Count; i++)
            {
                int rank = GetCardRank(trickCards[i]);
                if (rank > bestRank) { bestRank = rank; bestIdx = i; }
            }

            // Winner is the player who played the best card
            int winnerUserId = trickPlayerIds[bestIdx];
            var winnerPlayer = gameState.Players.First(p => p.UserId == winnerUserId);

            // Award point
            if (!gameState.Scores.ContainsKey(winnerUserId))
                gameState.Scores[winnerUserId] = 0;
            gameState.Scores[winnerUserId]++;

            gameState.LastTrickWinner = winnerPlayer.Username;
            gameState.LastTrickResult = $"{winnerPlayer.Username} wins with {trickCards[bestIdx]}!";

            // Save revealed cards for broadcast BEFORE clearing
            gameState.RevealedTrickCards = trickCards;
            gameState.RevealedTrickPlayerIds = trickPlayerIds;

            // Clear trick
            gameState.CurrentTrickCards.Clear();
            gameState.TrickPlayerIds.Clear();

            // Alternate who starts next trick
            var completedTricks = gameState.Scores.Values.Sum();
            var nextStartIdx = completedTricks % gameState.Players.Count;
            gameState.CurrentTurnUserId = gameState.Players[nextStartIdx].UserId;
            gameState.CurrentTurnUsername = gameState.Players[nextStartIdx].Username;
        }

        // Check if all cards are played (game over)
        bool allEmpty = gameState.Players.All(p => p.CardsRemaining == 0);
        if (allEmpty)
        {
            gameState.IsGameOver = true;
            var maxScore = gameState.Scores.Max(s => s.Value);
            var winnerId = gameState.Scores.First(s => s.Value == maxScore).Key;
            var winner = gameState.Players.First(p => p.UserId == winnerId);
            gameState.WinnerUserId = winnerId;
            gameState.WinnerUsername = winner.Username;

            if (activeGame != null)
                await EndGameAsync(activeGame.Id, winnerId);
        }
        else if (gameState.LastTrickResult == null)
        {
            // Trick NOT complete yet — advance to next player
            var players = gameState.Players;
            var currentIdx = players.FindIndex(p => p.UserId == userId);
            var nextIdx = (currentIdx + 1) % players.Count;
            gameState.CurrentTurnUserId = players[nextIdx].UserId;
            gameState.CurrentTurnUsername = players[nextIdx].Username;
        }
        // else: trick just completed — turn already set above

        await _redisService.SetAsync($"game:{roomId}", gameState, TimeSpan.FromHours(2));
        return gameState;
    }

    private static int GetCardRank(string card)
    {
        var value = card[..^1]; // Everything except last char (suit)
        return value switch
        {
            "2" => 2, "3" => 3, "4" => 4, "5" => 5, "6" => 6,
            "7" => 7, "8" => 8, "9" => 9, "10" => 10,
            "J" => 11, "Q" => 12, "K" => 13, "A" => 14,
            _ => 0
        };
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
