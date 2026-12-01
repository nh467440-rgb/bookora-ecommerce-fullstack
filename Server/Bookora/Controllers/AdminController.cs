using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [ApiExplorerSettings(IgnoreApi = true)]
    [Route("api/legacy-admin")]
    public class AdminController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly Bookora.Services.IWalletService _walletService;

        public AdminController(AppDbContext context, Bookora.Services.IWalletService walletService)
        {
            _context = context;
            _walletService = walletService;
        }

        // ==============================================================
        // 1. GET: api/admin/dashboard (Thống kê toàn sàn Bookora)
        // ==============================================================
        [HttpGet("dashboard")]
        public async Task<IActionResult> GetDashboard()
        {
            try
            {
                var totalUsers = await _context.NguoiDungs.CountAsync();
                var totalShops = await _context.CuaHangs.CountAsync();
                var totalOrders = await _context.DonHangs.CountAsync();
                var totalRevenue = await _context.DonHangs
                    .Where(o => (o.TrangThaiDonHang == "HoanThanh" || o.TrangThaiDonHang == "DaGiao") && o.TrangThaiDonHang != "DaDoiTra" && o.TrangThaiThanhToan != "HoanTien")
                    .SumAsync(o => (decimal?)o.TongTien) ?? 0;

                if (totalRevenue == 0)
                {
                    totalRevenue = await _context.DonHangs
                        .Where(o => o.TrangThaiDonHang != "DaHuy" && o.TrangThaiDonHang != "DaDoiTra" && o.TrangThaiThanhToan != "HoanTien")
                        .SumAsync(o => (decimal?)o.TongTien) ?? 0;
                }

                var pendingProductsCount = await _context.SanPhams
                    .CountAsync(s => s.TrangThai == "ChoDuyet" || s.TrangThai == "Pending");

                var pendingComplaintsCount = await _context.LienHes
                    .CountAsync(k => k.TrangThai == 0);

                var recentOrders = await _context.DonHangs
                    .OrderByDescending(o => o.NgayDat)
                    .Take(5)
                    .Select(o => new
                    {
                        o.DonHangId,
                        o.TenNguoiNhan,
                        o.TongTien,
                        o.TrangThaiDonHang,
                        o.NgayDat
                    })
                    .ToListAsync();

                var recentUsers = await _context.NguoiDungs
                    .OrderByDescending(u => u.NgayTao)
                    .Take(5)
                    .Select(u => new
                    {
                        u.NguoiDungId,
                        u.HoTen,
                        u.Email,
                        u.VaiTro,
                        u.TrangThai,
                        u.NgayTao
                    })
                    .ToListAsync();

                var result = new
                {
                    totalUsers,
                    totalShops,
                    totalOrders,
                    totalRevenue,
                    pendingProductsCount,
                    pendingComplaintsCount,
                    recentOrders,
                    recentUsers
                };

                return Ok(ApiResponse<object>.Ok(result, "Lấy số liệu Dashboard Admin thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. USERS: api/admin/users (U096, U098, U099: Quản lý người dùng)
        // ==============================================================
        [HttpGet("users")]
        public async Task<IActionResult> GetUsers()
        {
            try
            {
                var users = await _context.NguoiDungs
                    .OrderByDescending(u => u.NgayTao)
                    .Select(u => new
                    {
                        u.NguoiDungId,
                        u.HoTen,
                        u.Email,
                        u.SoDienThoai,
                        u.AnhDaiDien,
                        u.VaiTro,
                        u.TrangThai,
                        u.TrangThaiNguoiBan,
                        u.NgayTao
                    })
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(users, "Lấy danh sách người dùng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("users/{id}/status")]
        public async Task<IActionResult> UpdateUserStatus(int id, [FromBody] UserStatusDto model)
        {
            try
            {
                var user = await _context.NguoiDungs.FindAsync(id);
                if (user == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy người dùng"));
                }

                user.TrangThai = model.Status;
                user.NgayCapNhat = DateTime.Now;
                await _context.SaveChangesAsync();

                var statusText = model.Status ? "Mở khóa" : "Khóa";
                return Ok(ApiResponse<object>.Ok(user, $"{statusText} tài khoản thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. SHOPS: api/admin/shops (Quản lý & Duyệt Shop)
        // ==============================================================
        [HttpGet("shops")]
        public async Task<IActionResult> GetShops()
        {
            try
            {
                var shops = await (from c in _context.CuaHangs
                                   join u in _context.NguoiDungs on c.NguoiBanId equals u.NguoiDungId into uGroup
                                   from u in uGroup.DefaultIfEmpty()
                                   orderby c.NgayTao descending
                                   select new
                                   {
                                       c.CuaHangId,
                                       c.NguoiBanId,
                                       c.TenCuaHang,
                                       c.MoTa,
                                       c.Logo,
                                       c.SoDienThoai,
                                       c.DiaChi,
                                       c.TinhThanh,
                                       c.QuanHuyen,
                                       c.PhuongXa,
                                       c.DiaChiChiTiet,
                                       c.TrangThai,
                                       c.NgayTao,
                                       c.NgayCapNhat,
                                       ChuShop = u != null ? u.HoTen : "Chưa cập nhật",
                                       Email = u != null ? u.Email : ""
                                   }).ToListAsync();

                return Ok(ApiResponse<object>.Ok(shops, "Lấy danh sách cửa hàng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("shops/{id}/approve")]
        public async Task<IActionResult> ApproveShop(int id, [FromBody] ApproveDto model)
        {
            try
            {
                var shop = await _context.CuaHangs.FindAsync(id);
                if (shop == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy cửa hàng"));
                }

                shop.TrangThai = model.Approved;
                shop.NgayCapNhat = DateTime.Now;

                var owner = await _context.NguoiDungs.FindAsync(shop.NguoiBanId);
                if (owner != null)
                {
                    owner.TrangThaiNguoiBan = model.Approved ? "DaDuyet" : "TuChoi";
                    if (model.Approved) owner.VaiTro = "NguoiBan";
                }

                await _context.SaveChangesAsync();

                // Tự động gửi email thông báo phê duyệt hoặc từ chối Shop
                var emailSvc = HttpContext.RequestServices.GetService<Bookora.Api.Services.EmailService>();
                if (emailSvc != null && owner != null && !string.IsNullOrWhiteSpace(owner.Email))
                {
                    try
                    {
                        if (model.Approved)
                        {
                            await emailSvc.SendShopApprovedEmailAsync(owner.Email, owner.HoTen ?? "Người Bán", shop.TenCuaHang, shop.SoDienThoai, shop.DiaChi);
                        }
                        else
                        {
                            await emailSvc.SendShopRejectedEmailAsync(owner.Email, owner.HoTen ?? "Người Bán", shop.TenCuaHang, "Hồ sơ chưa đạt tiêu chuẩn quy định của Bookora.");
                        }
                    }
                    catch (Exception ex)
                    {
                        Console.WriteLine($"[AdminController] Lỗi gửi email phê duyệt shop #{id}: {ex.Message}");
                    }
                }

                var msg = model.Approved ? "Đã phê duyệt mở Shop thành công!" : "Đã từ chối yêu cầu mở Shop";
                return Ok(ApiResponse<object>.Ok(shop, msg));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("shops/{id}/status")]
        public async Task<IActionResult> UpdateShopStatus(int id, [FromBody] UserStatusDto model)
        {
            try
            {
                var shop = await _context.CuaHangs.FindAsync(id);
                if (shop == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy cửa hàng"));
                }

                shop.TrangThai = model.Status;
                shop.NgayCapNhat = DateTime.Now;
                await _context.SaveChangesAsync();

                var statusText = model.Status ? "Mở khóa" : "Tạm khóa";
                return Ok(ApiResponse<object>.Ok(shop, $"{statusText} cửa hàng thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 4. PRODUCTS MODERATION: Duyệt truyện (U079)
        // ==============================================================
        [HttpGet("products/pending")]
        public async Task<IActionResult> GetPendingProducts()
        {
            try
            {
                var list = await _context.SanPhams
                    .Include(s => s.CuaHang)
                    .Include(s => s.DanhMuc)
                    .Where(s => s.TrangThai == "Pending" || s.TrangThai == "ChoDuyet")
                    .OrderByDescending(s => s.NgayTao)
                    .ToListAsync();

                var spIds = list.Select(s => s.SanPhamId).ToList();
                var rawImages = await _context.HinhAnhSanPhams
                    .Where(h => spIds.Contains(h.SanPhamId))
                    .ToListAsync();

                var mainImages = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

                var result = list.Select(s => new
                {
                    s.SanPhamId,
                    s.TenSanPham,
                    s.TacGia,
                    s.NhaXuatBan,
                    s.Gia,
                    s.GiaKhuyenMai,
                    s.SoLuongTon,
                    s.TinhTrang,
                    s.PhienBan,
                    s.KhoiLuong,
                    s.KichThuoc,
                    s.NguongCanhBao,
                    CuaHangId = s.CuaHangId,
                    TenCuaHang = s.CuaHang != null ? s.CuaHang.TenCuaHang : "Gian hàng Bookora",
                    DanhMucId = s.DanhMucId,
                    TenDanhMuc = s.DanhMuc != null ? s.DanhMuc.TenDanhMuc : "Manga",
                    HinhAnhChinh = mainImages.ContainsKey(s.SanPhamId)
                        ? mainImages[s.SanPhamId]
                        : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80",
                    s.TrangThai,
                    s.NgayTao
                }).ToList();

                return Ok(ApiResponse<object>.Ok(result, "Lấy danh sách truyện chờ duyệt thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("products/{id}/approve")]
        public async Task<IActionResult> ApproveProduct(int id, [FromBody] ApproveDto? model)
        {
            try
            {
                var product = await _context.SanPhams
                    .Include(s => s.CuaHang)
                    .FirstOrDefaultAsync(s => s.SanPhamId == id);

                if (product == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy truyện"));
                }

                product.TrangThai = "Approved";
                product.TrangThaiHoatDong = true;
                product.LyDoTuChoi = null;
                product.NguoiDuyetId = GetAdminId();
                product.NgayDuyet = DateTime.Now;
                product.NgayCapNhat = DateTime.Now;

                // Gửi thông báo phê duyệt tới Người Bán (Chủ gian hàng)
                if (product.CuaHang != null)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = product.CuaHang.NguoiBanId,
                        TieuDe = "Truyện đã được duyệt lên sàn",
                        NoiDung = $"Tác phẩm \"{product.TenSanPham}\" của bạn đã được Admin kiểm duyệt thành công và chính thức mở bán trên sàn Bookora!",
                        LoaiThongBao = "KiemDuyet",
                        MaThamChieu = product.SanPhamId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                await _context.SaveChangesAsync();

                // Gửi thông báo tới tất cả bạn đọc đang theo dõi bộ truyện này
                if (product.BoTruyenId.HasValue && product.BoTruyenId.Value > 0)
                {
                    await SeriesController.NotifyFollowersNewVolumeAsync(_context, product.BoTruyenId.Value, product.SanPhamId, product.TenSanPham);
                }

                return Ok(ApiResponse<object>.Ok(product, "Đã duyệt truyện lên sàn thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("products/{id}/reject")]
        public async Task<IActionResult> RejectProduct(int id, [FromBody] RejectProductDto? model)
        {
            try
            {
                var product = await _context.SanPhams
                    .Include(s => s.CuaHang)
                    .FirstOrDefaultAsync(s => s.SanPhamId == id);

                if (product == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy truyện"));
                }

                var reason = !string.IsNullOrWhiteSpace(model?.LyDoTuChoi) ? model.LyDoTuChoi.Trim()
                           : !string.IsNullOrWhiteSpace(model?.Reason) ? model.Reason.Trim()
                           : "Thông tin tác phẩm chưa đạt tiêu chuẩn kiểm duyệt của sàn Bookora.";

                product.TrangThai = "Rejected";
                product.TrangThaiHoatDong = false;
                product.LyDoTuChoi = reason;
                product.NgayCapNhat = DateTime.Now;

                // Gửi thông báo từ chối kèm lý do tới Người Bán (Chủ gian hàng)
                if (product.CuaHang != null)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = product.CuaHang.NguoiBanId,
                        TieuDe = "Truyện bị từ chối phê duyệt",
                        NoiDung = $"Tác phẩm \"{product.TenSanPham}\" bị từ chối duyệt lên sàn. Lý do: {reason}. Vui lòng chỉnh sửa và gửi duyệt lại.",
                        LoaiThongBao = "KiemDuyet",
                        MaThamChieu = product.SanPhamId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(product, $"Đã từ chối duyệt truyện. Lý do: {reason}"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 5. ORDERS: Quản lý đơn hàng toàn sàn
        // ==============================================================
        [HttpGet("orders")]
        public async Task<IActionResult> GetAllOrders()
        {
            try
            {
                var orders = await _context.DonHangs
                    .OrderByDescending(o => o.NgayDat)
                    .ToListAsync();

                var orderIds = orders.Select(o => o.DonHangId).ToList();
                var details = await _context.ChiTietDonHangs
                    .Where(c => orderIds.Contains(c.DonHangId))
                    .ToListAsync();

                var result = orders.Select(o => new
                {
                    o.DonHangId,
                    o.NguoiDungId,
                    o.TenNguoiNhan,
                    o.SoDienThoaiNhan,
                    o.DiaChiGiaoHang,
                    o.TongTien,
                    o.PhuongThucThanhToan,
                    o.TrangThaiThanhToan,
                    o.TrangThaiDonHang,
                    o.NgayDat,
                    Items = details.Where(c => c.DonHangId == o.DonHangId).Select(c => new
                    {
                        c.ChiTietDonHangId,
                        c.TenSanPham,
                        c.SoLuong,
                        c.DonGia,
                        c.ThanhTien
                    }).ToList()
                }).ToList();

                return Ok(ApiResponse<object>.Ok(result, "Lấy danh sách đơn hàng toàn sàn thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("orders/{id}/status")]
        public async Task<IActionResult> UpdateOrderStatus(int id, [FromBody] OrderStatusUpdateDto model)
        {
            try
            {
                var order = await _context.DonHangs.FindAsync(id);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng"));
                }

                order.TrangThaiDonHang = model.NewStatus;
                order.NgayCapNhat = DateTime.Now;

                _context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = id,
                    TrangThai = model.NewStatus,
                    GhiChu = $"Quản trị viên cập nhật trạng thái đơn thành {model.NewStatus}",
                    ThoiGianCapNhat = DateTime.Now
                });

                await _context.SaveChangesAsync();

                if (model.NewStatus == "HoanThanh" || model.NewStatus == "DaGiao")
                {
                    try
                    {
                        await _walletService.CreditOrderPayoutAsync(order);
                    }
                    catch (Exception exCredit)
                    {
                        Console.WriteLine("[Wallet Error Admin] CreditOrderPayout: " + exCredit.Message);
                    }
                }
                else if (model.NewStatus == "DaHuy")
                {
                    try
                    {
                        await _walletService.CancelPendingOrderAsync(order);
                    }
                    catch { }
                }

                return Ok(ApiResponse<object>.Ok(order, "Cập nhật trạng thái đơn thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 5b. PUT: api/admin/orders/{id}/confirm-payment (Admin đối soát và xác nhận đã nhận tiền QR)
        // ==============================================================
        [HttpPut("orders/{id}/confirm-payment")]
        public async Task<IActionResult> ConfirmPayment(int id)
        {
            try
            {
                var order = await _context.DonHangs.FindAsync(id);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng"));
                }

                if (order.TrangThaiDonHang == "DaDoiTra" || order.TrangThaiDonHang == "DaHuy" || order.TrangThaiThanhToan == "HoanTien")
                {
                    return BadRequest(ApiResponse<object>.Fail("Đơn hàng này đã đổi trả hoàn tiền hoặc đã bị hủy, không thể xác nhận nhận tiền."));
                }

                order.TrangThaiThanhToan = "DaThanhToan";
                order.NgayCapNhat = DateTime.Now;

                _context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = id,
                    TrangThai = order.TrangThaiDonHang,
                    GhiChu = "Quản trị viên đã đối soát sao kê tài khoản ngân hàng và xác nhận nhận tiền thành công",
                    ThoiGianCapNhat = DateTime.Now
                });

                // Gửi thông báo cho Seller
                var shop = await _context.CuaHangs.FindAsync(order.CuaHangId);
                if (shop != null)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = shop.NguoiBanId,
                        TieuDe = $"Sàn đã nhận tiền đơn hàng #{order.DonHangId}",
                        NoiDung = $"Đơn hàng #{order.DonHangId} (Tổng tiền: {order.TongTien:N0}đ) đã được Sàn xác nhận tiền về tài khoản. Bạn có thể yên tâm đóng gói và giao hàng!",
                        LoaiThongBao = "DonHang",
                        MaThamChieu = order.DonHangId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                // Gửi thông báo cho Buyer
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = order.NguoiDungId,
                    TieuDe = $"Thanh toán thành công đơn hàng #{order.DonHangId}",
                    NoiDung = $"Sàn Bookora đã nhận được tiền chuyển khoản cho đơn hàng #{order.DonHangId}. Người bán đang tiến hành chuẩn bị truyện cho bạn!",
                    LoaiThongBao = "DonHang",
                    MaThamChieu = order.DonHangId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(order, "Đã xác nhận nhận tiền thành công! Người bán đã có thể giao hàng."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 6. CATEGORIES: Quản lý Danh mục
        // ==============================================================
        [HttpGet("categories")]
        public async Task<IActionResult> GetCategories()
        {
            try
            {
                var list = await _context.DanhMucs
                    .OrderBy(d => d.DanhMucId)
                    .ToListAsync();
                return Ok(ApiResponse<object>.Ok(list, "Lấy danh mục thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPost("categories")]
        public async Task<IActionResult> AddCategory([FromBody] AddCategoryDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.TenDanhMuc))
                {
                    return BadRequest(ApiResponse<object>.Fail("Tên danh mục không được để trống"));
                }

                var cat = new DanhMuc
                {
                    TenDanhMuc = model.TenDanhMuc.Trim(),
                    MoTa = model.MoTa?.Trim(),
                    AnhDanhMuc = !string.IsNullOrWhiteSpace(model.AnhDanhMuc)
                        ? model.AnhDanhMuc.Trim()
                        : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=200&auto=format&fit=crop&q=80",
                    TrangThai = true,
                    NgayTao = DateTime.Now
                };

                _context.DanhMucs.Add(cat);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(cat, "Thêm danh mục thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("categories/{id}")]
        public async Task<IActionResult> UpdateCategory(int id, [FromBody] AddCategoryDto model)
        {
            try
            {
                var cat = await _context.DanhMucs.FindAsync(id);
                if (cat == null) return NotFound(ApiResponse<object>.Fail("Không tìm thấy danh mục"));

                if (!string.IsNullOrWhiteSpace(model.TenDanhMuc)) cat.TenDanhMuc = model.TenDanhMuc.Trim();
                if (model.MoTa != null) cat.MoTa = model.MoTa.Trim();
                if (!string.IsNullOrWhiteSpace(model.AnhDanhMuc)) cat.AnhDanhMuc = model.AnhDanhMuc.Trim();

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(cat, "Cập nhật danh mục thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpDelete("categories/{id}")]
        public async Task<IActionResult> DeleteCategory(int id)
        {
            try
            {
                var cat = await _context.DanhMucs.FindAsync(id);
                if (cat != null)
                {
                    _context.DanhMucs.Remove(cat);
                    await _context.SaveChangesAsync();
                }
                return Ok(ApiResponse<object>.Ok(null, "Đã xóa danh mục"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 7. VOUCHERS: Mã giảm giá toàn sàn
        // ==============================================================
        [HttpGet("vouchers")]
        public async Task<IActionResult> GetVouchers()
        {
            try
            {
                var list = await _context.MaGiamGias
                    .OrderByDescending(v => v.NgayTao)
                    .ToListAsync();
                return Ok(ApiResponse<object>.Ok(list, "Lấy danh sách mã giảm giá thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        private int GetAdminId()
        {
            var raw = User.FindFirst("userId")?.Value 
                   ?? User.FindFirst("sub")?.Value 
                   ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            return int.TryParse(raw, out var id) && id > 0 ? id : 1;
        }

        [HttpPost("vouchers")]
        public async Task<IActionResult> CreateVoucher([FromBody] CreateAdminVoucherDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.MaCode))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập mã coupon giảm giá."));
                }

                var code = model.MaCode.Trim().ToUpper();
                var existing = await _context.MaGiamGias.AnyAsync(v => v.MaCode.ToUpper() == code);
                if (existing)
                {
                    return BadRequest(ApiResponse<object>.Fail("Mã giảm giá này đã tồn tại trên hệ thống."));
                }

                var loaiGiamGia = string.Equals(model.LoaiGiamGia, "SoTien", StringComparison.OrdinalIgnoreCase) ? "SoTien" : "PhanTram";

                if (model.DonHangToiThieu < 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Đơn hàng tối thiểu không được là số âm."));
                }

                if (model.SoLuotSuDung < 1)
                {
                    return BadRequest(ApiResponse<object>.Fail("Số lượt sử dụng tối đa phải từ 1 lượt trở lên."));
                }

                decimal? giamToiDa = model.GiamToiDa;

                if (loaiGiamGia == "PhanTram")
                {
                    if (model.GiaTriGiam < 1 || model.GiaTriGiam > 100)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Giá trị giảm theo phần trăm phải nằm trong khoảng từ 1% đến 100%."));
                    }

                    if (giamToiDa.HasValue)
                    {
                        if (giamToiDa.Value <= 0)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Mức giảm tối đa phải lớn hơn 0 VNĐ."));
                        }
                        if (model.DonHangToiThieu > 0 && giamToiDa.Value > model.DonHangToiThieu)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Mức giảm tối đa không được vượt quá giá trị đơn hàng tối thiểu."));
                        }
                    }
                }
                else // SoTien
                {
                    if (model.GiaTriGiam <= 0)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Số tiền giảm phải lớn hơn 0 VNĐ."));
                    }
                    if (model.DonHangToiThieu > 0 && model.GiaTriGiam >= model.DonHangToiThieu)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Số tiền giảm phải nhỏ hơn giá trị đơn hàng tối thiểu."));
                    }
                    giamToiDa = null; // Cố định không dùng giảm tối đa
                }

                var voucher = new MaGiamGia
                {
                    CuaHangId = null, // Mã sàn
                    NguoiTaoId = GetAdminId(),
                    MaCode = code,
                    MoTa = !string.IsNullOrWhiteSpace(model.MoTa)
                        ? model.MoTa.Trim()
                        : $"Mã giảm giá toàn sàn Bookora {(loaiGiamGia == "PhanTram" ? $"{model.GiaTriGiam}%" : $"{model.GiaTriGiam:N0}đ")}",
                    LoaiGiamGia = loaiGiamGia,
                    GiaTriGiam = model.GiaTriGiam,
                    DonHangToiThieu = model.DonHangToiThieu,
                    GiamToiDa = giamToiDa,
                    SoLuotSuDung = model.SoLuotSuDung > 0 ? model.SoLuotSuDung : 500,
                    SoLuotDaSuDung = 0,
                    NgayBatDau = DateTime.Now,
                    NgayKetThuc = DateTime.Now.AddDays(90),
                    TrangThai = true,
                    NgayTao = DateTime.Now
                };

                _context.MaGiamGias.Add(voucher);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(voucher, "Tạo mã giảm giá sàn thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpDelete("vouchers/{id}")]
        public async Task<IActionResult> DeleteVoucher(int id)
        {
            try
            {
                var v = await _context.MaGiamGias.FindAsync(id);
                if (v != null)
                {
                    _context.MaGiamGias.Remove(v);
                    await _context.SaveChangesAsync();
                }
                return Ok(ApiResponse<object>.Ok(null, "Đã xóa mã giảm giá"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 8. REVIEWS MODERATION: Quản lý & Xóa đánh giá vi phạm (U049)
        // ==============================================================
        [HttpGet("reviews")]
        public async Task<IActionResult> GetReviews()
        {
            try
            {
                var list = await (from r in _context.DanhGias
                                  join u in _context.NguoiDungs on r.NguoiDungId equals u.NguoiDungId
                                  join s in _context.SanPhams on r.SanPhamId equals s.SanPhamId
                                  orderby r.NgayTao descending
                                  select new
                                  {
                                      r.DanhGiaId,
                                      r.SanPhamId,
                                      TenSanPham = s.TenSanPham,
                                      r.NguoiDungId,
                                      TenNguoiDung = u.HoTen,
                                      r.SoSao,
                                      r.NoiDung,
                                      r.NgayTao
                                  }).ToListAsync();

                return Ok(ApiResponse<object>.Ok(list, "Lấy danh sách đánh giá thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpDelete("reviews/{id}")]
        public async Task<IActionResult> DeleteReview(int id)
        {
            try
            {
                var review = await _context.DanhGias.FindAsync(id);
                if (review != null)
                {
                    _context.DanhGias.Remove(review);
                    await _context.SaveChangesAsync();
                }
                return Ok(ApiResponse<object>.Ok(null, "Đã xóa đánh giá vi phạm thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 9. COMPLAINTS: Quản lý khiếu nại (U051, U054)
        // ==============================================================
        [HttpGet("complaints")]
        public async Task<IActionResult> GetComplaints()
        {
            try
            {
                var list = await (from k in _context.LienHes
                                  where !k.NoiDung.Contains("[Báo cáo vi phạm]") && !k.ChuDe.Contains("[Báo cáo vi phạm]")
                                  orderby k.NgayTao descending
                                  select new
                                  {
                                      KhieuNaiId = k.LienHeId,
                                      LienHeId = k.LienHeId,
                                      MaPhieu = $"LH{k.LienHeId:D6}",
                                      k.NguoiDungId,
                                      TenNguoiDung = k.HoTen,
                                      HoTen = k.HoTen,
                                      TenNguoiGui = k.HoTen,
                                      Email = k.Email,
                                      SoDienThoai = k.SoDienThoai ?? "",
                                      k.DonHangId,
                                      k.ChuDe,
                                      k.MaDonHang,
                                      TieuDe = k.ChuDe,
                                      k.NoiDung,
                                      TrangThai = k.TrangThai == 1 ? "DaXuLy" : "ChoXuLy",
                                      k.PhanHoiAdmin,
                                      k.NgayTao,
                                      NgayXuLy = k.NgayPhanHoi
                                  }).ToListAsync();

                return Ok(ApiResponse<object>.Ok(list, "Lấy danh sách khiếu nại thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("complaints/{id}/reply")]
        public async Task<IActionResult> ReplyComplaint(int id, [FromBody] ReplyComplaintDto model)
        {
            try
            {
                var complaint = await _context.LienHes.FindAsync(id);
                if (complaint == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy khiếu nại / liên hệ"));
                }

                complaint.PhanHoiAdmin = model.PhanHoi?.Trim();
                complaint.TrangThai = 1; // 1: Đã phản hồi
                complaint.NgayPhanHoi = DateTime.Now;

                // Gửi thông báo cho khách hàng nếu có NguoiDungId
                if (complaint.NguoiDungId.HasValue && complaint.NguoiDungId.Value > 0)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = complaint.NguoiDungId.Value,
                        TieuDe = $"Admin đã phản hồi phiếu hỗ trợ #{complaint.LienHeId}",
                        NoiDung = $"Phản hồi từ Admin: {model.PhanHoi}",
                        LoaiThongBao = "HeThong",
                        MaThamChieu = complaint.LienHeId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(complaint, "Đã gửi phản hồi khiếu nại thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 10. NOTIFICATIONS: Phát thông báo toàn sàn (U058)
        // ==============================================================
        [HttpPost("notifications/broadcast")]
        public async Task<IActionResult> BroadcastNotification([FromBody] BroadcastDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.TieuDe) || string.IsNullOrWhiteSpace(model.NoiDung))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng điền đủ tiêu đề và nội dung thông báo"));
                }

                var allUserIds = await _context.NguoiDungs.Select(u => u.NguoiDungId).ToListAsync();
                var notifs = allUserIds.Select(uId => new ThongBao
                {
                    NguoiDungId = uId,
                    TieuDe = model.TieuDe.Trim(),
                    NoiDung = model.NoiDung.Trim(),
                    LoaiThongBao = model.LoaiThongBao ?? "HeThong",
                    DaDoc = false,
                    NgayTao = DateTime.Now
                }).ToList();

                _context.ThongBaos.AddRange(notifs);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(null, $"Đã phát thông báo thành công đến {allUserIds.Count} người dùng"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 11. BANNERS: Quản lý banner
        // ==============================================================
        [HttpPost("banners")]
        public async Task<IActionResult> AddBanner([FromBody] BannerDto model)
        {
            try
            {
                var banner = new Banner
                {
                    TieuDe = model.TieuDe.Trim(),
                    HinhAnh = model.HinhAnh.Trim(),
                    DuongDanLienKet = model.DuongDanLienKet ?? "/products",
                    ThuTuHienThi = model.ThuTuHienThi > 0 ? model.ThuTuHienThi : 1,
                    TrangThai = true,
                    NgayTao = DateTime.Now
                };
                _context.Banners.Add(banner);
                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(banner, "Thêm banner thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("banners/{id}")]
        public async Task<IActionResult> UpdateBanner(int id, [FromBody] BannerDto model)
        {
            try
            {
                var banner = await _context.Banners.FindAsync(id);
                if (banner == null) return NotFound(ApiResponse<object>.Fail("Không tìm thấy banner"));

                if (!string.IsNullOrWhiteSpace(model.TieuDe)) banner.TieuDe = model.TieuDe.Trim();
                if (!string.IsNullOrWhiteSpace(model.HinhAnh)) banner.HinhAnh = model.HinhAnh.Trim();
                if (model.DuongDanLienKet != null) banner.DuongDanLienKet = model.DuongDanLienKet;
                if (model.ThuTuHienThi > 0) banner.ThuTuHienThi = model.ThuTuHienThi;

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(banner, "Cập nhật banner thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpDelete("banners/{id}")]
        public async Task<IActionResult> DeleteBanner(int id)
        {
            try
            {
                var banner = await _context.Banners.FindAsync(id);
                if (banner != null)
                {
                    _context.Banners.Remove(banner);
                    await _context.SaveChangesAsync();
                }
                return Ok(ApiResponse<object>.Ok(null, "Đã xóa banner"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 12. CONFIG: Cấu hình hệ thống
        // ==============================================================
        [HttpGet("config")]
        public async Task<IActionResult> GetConfig()
        {
            try
            {
                var config = await _context.CauHinhHeThongs.ToListAsync();
                var shipping = await _context.PhiVanChuyens.ToListAsync();
                var banners = await _context.Banners.ToListAsync();

                var result = new { config, shipping, banners };
                return Ok(ApiResponse<object>.Ok(result, "Lấy cấu hình hệ thống thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 13. SQL CONSOLE: Thực thi SQL Console trực tiếp
        // ==============================================================
        [HttpPost("sql-console")]
        public async Task<IActionResult> RunSqlQuery([FromBody] SqlConsoleDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.Query))
                {
                    return BadRequest(new { success = false, message = "Vui lòng nhập câu lệnh SQL" });
                }

                var conn = _context.Database.GetDbConnection();
                if (conn.State != System.Data.ConnectionState.Open)
                {
                    await conn.OpenAsync();
                }

                using var cmd = conn.CreateCommand();
                var query = model.Query.Trim();
                cmd.CommandText = query;

                if (query.StartsWith("SELECT", StringComparison.OrdinalIgnoreCase))
                {
                    using var reader = await cmd.ExecuteReaderAsync();
                    var columns = new List<string>();
                    for (int i = 0; i < reader.FieldCount; i++)
                    {
                        columns.Add(reader.GetName(i));
                    }

                    var rows = new List<Dictionary<string, object?>>();
                    int count = 0;
                    while (await reader.ReadAsync() && count < 100)
                    {
                        var row = new Dictionary<string, object?>();
                        for (int i = 0; i < reader.FieldCount; i++)
                        {
                            var val = reader.GetValue(i);
                            row[columns[i]] = val == DBNull.Value ? null : val;
                        }
                        rows.Add(row);
                        count++;
                    }

                    return Ok(new { success = true, columns, rows, rowCount = rows.Count });
                }
                else
                {
                    var rowsAffected = await cmd.ExecuteNonQueryAsync();
                    return Ok(new { success = true, rowsAffected, message = $"Thực thi thành công, {rowsAffected} dòng bị ảnh hưởng." });
                }
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }
    }

    public class SqlConsoleDto
    {
        public string Query { get; set; } = string.Empty;
    }

    public class UserStatusDto
    {
        public bool Status { get; set; }
    }

    public class ApproveDto
    {
        public bool Approved { get; set; } = true;
    }

    public class RejectProductDto
    {
        public string? Reason { get; set; }
        public string? LyDoTuChoi { get; set; }
    }

    public class OrderStatusUpdateDto
    {
        public string NewStatus { get; set; } = "HoanThanh";
    }

    public class AddCategoryDto
    {
        public string TenDanhMuc { get; set; } = string.Empty;
        public string? MoTa { get; set; }
        public string? AnhDanhMuc { get; set; }
    }

    public class CreateAdminVoucherDto
    {
        public string MaCode { get; set; } = string.Empty;
        public string? MoTa { get; set; }
        public string? LoaiGiamGia { get; set; } = "PhanTram";
        public decimal GiaTriGiam { get; set; }
        public decimal DonHangToiThieu { get; set; } = 100000;
        public decimal? GiamToiDa { get; set; }
        public int SoLuotSuDung { get; set; } = 500;
    }

    public class ReplyComplaintDto
    {
        public string? PhanHoi { get; set; }
        public string? TrangThai { get; set; } = "DaXuLy";
    }

    public class BroadcastDto
    {
        public string TieuDe { get; set; } = string.Empty;
        public string NoiDung { get; set; } = string.Empty;
        public string? LoaiThongBao { get; set; } = "HeThong";
    }

    public class BannerDto
    {
        public string TieuDe { get; set; } = string.Empty;
        public string HinhAnh { get; set; } = string.Empty;
        public string? DuongDanLienKet { get; set; }
        public int ThuTuHienThi { get; set; } = 1;
    }
}
