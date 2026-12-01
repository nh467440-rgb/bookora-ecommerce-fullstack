using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace Bookora.Api.Services;

public sealed class TokenService(IConfiguration configuration)
{
    public string Create(int userId, string email, string role, string name)
    {
        var issuer = configuration["Auth:Issuer"] ?? "Bookora";
        var audience = configuration["Auth:Audience"] ?? "Bookora";
        var key = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(configuration["Auth:JwtKey"]
                ?? throw new InvalidOperationException("Missing Auth:JwtKey configuration.")));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var claims = new[]
        {
            new Claim("userId", userId.ToString()),
            new Claim("email", email),
            new Claim(ClaimTypes.Role, role),
            new Claim("role", role),
            new Claim("name", name),
        };
        var token = new JwtSecurityToken(
            issuer, audience, claims, expires: DateTime.UtcNow.AddDays(7), signingCredentials: credentials);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
