namespace CardGame.API.Services.Interfaces;

public interface IRedisService
{
    Task SetAsync<T>(string key, T value, TimeSpan? expiry = null);
    Task<T?> GetAsync<T>(string key);
    Task DeleteAsync(string key);
    Task<bool> ExistsAsync(string key);
    Task SetHashAsync(string key, string field, string value);
    Task<string?> GetHashAsync(string key, string field);
    Task DeleteHashAsync(string key, string field);
    Task<Dictionary<string, string>> GetAllHashAsync(string key);
}
