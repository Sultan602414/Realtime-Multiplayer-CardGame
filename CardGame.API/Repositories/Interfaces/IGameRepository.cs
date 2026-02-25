using CardGame.API.Models;

namespace CardGame.API.Repositories.Interfaces;

public interface IGameRepository
{
    Task<Game?> GetByIdAsync(int id);
    Task<Game?> GetActiveGameByRoomIdAsync(int roomId);
    Task<Game> CreateAsync(Game game);
    Task UpdateAsync(Game game);
    Task<GameMove> AddMoveAsync(GameMove move);
    Task<List<Game>> GetGameHistoryByUserIdAsync(int userId);
}
