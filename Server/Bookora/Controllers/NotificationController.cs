using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/notifications")]
    [Route("api/thongbao")]
    public class NotificationController : ControllerBase
    {
        private readonly AppDbContext _context;

        public NotificationController(AppDbContext context)
        {
            _context = context;
        }

        private int? GetCurrentUserId()
        {
            var claim = User.FindFirst("userId")?.Value 
                ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst("sub")?.Value;
            if (int.TryParse(claim, out var uid)) return uid;

            if (Request.Headers.TryGetValue("Authorization", out var authHeader))
            {
                var tokenStr = authHeader.ToString().Trim();
                if (tokenStr.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                {
                    tokenStr = tokenStr.Substring("Bearer ".Length).Trim();
                }
                if (!string.IsNullOrEmpty(tokenStr))
                {
                    try
                    {
                        var handler = new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler();
                        if (handler.CanReadToken(tokenStr))
                        {
                            var jwt = handler.ReadJwtToken(tokenStr);
                            var c = jwt.Claims.FirstOrDefault(x => x.Type == "userId" || x.Type == "sub" || x.Type == System.Security.Claims.ClaimTypes.NameIdentifier);
                            if (c != null && int.TryParse(c.Value, out var jwtId)) return jwtId;
                        }
                    }
                    catch { }
                }
            }
            return null;
        }

        // ==============================================================
        // 1. GET: api/notifications?userId={userId} (U056: Lấy thông báo)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetNotifications([FromQuery] int? userId = null)
        {
            try
            {
                var effectiveUserId = GetCurrentUserId() ?? (userId.HasValue && userId.Value > 0 ? userId.Value : 1);
                var list = await _context.ThongBaos
                    .Where(t => t.NguoiDungId == effectiveUserId)
                    .OrderByDescending(t => t.NgayTao)
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(list, "Lấy danh sách thông báo thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 1b. GET: api/notifications/unread-count (Số lượng chưa đọc)
        // ==============================================================
        [HttpGet("unread-count")]
        public async Task<IActionResult> GetUnreadCount([FromQuery] int? userId = null)
        {
            try
            {
                var effectiveUserId = GetCurrentUserId() ?? (userId.HasValue && userId.Value > 0 ? userId.Value : 1);
                var count = await _context.ThongBaos
                    .CountAsync(t => t.NguoiDungId == effectiveUserId && !t.DaDoc);

                return Ok(ApiResponse<object>.Ok(new { unreadCount = count }, "Lấy số lượng thông báo chưa đọc thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. PUT: api/notifications/{id}/read (Đánh dấu đã đọc)
        // ==============================================================
        [HttpPut("{id}/read")]
        public async Task<IActionResult> MarkAsRead(int id)
        {
            try
            {
                var notif = await _context.ThongBaos.FindAsync(id);
                if (notif != null)
                {
                    notif.DaDoc = true;
                    await _context.SaveChangesAsync();
                }

                return Ok(ApiResponse<object>.Ok(null, "Đã đánh dấu thông báo là đã đọc"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. PUT: api/notifications/read-all (Đánh dấu tất cả đã đọc)
        // ==============================================================
        [HttpPut("read-all")]
        [HttpPut("mark-all-read")]
        public async Task<IActionResult> MarkAllAsRead([FromQuery] int? userId = null)
        {
            try
            {
                var effectiveUserId = GetCurrentUserId() ?? (userId.HasValue && userId.Value > 0 ? userId.Value : 1);
                var unreadList = await _context.ThongBaos
                    .Where(t => t.NguoiDungId == effectiveUserId && !t.DaDoc)
                    .ToListAsync();

                foreach (var n in unreadList)
                {
                    n.DaDoc = true;
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(new { updatedCount = unreadList.Count }, "Đã đánh dấu tất cả thông báo là đã đọc"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }
}
