using CardGame.API.DTOs.Game;

namespace CardGame.API.Services.Interfaces;

public interface IGameRoomService
{
    Task<List<RoomDto>> GetAvailableRoomsAsync();
    Task<RoomDto> CreateRoomAsync(CreateRoomDto dto, int userId);
    Task<RoomDto> JoinRoomAsync(JoinRoomDto dto, int userId);
    Task LeaveRoomAsync(int roomId, int userId);
    Task<RoomDto?> GetRoomAsync(int roomId);
}
