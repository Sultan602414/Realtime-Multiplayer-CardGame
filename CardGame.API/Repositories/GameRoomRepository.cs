using CardGame.API.Data;
using CardGame.API.Models;
using CardGame.API.Repositories.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace CardGame.API.Repositories;

public class GameRoomRepository : IGameRoomRepository
{
    private readonly ApplicationDbContext _context;
    public GameRoomRepository(ApplicationDbContext context) => _context = context;

    public async Task<List<GameRoom>> GetAllAvailableAsync() =>
        await _context.GameRooms
            .Include(r => r.Creator)
            .Include(r => r.Players).ThenInclude(p => p.User)
            .Where(r => r.Status == RoomStatus.Waiting)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();

    public async Task<GameRoom?> GetByIdAsync(int id) =>
        await _context.GameRooms.Include(r => r.Creator).FirstOrDefaultAsync(r => r.Id == id);

    public async Task<GameRoom?> GetByIdWithPlayersAsync(int id) =>
        await _context.GameRooms
            .Include(r => r.Creator)
            .Include(r => r.Players).ThenInclude(p => p.User)
            .FirstOrDefaultAsync(r => r.Id == id);

    public async Task<GameRoom> CreateAsync(GameRoom room)
    {
        _context.GameRooms.Add(room);
        await _context.SaveChangesAsync();
        return room;
    }

    public async Task UpdateAsync(GameRoom room)
    {
        _context.GameRooms.Update(room);
        await _context.SaveChangesAsync();
    }

    public async Task<bool> PlayerAlreadyInRoomAsync(int userId, int roomId) =>
        await _context.Players.AnyAsync(p => p.UserId == userId && p.RoomId == roomId);

    public async Task<Player> AddPlayerAsync(Player player)
    {
        _context.Players.Add(player);
        await _context.SaveChangesAsync();
        return player;
    }

    public async Task RemovePlayerAsync(int userId, int roomId)
    {
        var player = await _context.Players
            .FirstOrDefaultAsync(p => p.UserId == userId && p.RoomId == roomId);
        if (player != null)
        {
            _context.Players.Remove(player);
            await _context.SaveChangesAsync();
        }
    }

    public async Task<int> GetPlayerCountAsync(int roomId) =>
        await _context.Players.CountAsync(p => p.RoomId == roomId);
}
