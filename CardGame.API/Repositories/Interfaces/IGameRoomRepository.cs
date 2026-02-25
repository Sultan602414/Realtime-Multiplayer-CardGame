using CardGame.API.Models;

namespace CardGame.API.Repositories.Interfaces;

public interface IGameRoomRepository
{
    Task<List<GameRoom>> GetAllAvailableAsync();
    Task<GameRoom?> GetByIdAsync(int id);
    Task<GameRoom?> GetByIdWithPlayersAsync(int id);
    Task<GameRoom> CreateAsync(GameRoom room);
    Task UpdateAsync(GameRoom room);
    Task<bool> PlayerAlreadyInRoomAsync(int userId, int roomId);
    Task<Player> AddPlayerAsync(Player player);
    Task RemovePlayerAsync(int userId, int roomId);
    Task<int> GetPlayerCountAsync(int roomId);
}
