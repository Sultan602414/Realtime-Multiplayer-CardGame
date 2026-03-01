using CardGame.API.DTOs.Game;
using CardGame.API.Models;
using CardGame.API.Repositories.Interfaces;
using CardGame.API.Services.Interfaces;

namespace CardGame.API.Services;

public class GameRoomService : IGameRoomService
{
    private readonly IGameRoomRepository _roomRepository;
    private readonly IUserRepository _userRepository;
    private readonly ILogger<GameRoomService> _logger;

    public GameRoomService(IGameRoomRepository roomRepository, IUserRepository userRepository, ILogger<GameRoomService> logger)
    {
        _roomRepository = roomRepository;
        _userRepository = userRepository;
        _logger = logger;
    }

    public async Task<List<RoomDto>> GetAvailableRoomsAsync()
    {
        var rooms = await _roomRepository.GetAllAvailableAsync();
        return rooms.Select(MapToDto).ToList();
    }

    public async Task<RoomDto> CreateRoomAsync(CreateRoomDto dto, int userId)
    {
        var user = await _userRepository.GetByIdAsync(userId)
            ?? throw new KeyNotFoundException("User not found.");

        if (dto.MaxPlayers < 2 || dto.MaxPlayers > 4)
            throw new ArgumentException("MaxPlayers must be between 2 and 4.");

        var room = new GameRoom
        {
            RoomName = dto.RoomName.Trim(),
            CreatedBy = userId,
            MaxPlayers = dto.MaxPlayers,
            Status = RoomStatus.Waiting,
            CreatedAt = DateTime.UtcNow
        };

        await _roomRepository.CreateAsync(room);

        // Auto-join creator to the room
        var player = new Player { UserId = userId, RoomId = room.Id };
        await _roomRepository.AddPlayerAsync(player);

        _logger.LogInformation("Room '{RoomName}' created by user {UserId}.", room.RoomName, userId);

        var created = await _roomRepository.GetByIdWithPlayersAsync(room.Id);
        return MapToDto(created!);
    }

    public async Task<RoomDto> JoinRoomAsync(JoinRoomDto dto, int userId)
    {
        var room = await _roomRepository.GetByIdWithPlayersAsync(dto.RoomId)
            ?? throw new KeyNotFoundException("Room not found.");

        if (room.Status != RoomStatus.Waiting)
            throw new InvalidOperationException("Room is not accepting new players.");

        if (room.Players.Count >= room.MaxPlayers)
            throw new InvalidOperationException("Room is full.");

        if (await _roomRepository.PlayerAlreadyInRoomAsync(userId, dto.RoomId))
            throw new InvalidOperationException("You are already in this room.");

        var player = new Player { UserId = userId, RoomId = dto.RoomId };
        await _roomRepository.AddPlayerAsync(player);

        _logger.LogInformation("User {UserId} joined room {RoomId}.", userId, dto.RoomId);

        var updated = await _roomRepository.GetByIdWithPlayersAsync(dto.RoomId);
        return MapToDto(updated!);
    }

    public async Task LeaveRoomAsync(int roomId, int userId)
    {
        await _roomRepository.RemovePlayerAsync(userId, roomId);
        _logger.LogInformation("User {UserId} left room {RoomId}.", userId, roomId);

        // If room is empty, close it
        var count = await _roomRepository.GetPlayerCountAsync(roomId);
        if (count == 0)
        {
            var room = await _roomRepository.GetByIdAsync(roomId);
            if (room != null)
            {
                room.Status = RoomStatus.Finished;
                await _roomRepository.UpdateAsync(room);
            }
        }
    }

    public async Task<RoomDto?> GetRoomAsync(int roomId)
    {
        var room = await _roomRepository.GetByIdWithPlayersAsync(roomId);
        return room == null ? null : MapToDto(room);
    }

    private static RoomDto MapToDto(GameRoom room) => new()
    {
        Id = room.Id,
        RoomName = room.RoomName,
        CreatorUsername = room.Creator?.Username ?? "Unknown",
        CurrentPlayers = room.Players.Count,
        MaxPlayers = room.MaxPlayers,
        Status = room.Status.ToString(),
        CreatedAt = room.CreatedAt,
        Players = room.Players.Select(p => new RoomPlayerDto
        {
            UserId = p.UserId,
            Username = p.User?.Username ?? "Unknown",
            IsConnected = p.IsConnected
        }).ToList()
    };
}
