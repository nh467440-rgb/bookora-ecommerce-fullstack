using Bookora.Api.Data;
using Microsoft.AspNetCore.Mvc;

namespace Bookora.Api.Controllers;

[ApiController]
[Route("api/health")]
public sealed class HealthController(DatabaseService database) : ControllerBase
{
    [HttpGet("sqlserver")]
    [HttpGet("mysql")]
    [HttpGet("postgres")]
    [HttpGet("db")]
    public async Task<IActionResult> DbHealth(CancellationToken cancellationToken)
    {
        var rows = await database.QueryAsync("""
            SELECT DB_NAME() AS [database],
                   @@VERSION AS [version],
                   (SELECT COUNT(*) FROM sys.tables) AS [tableCount],
                   CAST(CASE WHEN EXISTS(SELECT 1 FROM sys.tables WHERE name = 'DanhMuc') THEN 1 ELSE 0 END AS BIT) AS [categoryTableExists];
            """, cancellationToken);

        if (rows.Count == 0)
        {
            return StatusCode(503, new
            {
                success = false,
                message = "Không thể kết nối đến cơ sở dữ liệu SQL Server. Vui lòng kiểm tra dịch vụ MSSQLSERVER hoặc chuỗi kết nối.",
                data = (object?)null
            });
        }

        var tableCount = DatabaseService.Int(rows[0], "tableCount");
        var categoryTableExists = Convert.ToBoolean(DatabaseService.Value(rows[0], "categoryTableExists"));
        var ready = tableCount > 0 && categoryTableExists;

        var message = ready
            ? "Kết nối cơ sở dữ liệu SQL Server thành công và bảng dữ liệu đã sẵn sàng."
            : tableCount == 0
                ? "Đã kết nối SQL Server nhưng database chưa có bảng nào. Hãy khởi chạy Backend để Seeder tự động tạo bảng."
                : "Database SQL Server chưa có bảng DanhMuc.";

        return StatusCode(ready ? 200 : 200, new
        {
            success = ready,
            message,
            data = rows[0],
        });
    }
}
