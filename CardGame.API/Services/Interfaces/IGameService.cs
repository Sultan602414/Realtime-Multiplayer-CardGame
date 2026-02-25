using CardGame.API.DTOs.Game;

namespace CardGame.API.Services.Interfaces;

public interface IGameService
{
    Task<GameStateDto> StartGameAsync(int roomId);
    Task<GameStateDto> PlayCardAsync(int roomId, int userId, string card);
    Task<GameStateDto?> GetGameStateAsync(int roomId);
    Task EndGameAsync(int gameId, int winnerId);
}
