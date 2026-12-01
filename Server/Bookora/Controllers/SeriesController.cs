using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;
using System.Text;
using System.Text.RegularExpressions;
using System.Globalization;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/series")]
    [Route("api/botruyen")]
    public class SeriesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public SeriesController(AppDbContext context)
        {
            _context = context;
        }

        // Helper: Loại bỏ dấu tiếng Việt để tìm kiếm mờ (Fuzzy / Unaccented search)
        public static string RemoveDiacritics(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return string.Empty;
            var normalizedString = text.Normalize(NormalizationForm.FormD);
            var stringBuilder = new StringBuilder();

            foreach (var c in normalizedString)
            {
                var unicodeCategory = CharUnicodeInfo.GetUnicodeCategory(c);
                if (unicodeCategory != UnicodeCategory.NonSpacingMark)
                {
                    stringBuilder.Append(c);
                }
            }

            return stringBuilder.ToString().Normalize(NormalizationForm.FormC)
                .Replace("đ", "d").Replace("Đ", "D");
        }

        // Helper: Chuẩn hóa khoảng trắng và viết hoa chữ cái đầu mỗi từ (Title Case)
        public static string NormalizeSeriesTitle(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return string.Empty;
            var singleSpaced = Regex.Replace(text.Trim(), @"\s+", " ");
            return CultureInfo.CurrentCulture.TextInfo.ToTitleCase(singleSpaced.ToLower());
        }

        // ==============================================================
        // 1. GET: api/series (Danh sách bộ truyện - Tìm kiếm mờ có dấu & không dấu / Autocomplete)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetSeries([FromQuery] string? search)
        {
            try
            {
                var allSeries = await _context.BoTruyens
                    .OrderBy(b => b.TenBo)
                    .ToListAsync();

                var rawQuery = (search ?? "").Trim();
                var searchClean = rawQuery.ToLower();
                var searchUnaccented = RemoveDiacritics(searchClean);

                var filtered = allSeries.Where(b =>
                {
                    if (string.IsNullOrWhiteSpace(searchClean)) return true;
                    var tenBo = b.TenBo.ToLower();
                    var tenBoUnaccented = RemoveDiacritics(tenBo);
                    var tacGia = (b.TacGiaMacDinh ?? "").ToLower();
                    var tacGiaUnaccented = RemoveDiacritics(tacGia);

                    return tenBo.Contains(searchClean) 
                        || tenBoUnaccented.Contains(searchUnaccented)
                        || tacGia.Contains(searchClean)
                        || tacGiaUnaccented.Contains(searchUnaccented);
                }).ToList();

                var seriesIds = filtered.Select(b => b.BoTruyenId).ToList();

                // Lấy thông tin phụ (ảnh bìa đại diện, DanhMucId, DoTuoi từ sản phẩm trong bộ)
                var productInfo = await _context.SanPhams
                    .Where(s => s.BoTruyenId.HasValue && seriesIds.Contains(s.BoTruyenId.Value))
                    .GroupBy(s => s.BoTruyenId!.Value)
                    .Select(g => new
                    {
                        BoTruyenId = g.Key,
                        DanhMucId = g.Select(x => x.DanhMucId).FirstOrDefault(),
                        DoTuoi = g.Select(x => x.DoTuoi).FirstOrDefault(dt => dt != null),
                        SoLuongTap = g.Count(x => x.TrangThaiHoatDong),
                        SanPhamIdDaiDien = g.OrderBy(x => x.SoTap ?? 999).Select(x => x.SanPhamId).FirstOrDefault()
                    })
                    .ToListAsync();

                var spIds = productInfo.Select(p => p.SanPhamIdDaiDien).ToList();
                var images = await _context.HinhAnhSanPhams
                    .Where(h => spIds.Contains(h.SanPhamId))
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionaryAsync(g => g.Key, g => g.First().DuongDanAnh);

                var productInfoDict = productInfo.ToDictionary(p => p.BoTruyenId);

                var list = filtered.Select(b =>
                {
                    productInfoDict.TryGetValue(b.BoTruyenId, out var info);
                    string? img = null;
                    if (info != null && images.TryGetValue(info.SanPhamIdDaiDien, out var foundImg))
                    {
                        img = foundImg;
                    }

                    return new
                    {
                        b.BoTruyenId,
                        b.TenBo,
                        b.TacGiaMacDinh,
                        b.NhaXuatBanMacDinh,
                        b.TongSoTap,
                        b.TrangThaiPhatHanh,
                        DanhMucId = info?.DanhMucId,
                        DoTuoi = info?.DoTuoi,
                        SoLuongTapDaDang = info?.SoLuongTap ?? 0,
                        HinhAnhDaiDien = img ?? "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=200&auto=format&fit=crop&q=80"
                    };
                }).ToList();

                return Ok(ApiResponse<object>.Ok(list, "Lấy danh sách bộ truyện thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. GET: api/series/{id}/volumes & api/series/{id} (Lấy danh sách tập trong bộ truyện)
        // ==============================================================
        [HttpGet("{id:int}/volumes")]
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetVolumes(int id)
        {
            try
            {
                var series = await _context.BoTruyens.FindAsync(id);
                if (series == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy bộ truyện"));
                }

                var volumes = await _context.SanPhams
                    .Include(s => s.CuaHang)
                    .Include(s => s.DanhMuc)
                    .Where(s => s.BoTruyenId == id && s.TrangThaiHoatDong && (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "HoatDong" || s.TrangThai == "Active"))
                    .OrderBy(s => s.SoTap ?? 9999)
                    .ThenBy(s => s.SanPhamId)
                    .Select(s => new
                    {
                        s.SanPhamId,
                        s.TenSanPham,
                        s.SoTap,
                        s.Gia,
                        s.GiaKhuyenMai,
                        GiaHienThi = s.GiaKhuyenMai ?? s.Gia,
                        s.SoLuongTon,
                        s.SoLuongDaBan,
                        s.TinhTrang,
                        s.PhienBan,
                        s.DoTuoi,
                        s.NhaXuatBan,
                        s.TacGia,
                        s.DanhMucId,
                        TenDanhMuc = s.DanhMuc != null ? s.DanhMuc.TenDanhMuc : "Manga",
                        s.CuaHangId,
                        TenCuaHang = s.CuaHang != null ? s.CuaHang.TenCuaHang : "Bookora Mall",
                        CuaHangLogo = s.CuaHang != null ? s.CuaHang.Logo : null,
                        s.TrangThai,
                        s.TrangThaiHoatDong,
                        HinhAnhChinh = _context.HinhAnhSanPhams
                            .Where(h => h.SanPhamId == s.SanPhamId)
                            .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                            .Select(h => h.DuongDanAnh)
                            .FirstOrDefault() ?? "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500"
                    })
                    .ToListAsync();

                var coverImage = volumes.FirstOrDefault()?.HinhAnhChinh ?? "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500";

                return Ok(ApiResponse<object>.Ok(new
                {
                    Series = new
                    {
                        series.BoTruyenId,
                        series.TenBo,
                        series.TacGiaMacDinh,
                        series.NhaXuatBanMacDinh,
                        series.TongSoTap,
                        series.TrangThaiPhatHanh,
                        HinhAnhDaiDien = coverImage,
                        TongSoTapHienCo = volumes.Count
                    },
                    Volumes = volumes
                }, "Lấy danh sách tập thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2b. GET: api/series/by-name?name=... (Tìm thông tin bộ theo tên)
        // ==============================================================
        [HttpGet("by-name")]
        public async Task<IActionResult> GetSeriesByName([FromQuery] string? name)
        {
            if (string.IsNullOrWhiteSpace(name))
            {
                return BadRequest(ApiResponse<object>.Fail("Tên bộ truyện không được để trống"));
            }

            var clean = name.Trim().ToLower();
            var unaccented = RemoveDiacritics(clean);

            var allSeries = await _context.BoTruyens.ToListAsync();
            var matched = allSeries.FirstOrDefault(b =>
                b.TenBo.ToLower() == clean ||
                RemoveDiacritics(b.TenBo.ToLower()) == unaccented ||
                b.TenBo.ToLower().Contains(clean) ||
                RemoveDiacritics(b.TenBo.ToLower()).Contains(unaccented)
            );

            if (matched == null)
            {
                return NotFound(ApiResponse<object>.Fail("Không tìm thấy bộ truyện phù hợp"));
            }

            return await GetVolumes(matched.BoTruyenId);
        }

        // ==============================================================
        // 3. POST: api/series (Tạo bộ truyện mới với Deduplication)
        // ==============================================================
        [HttpPost]
        public async Task<IActionResult> CreateSeries([FromBody] CreateSeriesDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.TenBo))
                {
                    return BadRequest(ApiResponse<object>.Fail("Tên bộ truyện không được để trống"));
                }

                var normalizedTenBo = NormalizeSeriesTitle(model.TenBo);
                var unaccentedInput = RemoveDiacritics(normalizedTenBo.ToLower());

                // Chống trùng lặp dữ liệu (Deduplication): Tìm bộ có tên chính xác hoặc không dấu trùng khớp
                var allSeries = await _context.BoTruyens.ToListAsync();
                var existing = allSeries.FirstOrDefault(b => 
                    b.TenBo.Trim().Equals(normalizedTenBo, StringComparison.OrdinalIgnoreCase) ||
                    RemoveDiacritics(b.TenBo.Trim().ToLower()) == unaccentedInput
                );

                if (existing != null)
                {
                    return Ok(ApiResponse<object>.Ok(existing, "Bộ truyện này đã tồn tại trên sàn (Tự động gán theo bộ chuẩn)"));
                }

                var series = new BoTruyen
                {
                    TenBo = normalizedTenBo,
                    TacGiaMacDinh = !string.IsNullOrWhiteSpace(model.TacGiaMacDinh) ? NormalizeSeriesTitle(model.TacGiaMacDinh) : null,
                    NhaXuatBanMacDinh = !string.IsNullOrWhiteSpace(model.NhaXuatBanMacDinh) ? model.NhaXuatBanMacDinh.Trim() : "NXB Kim Đồng",
                    TongSoTap = model.TongSoTap,
                    TrangThaiPhatHanh = model.TrangThaiPhatHanh ?? "Đang phát hành",
                    NgayTao = DateTime.Now
                };

                _context.BoTruyens.Add(series);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(series, "Tạo bộ truyện thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        private static bool _theoDoiTableChecked = false;
        private async Task EnsureTheoDoiBoTruyenTableAsync()
        {
            if (_theoDoiTableChecked) return;
            try
            {
                await _context.Database.ExecuteSqlRawAsync(@"
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'TheoDoiBoTruyen')
                    BEGIN
                        CREATE TABLE TheoDoiBoTruyen (
                            TheoDoiId INT IDENTITY(1,1) PRIMARY KEY,
                            NguoiDungId INT NOT NULL,
                            BoTruyenId INT NOT NULL,
                            NgayTao DATETIME DEFAULT GETDATE(),
                            CONSTRAINT UQ_NguoiDung_BoTruyen UNIQUE (NguoiDungId, BoTruyenId)
                        );
                    END
                ");
                _theoDoiTableChecked = true;
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[EnsureTheoDoiBoTruyenTableAsync] Warning: {ex.Message}");
            }
        }

        // ==============================================================
        // 4. POST: api/series/{id}/follow (Bật/Tắt theo dõi bộ truyện thật theo tài khoản)
        // ==============================================================
        [HttpPost("{id:int}/follow")]
        public async Task<IActionResult> ToggleFollowSeries(int id, [FromBody] FollowSeriesDto? model)
        {
            try
            {
                await EnsureTheoDoiBoTruyenTableAsync();

                var series = await _context.BoTruyens.FindAsync(id);
                if (series == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy bộ truyện"));
                }

                int userId = model?.UserId ?? 0;
                if (userId <= 0)
                {
                    var claimId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                    if (!string.IsNullOrWhiteSpace(claimId) && int.TryParse(claimId, out var parsed))
                    {
                        userId = parsed;
                    }
                }

                if (userId <= 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng đăng nhập để theo dõi bộ truyện"));
                }

                var existing = await _context.TheoDoiBoTruyens
                    .FirstOrDefaultAsync(f => f.BoTruyenId == id && f.NguoiDungId == userId);

                bool isFollowing;
                string message;

                if (existing != null)
                {
                    _context.TheoDoiBoTruyens.Remove(existing);
                    await _context.SaveChangesAsync();
                    isFollowing = false;
                    message = $"Đã hủy theo dõi bộ truyện \"{series.TenBo}\"";
                }
                else
                {
                    var newFollow = new TheoDoiBoTruyen
                    {
                        BoTruyenId = id,
                        NguoiDungId = userId,
                        NgayTao = DateTime.Now
                    };
                    _context.TheoDoiBoTruyens.Add(newFollow);
                    await _context.SaveChangesAsync();
                    isFollowing = true;
                    message = $"Đã theo dõi bộ truyện \"{series.TenBo}\"! Bạn sẽ nhận được thông báo chuông ngay khi có tập mới.";
                }

                return Ok(ApiResponse<object>.Ok(new
                {
                    IsFollowing = isFollowing,
                    BoTruyenId = id,
                    TenBo = series.TenBo
                }, message));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ theo dõi: {ex.Message}"));
            }
        }

        // ==============================================================
        // 5. GET: api/series/{id}/is-following?userId=... (Kiểm tra trạng thái theo dõi)
        // ==============================================================
        [HttpGet("{id:int}/is-following")]
        public async Task<IActionResult> CheckIsFollowing(int id, [FromQuery] int userId = 0)
        {
            try
            {
                await EnsureTheoDoiBoTruyenTableAsync();

                if (userId <= 0)
                {
                    var claimId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                    if (!string.IsNullOrWhiteSpace(claimId) && int.TryParse(claimId, out var parsed))
                    {
                        userId = parsed;
                    }
                }

                if (userId <= 0)
                {
                    return Ok(ApiResponse<object>.Ok(new { IsFollowing = false }));
                }

                var exists = await _context.TheoDoiBoTruyens
                    .AnyAsync(f => f.BoTruyenId == id && f.NguoiDungId == userId);

                return Ok(ApiResponse<object>.Ok(new { IsFollowing = exists }));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // Helper: Tự động gửi thông báo thật vào bảng ThongBao cho tất cả người theo dõi
        // ==============================================================
        public static async Task NotifyFollowersNewVolumeAsync(AppDbContext context, int boTruyenId, int sanPhamId, string tenSanPham, string? tenBo = null)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(tenBo))
                {
                    var bo = await context.BoTruyens.FindAsync(boTruyenId);
                    tenBo = bo?.TenBo ?? "Bộ truyện bạn theo dõi";
                }

                var followerUserIds = await context.TheoDoiBoTruyens
                    .Where(f => f.BoTruyenId == boTruyenId)
                    .Select(f => f.NguoiDungId)
                    .Distinct()
                    .ToListAsync();

                if (followerUserIds.Count == 0) return;

                var notifs = followerUserIds.Select(uId => new ThongBao
                {
                    NguoiDungId = uId,
                    TieuDe = $"Tập mới ra mắt: {tenBo}",
                    NoiDung = $"Tập truyện mới \"{tenSanPham}\" thuộc bộ \"{tenBo}\" vừa chính thức mở bán trên sàn Bookora. Bấm để xem chi tiết và đặt mua ngay!",
                    LoaiThongBao = "BoTruyen",
                    MaThamChieu = sanPhamId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                }).ToList();

                context.ThongBaos.AddRange(notifs);
                await context.SaveChangesAsync();
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[NotifyFollowersNewVolumeAsync] Error: {ex.Message}");
            }
        }
    }

    public class FollowSeriesDto
    {
        public int UserId { get; set; }
    }

    public class CreateSeriesDto
    {
        public string TenBo { get; set; } = string.Empty;
        public string? TacGiaMacDinh { get; set; }
        public string? NhaXuatBanMacDinh { get; set; }
        public int? TongSoTap { get; set; }
        public string? TrangThaiPhatHanh { get; set; }
    }
}
