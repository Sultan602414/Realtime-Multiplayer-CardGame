using CardGame.API.Data;
using CardGame.API.Models;
using CardGame.API.Repositories.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace CardGame.API.Repositories;

public class GameRepository : IGameRepository
{
    private readonly ApplicationDbContext _context;
    public GameRepository(ApplicationDbContext context) => _context = context;

    public async Task<Game?> GetByIdAsync(int id) =>
        await _context.Games.Include(g => g.Room).Include(g => g.Moves).FirstOrDefaultAsync(g => g.Id == id);

    public async Task<Game?> GetActiveGameByRoomIdAsync(int roomId) =>
        await _context.Games
            .Include(g => g.Moves).ThenInclude(m => m.Player)
            .FirstOrDefaultAsync(g => g.RoomId == roomId && g.EndTime == null);

    public async Task<Game> CreateAsync(Game game)
    {
        _context.Games.Add(game);
        await _context.SaveChangesAsync();
        return game;
    }

    public async Task UpdateAsync(Game game)
    {
        _context.Games.Update(game);
        await _context.SaveChangesAsync();
    }

    public async Task<GameMove> AddMoveAsync(GameMove move)
    {
        _context.GameMoves.Add(move);
        await _context.SaveChangesAsync();
        return move;
    }

    public async Task<List<Game>> GetGameHistoryByUserIdAsync(int userId) =>
        await _context.Games
            .Include(g => g.Room)
            .Include(g => g.Winner)
            .Where(g => g.Room.Players.Any(p => p.UserId == userId) && g.EndTime != null)
            .OrderByDescending(g => g.EndTime)
            .ToListAsync();
}
