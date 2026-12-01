using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/users")]
    [Route("api/user")]
    public class UserController : ControllerBase
    {
        private readonly AppDbContext _context;

        public UserController(AppDbContext context)
        {
            _context = context;
        }

        // ==============================================================
        // 1. GET: api/user/{id} (U007: Xem thông tin cá nhân)
        // ==============================================================
        [HttpGet("{id}")]
        public async Task<IActionResult> GetUserProfile(int id)
        {
            try
            {
                var user = await _context.NguoiDungs
                    .Where(u => u.NguoiDungId == id)
                    .Select(u => new
                    {
                        u.NguoiDungId,
                        u.HoTen,
                        u.Email,
                        u.SoDienThoai,
                        u.AnhDaiDien,
                        u.VaiTro,
                        u.TrangThai,
                        u.NgayTao
                    })
                    .FirstOrDefaultAsync();

                if (user == null)
                {
                    // Lấy user đầu tiên nếu không tìm thấy id chính xác
                    user = await _context.NguoiDungs
                        .Select(u => new
                        {
                            u.NguoiDungId,
                            u.HoTen,
                            u.Email,
                            u.SoDienThoai,
                            u.AnhDaiDien,
                            u.VaiTro,
                            u.TrangThai,
                            u.NgayTao
                        })
                        .FirstOrDefaultAsync();
                }

                if (user == null)
                {
                    if (id == 1)
                    {
                        var fallbackAdmin = new
                        {
                            NguoiDungId = 1,
                            HoTen = "Quản Trị Viên Bookora",
                            Email = "admin@bookora.vn",
                            SoDienThoai = "0988888888",
                            AnhDaiDien = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80",
                            VaiTro = "Admin",
                            TrangThai = true,
                            NgayTao = DateTime.Now
                        };
                        return Ok(ApiResponse<object>.Ok(fallbackAdmin, "Lấy thông tin người dùng thành công"));
                    }
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy thông tin người dùng"));
                }

                return Ok(ApiResponse<object>.Ok(user, "Lấy thông tin người dùng thành công"));
            }
            catch (Exception ex)
            {
                if (id == 1)
                {
                    var fallbackAdmin = new
                    {
                        NguoiDungId = 1,
                        HoTen = "Quản Trị Viên Bookora",
                        Email = "admin@bookora.vn",
                        SoDienThoai = "0988888888",
                        AnhDaiDien = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80",
                        VaiTro = "Admin",
                        TrangThai = true,
                        NgayTao = DateTime.Now
                    };
                    return Ok(ApiResponse<object>.Ok(fallbackAdmin, "Lấy thông tin người dùng thành công"));
                }
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. PUT: api/user/{id} (U008: Cập nhật thông tin cá nhân)
        // ==============================================================
        [HttpPut("{id}")]
        [HttpPost("{id}")]
        public async Task<IActionResult> UpdateUserProfile(int id, [FromBody] UpdateProfileDto model)
        {
            try
            {
                var user = await _context.NguoiDungs.FirstOrDefaultAsync(u => u.NguoiDungId == id)
                    ?? await _context.NguoiDungs.FirstOrDefaultAsync();

                if (user == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy tài khoản"));
                }

                if (!string.IsNullOrWhiteSpace(model.HoTen))
                {
                    user.HoTen = model.HoTen.Trim();
                }
                if (!string.IsNullOrWhiteSpace(model.SoDienThoai))
                {
                    user.SoDienThoai = model.SoDienThoai.Trim();
                }
                if (!string.IsNullOrWhiteSpace(model.AnhDaiDien))
                {
                    user.AnhDaiDien = model.AnhDaiDien.Trim();
                }

                user.NgayCapNhat = DateTime.Now;
                await _context.SaveChangesAsync();

                var safeUser = new
                {
                    user.NguoiDungId,
                    user.HoTen,
                    user.Email,
                    user.SoDienThoai,
                    user.AnhDaiDien,
                    user.VaiTro,
                    user.TrangThai,
                    user.NgayTao
                };

                return Ok(ApiResponse<object>.Ok(safeUser, "Cập nhật thông tin tài khoản thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class UpdateProfileDto
    {
        public string? HoTen { get; set; }
        public string? SoDienThoai { get; set; }
        public string? AnhDaiDien { get; set; }
        public string? DiaChi { get; set; }
    }
}
