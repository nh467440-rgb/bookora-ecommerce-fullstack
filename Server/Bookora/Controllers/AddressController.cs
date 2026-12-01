using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;
using System.Security.Claims;

namespace Bookora.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/addresses")]
    [Route("api/diachi")]
    public class AddressController : ControllerBase
    {
        private readonly AppDbContext _context;

        public AddressController(AppDbContext context)
        {
            _context = context;
        }

        private int? GetCurrentUserId()
        {
            var claim = User.FindFirst("userId")?.Value 
                ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst("sub")?.Value;
            if (int.TryParse(claim, out var uid) && uid > 0) return uid;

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
                            var c = jwt.Claims.FirstOrDefault(x => x.Type == "userId" || x.Type == "sub" || x.Type == ClaimTypes.NameIdentifier);
                            if (c != null && int.TryParse(c.Value, out var jwtId) && jwtId > 0) return jwtId;
                        }
                    }
                    catch { }
                }
            }
            return null;
        }

        private bool IsCurrentUserAdmin()
        {
            if (User.IsInRole("Admin") || User.IsInRole("QuanTriVien")) return true;
            var roleClaim = User.FindFirst(ClaimTypes.Role)?.Value 
                ?? User.FindFirst("role")?.Value 
                ?? User.FindFirst("vaiTro")?.Value;
            if (string.Equals(roleClaim, "Admin", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(roleClaim, "QuanTriVien", StringComparison.OrdinalIgnoreCase))
                return true;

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
                            var r = jwt.Claims.FirstOrDefault(x => x.Type == ClaimTypes.Role || x.Type == "role" || x.Type == "vaiTro")?.Value;
                            if (string.Equals(r, "Admin", StringComparison.OrdinalIgnoreCase) ||
                                string.Equals(r, "QuanTriVien", StringComparison.OrdinalIgnoreCase))
                                return true;
                        }
                    }
                    catch { }
                }
            }
            return false;
        }

        // ==============================================================
        // 1. GET: api/addresses?userId={userId} (U009, U033: Lấy danh sách địa chỉ)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetAddresses([FromQuery] int? userId)
        {
            try
            {
                var currentUserId = GetCurrentUserId();
                if (!currentUserId.HasValue)
                {
                    return Unauthorized(ApiResponse<object>.Fail("Vui lòng đăng nhập để xem danh sách địa chỉ giao hàng."));
                }

                // IDOR Protection: Khách hàng thường luôn luôn chỉ được xem địa chỉ của chính mình.
                // Chỉ Quản trị viên mới được xem địa chỉ của người dùng khác khi truyền userId.
                bool isAdmin = IsCurrentUserAdmin();
                int queryUserId = (isAdmin && userId.HasValue && userId.Value > 0) ? userId.Value : currentUserId.Value;

                var addresses = await _context.DiaChis
                    .Where(d => d.NguoiDungId == queryUserId)
                    .OrderByDescending(d => d.LaMacDinh ? 1 : 0)
                    .ThenByDescending(d => d.NgayTao)
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(addresses, "Lấy danh sách địa chỉ thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. POST: api/addresses (U009: Thêm địa chỉ nhận hàng mới)
        // ==============================================================
        [HttpPost]
        public async Task<IActionResult> AddAddress([FromBody] AddAddressDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.TenNguoiNhan) ||
                    string.IsNullOrWhiteSpace(model.SoDienThoai) ||
                    string.IsNullOrWhiteSpace(model.DiaChiChiTiet))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng điền đầy đủ họ tên, SĐT và địa chỉ chi tiết"));
                }

                var currentUserId = GetCurrentUserId();
                if (!currentUserId.HasValue)
                {
                    return Unauthorized(ApiResponse<object>.Fail("Bạn cần đăng nhập để lưu sổ địa chỉ nhận hàng."));
                }

                // IDOR Protection: Khách hàng thường chỉ được thêm địa chỉ cho chính mình
                bool isAdmin = IsCurrentUserAdmin();
                int targetUserId = (isAdmin && model.UserId > 0) ? model.UserId : currentUserId.Value;

                // Kiểm tra xem người dùng đã có địa chỉ nào chưa
                var hasAny = await _context.DiaChis.AnyAsync(d => d.NguoiDungId == targetUserId);
                var isDefault = model.LaMacDinh == 1 || model.LaMacDinhBool || !hasAny;

                // Nếu đặt làm mặc định, hủy mặc định của các địa chỉ cũ
                if (isDefault)
                {
                    var oldDefaults = await _context.DiaChis
                        .Where(d => d.NguoiDungId == targetUserId && d.LaMacDinh)
                        .ToListAsync();
                    foreach (var addr in oldDefaults)
                    {
                        addr.LaMacDinh = false;
                    }
                }

                var newAddress = new DiaChi
                {
                    NguoiDungId = targetUserId,
                    TenNguoiNhan = model.TenNguoiNhan.Trim(),
                    SoDienThoai = model.SoDienThoai.Trim(),
                    TinhThanh = model.TinhThanh ?? "Hà Nội",
                    QuanHuyen = model.QuanHuyen ?? "",
                    PhuongXa = model.PhuongXa ?? "",
                    DiaChiChiTiet = model.DiaChiChiTiet.Trim(),
                    LaMacDinh = isDefault,
                    NgayTao = DateTime.Now
                };

                _context.DiaChis.Add(newAddress);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(newAddress, "Đã thêm địa chỉ giao hàng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. PUT: api/addresses/{id} (U009: Cập nhật địa chỉ)
        // ==============================================================
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateAddress(int id, [FromBody] AddAddressDto model)
        {
            try
            {
                var currentUserId = GetCurrentUserId();
                if (!currentUserId.HasValue)
                {
                    return Unauthorized(ApiResponse<object>.Fail("Vui lòng đăng nhập để cập nhật địa chỉ."));
                }

                var addr = await _context.DiaChis.FindAsync(id);
                if (addr == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy địa chỉ này"));
                }

                // IDOR Protection: Bắt buộc kiểm tra quyền sở hữu đối tượng địa chỉ
                bool isAdmin = IsCurrentUserAdmin();
                if (!isAdmin && addr.NguoiDungId != currentUserId.Value)
                {
                    return StatusCode(403, ApiResponse<object>.Fail("Bạn không có quyền chỉnh sửa địa chỉ của người khác."));
                }

                if (model.LaMacDinh == 1 || model.LaMacDinhBool)
                {
                    var oldDefaults = await _context.DiaChis
                        .Where(d => d.NguoiDungId == addr.NguoiDungId && d.DiaChiId != id && d.LaMacDinh)
                        .ToListAsync();
                    foreach (var d in oldDefaults)
                    {
                        d.LaMacDinh = false;
                    }
                    addr.LaMacDinh = true;
                }

                if (!string.IsNullOrWhiteSpace(model.TenNguoiNhan)) addr.TenNguoiNhan = model.TenNguoiNhan.Trim();
                if (!string.IsNullOrWhiteSpace(model.SoDienThoai)) addr.SoDienThoai = model.SoDienThoai.Trim();
                if (!string.IsNullOrWhiteSpace(model.TinhThanh)) addr.TinhThanh = model.TinhThanh.Trim();
                if (!string.IsNullOrWhiteSpace(model.QuanHuyen)) addr.QuanHuyen = model.QuanHuyen.Trim();
                if (!string.IsNullOrWhiteSpace(model.PhuongXa)) addr.PhuongXa = model.PhuongXa.Trim();
                if (!string.IsNullOrWhiteSpace(model.DiaChiChiTiet)) addr.DiaChiChiTiet = model.DiaChiChiTiet.Trim();

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(addr, "Cập nhật địa chỉ thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 4. DELETE: api/addresses/{id} (U009: Xóa địa chỉ)
        // ==============================================================
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteAddress(int id)
        {
            try
            {
                var currentUserId = GetCurrentUserId();
                if (!currentUserId.HasValue)
                {
                    return Unauthorized(ApiResponse<object>.Fail("Vui lòng đăng nhập để xóa địa chỉ."));
                }

                var addr = await _context.DiaChis.FindAsync(id);
                if (addr == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy địa chỉ này"));
                }

                // IDOR Protection: Bắt buộc kiểm tra quyền sở hữu đối tượng địa chỉ
                bool isAdmin = IsCurrentUserAdmin();
                if (!isAdmin && addr.NguoiDungId != currentUserId.Value)
                {
                    return StatusCode(403, ApiResponse<object>.Fail("Bạn không có quyền xóa địa chỉ của người khác."));
                }

                // 1. Tách liên kết từ các đơn hàng tham chiếu đến địa chỉ này trước khi xóa
                // (Vì thông tin địa chỉ giao hàng thực tế đã được lưu dạng chuỗi vĩnh viễn trong TenNguoiNhan, SoDienThoaiNhan, DiaChiGiaoHang của DonHang)
                var referencingOrders = await _context.DonHangs
                    .Where(d => d.DiaChiId == id)
                    .ToListAsync();
                foreach (var order in referencingOrders)
                {
                    order.DiaChiId = null;
                }

                // 2. Nếu địa chỉ bị xóa là mặc định, chuyển mặc định sang địa chỉ khác còn lại của người dùng
                if (addr.LaMacDinh)
                {
                    var nextAddr = await _context.DiaChis
                        .Where(d => d.NguoiDungId == addr.NguoiDungId && d.DiaChiId != id)
                        .OrderByDescending(d => d.NgayTao)
                        .FirstOrDefaultAsync();
                    if (nextAddr != null)
                    {
                        nextAddr.LaMacDinh = true;
                    }
                }

                _context.DiaChis.Remove(addr);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(null, "Đã xóa địa chỉ thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class AddAddressDto
    {
        public int UserId { get; set; } = 1;
        public string TenNguoiNhan { get; set; } = string.Empty;
        public string SoDienThoai { get; set; } = string.Empty;
        public string? TinhThanh { get; set; }
        public string? QuanHuyen { get; set; }
        public string? PhuongXa { get; set; }
        public string DiaChiChiTiet { get; set; } = string.Empty;
        public int? LaMacDinh { get; set; }
        public bool LaMacDinhBool { get; set; }
    }
}
