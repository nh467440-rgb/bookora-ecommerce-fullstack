using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    public class ReviewController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ReviewController(AppDbContext context)
        {
            _context = context;
        }

        // ==============================================================
        // 1. POST: api/reviews (U045: Đánh giá truyện - Chỉ cho phép người đã nhận hàng)
        // ==============================================================
        [HttpPost("api/reviews")]
        [HttpPost("api/danhgia")]
        public async Task<IActionResult> SubmitReview([FromBody] SubmitReviewDto model)
        {
            try
            {
                if (model.SoSao < 1 || model.SoSao > 5)
                {
                    return BadRequest(ApiResponse<object>.Fail("Số sao đánh giá phải từ 1 đến 5 sao"));
                }

                var product = await _context.SanPhams.FindAsync(model.SanPhamId);
                if (product == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy truyện cần đánh giá"));
                }

                var effectiveUserId = GetCurrentUserId() ?? (model.UserId > 0 ? model.UserId : 1);

                // KIỂM TRA ĐIỀU KIỆN: Người dùng PHẢI mua sản phẩm trong đơn đã giao / hoàn thành
                int chiTietDonHangId = model.ChiTietDonHangId ?? 0;

                if (chiTietDonHangId > 0)
                {
                    var validDetail = await (from c in _context.ChiTietDonHangs
                                             join d in _context.DonHangs on c.DonHangId equals d.DonHangId
                                             where c.ChiTietDonHangId == chiTietDonHangId
                                                && c.SanPhamId == model.SanPhamId
                                                && d.NguoiDungId == effectiveUserId
                                                && (d.TrangThaiDonHang == "HoanThanh" || d.TrangThaiDonHang == "DaGiao")
                                             select c).FirstOrDefaultAsync();

                    if (validDetail == null)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Chi tiết đơn hàng không hợp lệ hoặc đơn hàng chưa hoàn tất giao hàng. Bạn chỉ có thể đánh giá sau khi đã nhận được hàng."));
                    }
                }
                else
                {
                    // Tìm tất cả chi tiết đơn hàng đã giao hoàn tất của người dùng đối với sản phẩm này
                    var completedOrderDetails = await (from c in _context.ChiTietDonHangs
                                                       join d in _context.DonHangs on c.DonHangId equals d.DonHangId
                                                       where c.SanPhamId == model.SanPhamId 
                                                          && d.NguoiDungId == effectiveUserId
                                                          && (d.TrangThaiDonHang == "HoanThanh" || d.TrangThaiDonHang == "DaGiao")
                                                       orderby c.ChiTietDonHangId descending
                                                       select c).ToListAsync();

                    if (!completedOrderDetails.Any())
                    {
                        return BadRequest(ApiResponse<object>.Fail("Bạn chỉ có thể đánh giá sản phẩm sau khi đã mua và nhận hàng thành công (đơn hàng ở trạng thái Đã giao / Hoàn thành)."));
                    }

                    // Tìm chi tiết đơn hàng nào chưa từng được đánh giá
                    var reviewedDetailIds = await _context.DanhGias
                        .Where(r => r.SanPhamId == model.SanPhamId && r.NguoiDungId == effectiveUserId && r.ChiTietDonHangId.HasValue)
                        .Select(r => r.ChiTietDonHangId!.Value)
                        .ToListAsync();

                    var unreviewedDetail = completedOrderDetails.FirstOrDefault(d => !reviewedDetailIds.Contains(d.ChiTietDonHangId));
                    if (unreviewedDetail == null)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Bạn đã gửi đánh giá cho tất cả các đơn hàng mua ấn phẩm này rồi."));
                    }

                    chiTietDonHangId = unreviewedDetail.ChiTietDonHangId;
                }

                // CHẶN ĐÁNH GIÁ TRÙNG LẶP TRÊN CÙNG CHI TIẾT ĐƠN HÀNG
                bool isAlreadyReviewed = await _context.DanhGias.AnyAsync(r => 
                    r.ChiTietDonHangId == chiTietDonHangId && 
                    r.NguoiDungId == effectiveUserId);

                if (isAlreadyReviewed)
                {
                    return BadRequest(ApiResponse<object>.Fail("Bạn đã gửi đánh giá cho sản phẩm trong đơn hàng này rồi. Không thể đánh giá trùng lặp."));
                }

                var review = new DanhGia
                {
                    SanPhamId = model.SanPhamId,
                    NguoiDungId = effectiveUserId,
                    ChiTietDonHangId = chiTietDonHangId,
                    SoSao = model.SoSao,
                    NoiDung = model.NoiDung?.Trim(),
                    TrangThai = 1, // Xuất bản ngay cho đánh giá từ đơn mua thật (Hậu kiểm nếu bị báo cáo)
                    NgayTao = DateTime.Now
                };

                _context.DanhGias.Add(review);
                await _context.SaveChangesAsync();

                // Gửi thông báo cho Người Bán sở hữu gian hàng
                var shop = await _context.CuaHangs.FindAsync(product.CuaHangId);
                if (shop != null && shop.NguoiBanId > 0)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = shop.NguoiBanId,
                        TieuDe = $"Đánh giá mới ({model.SoSao} sao) cho '{product.TenSanPham}'",
                        NoiDung = $"Khách hàng đã đánh giá {model.SoSao} sao cho truyện '{product.TenSanPham}': \"{model.NoiDung?.Trim()}\". Bạn có thể xem và gửi phản hồi.",
                        LoaiThongBao = "DanhGia",
                        MaThamChieu = review.DanhGiaId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                    await _context.SaveChangesAsync();
                }

                return Ok(ApiResponse<object>.Ok(review, "Cảm ơn bạn đã gửi đánh giá sản phẩm thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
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
        // 2a. GET: api/complaints/my (Lấy danh sách hỗ trợ & khiếu nại của tài khoản từ LienHe)
        // ==============================================================
        [HttpGet("api/complaints/my")]
        [HttpGet("api/complaints/user")]
        public async Task<IActionResult> GetMyComplaints([FromQuery] int? userId)
        {
            try
            {
                var targetUserId = GetCurrentUserId() ?? (userId.HasValue && userId.Value > 0 ? userId.Value : 1);
                var user = await _context.NguoiDungs.FindAsync(targetUserId);

                var list = await _context.LienHes
                    .Where(k => k.NguoiDungId == targetUserId || (user != null && k.Email == user.Email))
                    .OrderByDescending(k => k.NgayTao)
                    .Select(k => new
                    {
                        KhieuNaiId = k.LienHeId,
                        LienHeId = k.LienHeId,
                        MaPhieu = $"LH{k.LienHeId:D6}",
                        k.NguoiDungId,
                        k.DonHangId,
                        k.HoTen,
                        k.Email,
                        k.ChuDe,
                        k.MaDonHang,
                        TieuDe = k.ChuDe,
                        k.NoiDung,
                        TrangThai = k.TrangThai == 1 ? "DaXuLy" : "ChoXuLy",
                        k.PhanHoiAdmin,
                        k.NgayTao,
                        NgayXuLy = k.NgayPhanHoi
                    })
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(list, "Lấy danh sách hỗ trợ & khiếu nại thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2b. POST: api/complaints (Tương thích ngược: Gửi yêu cầu qua LienHe)
        // ==============================================================
        [HttpPost("api/complaints")]
        [HttpPost("api/khieunai")]
        public async Task<IActionResult> SubmitComplaint([FromBody] SubmitComplaintDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.NoiDung))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập đầy đủ nội dung yêu cầu hỗ trợ"));
                }

                var effectiveUserId = GetCurrentUserId() ?? (model.UserId > 0 ? model.UserId : 1);
                var user = await _context.NguoiDungs.FindAsync(effectiveUserId);

                var contact = new LienHe
                {
                    NguoiDungId = effectiveUserId,
                    DonHangId = model.DonHangId,
                    HoTen = user?.HoTen ?? "Bạn đọc Bookora",
                    Email = user?.Email ?? "customer@bookora.vn",
                    SoDienThoai = user?.SoDienThoai,
                    ChuDe = "don-hang",
                    MaDonHang = model.DonHangId.HasValue ? $"DH{model.DonHangId.Value}" : null,
                    NoiDung = string.IsNullOrWhiteSpace(model.TieuDe) ? model.NoiDung.Trim() : $"[{model.TieuDe.Trim()}] {model.NoiDung.Trim()}",
                    TrangThai = 0,
                    NgayTao = DateTime.Now
                };

                _context.LienHes.Add(contact);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(new
                {
                    KhieuNaiId = contact.LienHeId,
                    contact.LienHeId,
                    MaPhieu = $"LH{contact.LienHeId:D6}",
                    contact.NoiDung,
                    TrangThai = "ChoXuLy",
                    contact.NgayTao
                }, "Đã gửi yêu cầu hỗ trợ thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. POST: api/returns (U052: Yêu cầu hoàn trả)
        // ==============================================================
        [HttpPost("api/returns")]
        [HttpPost("api/doitra")]
        public async Task<IActionResult> SubmitReturn([FromBody] SubmitReturnDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.LyDo))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng chọn hoặc nhập lý do hoàn trả"));
                }

                // Kiểm tra đơn hàng và thời hạn bảo hành 3 ngày
                var order = await _context.DonHangs.FindAsync(model.DonHangId);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng trên hệ thống."));
                }

                if (order.TrangThaiDonHang != "HoanThanh")
                {
                    return BadRequest(ApiResponse<object>.Fail("Chỉ đơn hàng đã giao hoàn tất mới có thể yêu cầu đổi trả."));
                }

                var completedTime = order.NgayGiaoHang ?? order.NgayCapNhat ?? order.NgayDat;
                if (DateTime.Now >= completedTime.AddDays(3))
                {
                    return BadRequest(ApiResponse<object>.Fail("Đơn hàng này đã quá thời hạn 3 ngày đổi trả/bảo hành theo quy định của Sàn."));
                }

                // Chặn tạo trùng yêu cầu đổi trả đang xử lý cho đơn hàng
                var existingReturn = await _context.DoiTras
                    .FirstOrDefaultAsync(d => d.DonHangId == model.DonHangId && d.TrangThai != "TuChoi" && d.TrangThai != "Huy");
                if (existingReturn != null)
                {
                    return BadRequest(ApiResponse<object>.Fail("Đơn hàng này đã có một yêu cầu đổi trả đang trong tiến trình xử lý."));
                }

                // Tìm chi tiết đơn hàng hợp lệ
                int chiTietId = model.ChiTietDonHangId ?? 0;
                var detail = await _context.ChiTietDonHangs
                    .FirstOrDefaultAsync(c => c.DonHangId == model.DonHangId && (chiTietId <= 0 || c.ChiTietDonHangId == chiTietId));
                if (detail != null)
                {
                    chiTietId = detail.ChiTietDonHangId;
                }
                else
                {
                    var anyDetail = await _context.ChiTietDonHangs
                        .FirstOrDefaultAsync(c => c.DonHangId == model.DonHangId);
                    if (anyDetail != null)
                    {
                        chiTietId = anyDetail.ChiTietDonHangId;
                    }
                    else
                    {
                        return BadRequest(ApiResponse<object>.Fail("Không tìm thấy thông tin sản phẩm trong đơn hàng này để yêu cầu đổi trả."));
                    }
                }

                // Đảm bảo NguoiDungId tồn tại trong DB, nếu không hợp lệ thì lấy theo đơn hàng
                int userId = model.UserId;
                if (userId <= 0 || !await _context.NguoiDungs.AnyAsync(u => u.NguoiDungId == userId))
                {
                    userId = order.NguoiDungId;
                }

                var returnRequest = new DoiTra
                {
                    DonHangId = model.DonHangId,
                    ChiTietDonHangId = chiTietId,
                    NguoiDungId = userId,
                    LyDo = model.LyDo.Trim(),
                    MoTa = model.MoTa?.Trim(),
                    AnhMinhChung = model.AnhMinhChung,
                    NganHangHoanTien = model.NganHangHoanTien?.Trim(),
                    SoTaiKhoanHoanTien = model.SoTaiKhoanHoanTien?.Trim(),
                    TenChuTaiKhoanHoanTien = model.TenChuTaiKhoanHoanTien?.Trim(),
                    TrangThai = "ChoDuyet",
                    NgayTao = DateTime.Now
                };

                _context.DoiTras.Add(returnRequest);

                // Cập nhật trạng thái đơn hàng sang YeuCauDoiTra và ĐÓNG BĂNG ESCROW NGAY LẬP TỨC
                order.TrangThaiDonHang = "YeuCauDoiTra";
                order.TrangThaiQuyetToan = "TamGiuTranhChap";
                order.NgayCapNhat = DateTime.Now;

                _context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = model.DonHangId,
                    TrangThai = "YeuCauDoiTra",
                    GhiChu = $"Khách hàng gửi yêu cầu đổi trả: {model.LyDo.Trim()} (Tạm đóng băng ký quỹ Escrow)",
                    ThoiGianCapNhat = DateTime.Now
                });

                // 1. Thông báo cho Người Bán (Seller) để phản hồi trước (Cấp 1)
                var shop = await _context.CuaHangs.FindAsync(order.CuaHangId);
                if (shop != null && shop.NguoiBanId > 0)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = shop.NguoiBanId,
                        TieuDe = $"Yêu cầu đổi trả mới cho đơn #{order.DonHangId}",
                        NoiDung = $"Khách hàng đã gửi yêu cầu đổi trả cho đơn #{order.DonHangId} (Lý do: {model.LyDo.Trim()}). Tiền ký quỹ của đơn đã được tạm giữ. Vui lòng kiểm tra minh chứng và gửi phản hồi trong 24h.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnRequest.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                // 2. Thông báo xác nhận cho Người Mua
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = userId,
                    TieuDe = $"Đã tiếp nhận yêu cầu đổi trả đơn #{order.DonHangId}",
                    NoiDung = $"Yêu cầu đổi trả của bạn đã được chuyển tới Shop '{shop?.TenCuaHang ?? "Gian hàng"}'. Shop sẽ phản hồi trong 24h. Tiền ký quỹ của đơn đang được Bookora bảo đảm an toàn.",
                    LoaiThongBao = "DoiTra",
                    MaThamChieu = returnRequest.DoiTraId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });

                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(returnRequest, "Đã gửi yêu cầu đổi trả thành công. Seller sẽ phản hồi trong 24h."));
            }
            catch (Exception ex)
            {
                var fullMsg = ex.InnerException != null ? $"{ex.Message} -> {ex.InnerException.Message}" : ex.Message;
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {fullMsg}"));
            }
        }

        // ==============================================================
        // 3b. PUT: api/returns/{id}/bank-info (Cập nhật thông tin ngân hàng nhận tiền hoàn)
        // ==============================================================
        [HttpPut("api/returns/{id:int}/bank-info")]
        public async Task<IActionResult> UpdateReturnBankInfo(int id, [FromBody] UpdateReturnBankInfoDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.SoTaiKhoan) || string.IsNullOrWhiteSpace(model.NganHang) || string.IsNullOrWhiteSpace(model.TenChuTaiKhoan))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản và Tên chủ tài khoản nhận tiền hoàn."));
                }

                var returnReq = await _context.DoiTras.FindAsync(id);
                if (returnReq == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy yêu cầu đổi trả này."));
                }

                returnReq.NganHangHoanTien = model.NganHang.Trim();
                returnReq.SoTaiKhoanHoanTien = model.SoTaiKhoan.Trim();
                returnReq.TenChuTaiKhoanHoanTien = model.TenChuTaiKhoan.Trim().ToUpper();
                returnReq.NgayCapNhat = DateTime.Now;

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(returnReq, "Đã cập nhật thông tin tài khoản nhận tiền hoàn thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 4. GET: api/seller/reviews / api/danhgia (Lấy danh sách đánh giá đã duyệt cho Seller)
        // ==============================================================
        [HttpGet("api/seller/reviews")]
        [HttpGet("api/danhgia")]
        [HttpGet("api/reviews/shop/{shopId?}")]
        public async Task<IActionResult> GetShopReviews([FromQuery] int? shopId, int? shopIdRoute = null)
        {
            try
            {
                var currentUserId = GetCurrentUserId();
                int targetShopId = shopId ?? shopIdRoute ?? 0;
                if (targetShopId <= 0 && currentUserId.HasValue)
                {
                    var userShop = await _context.CuaHangs.FirstOrDefaultAsync(c => c.NguoiBanId == currentUserId.Value);
                    if (userShop != null) targetShopId = userShop.CuaHangId;
                }
                if (targetShopId <= 0) targetShopId = 1;

                // Chỉ hiển thị đánh giá đã được Admin phê duyệt hoặc xuất bản (TrangThai == 1)
                var reviews = await (from d in _context.DanhGias
                                     join s in _context.SanPhams on d.SanPhamId equals s.SanPhamId
                                     join u in _context.NguoiDungs on d.NguoiDungId equals u.NguoiDungId into uGroup
                                     from u in uGroup.DefaultIfEmpty()
                                     join c in _context.ChiTietDonHangs on d.ChiTietDonHangId equals c.ChiTietDonHangId into cg
                                     from ct in cg.DefaultIfEmpty()
                                     where s.CuaHangId == targetShopId && (d.TrangThai == 1)
                                     orderby d.NgayTao descending
                                     select new
                                     {
                                         d.DanhGiaId,
                                         d.SanPhamId,
                                         s.TenSanPham,
                                         s.Gia,
                                         TenBienThe = ct != null ? ct.TenBienThe : null,
                                         HinhAnh = _context.HinhAnhSanPhams
                                             .Where(h => h.SanPhamId == s.SanPhamId && h.LaAnhChinh)
                                             .Select(h => h.DuongDanAnh)
                                             .FirstOrDefault()
                                             ?? _context.HinhAnhSanPhams.Where(h => h.SanPhamId == s.SanPhamId).Select(h => h.DuongDanAnh).FirstOrDefault(),
                                         d.NguoiDungId,
                                         HoTen = u != null ? u.HoTen : "Độc giả Bookora",
                                         TenNguoiDung = u != null ? u.HoTen : "Độc giả Bookora",
                                         AnhDaiDien = u != null ? u.AnhDaiDien : null,
                                         d.SoSao,
                                         d.NoiDung,
                                         d.NgayTao,
                                         d.TrangThai,
                                         d.PhanHoiNguoiBan
                                     }).ToListAsync();

                return Ok(ApiResponse<object>.Ok(reviews, "Lấy danh sách đánh giá của shop thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 5. POST: api/seller/reviews/{id}/reply (U088: Seller phản hồi đánh giá của khách hàng)
        // ==============================================================
        [HttpPost("api/seller/reviews/{id:int}/reply")]
        [HttpPut("api/seller/reviews/{id:int}/reply")]
        public async Task<IActionResult> ReplyReview(int id, [FromBody] ReplyReviewDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.PhanHoi))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập nội dung phản hồi"));
                }

                var review = await _context.DanhGias.FindAsync(id);
                if (review == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đánh giá"));
                }

                var product = await _context.SanPhams.FindAsync(review.SanPhamId);
                if (product == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy sản phẩm của đánh giá này"));
                }

                var currentUserId = GetCurrentUserId();
                CuaHang? shop = null;
                if (currentUserId.HasValue)
                {
                    shop = await _context.CuaHangs.FirstOrDefaultAsync(c => c.NguoiBanId == currentUserId.Value);
                }

                if (shop != null && shop.CuaHangId != product.CuaHangId)
                {
                    return StatusCode(403, ApiResponse<object>.Fail("Bạn không có quyền phản hồi đánh giá của gian hàng khác"));
                }

                if (shop == null)
                {
                    shop = await _context.CuaHangs.FindAsync(product.CuaHangId);
                }

                review.PhanHoiNguoiBan = model.PhanHoi.Trim();
                review.NgayCapNhat = DateTime.Now;

                // Gửi thông báo cho người mua
                if (shop != null)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = review.NguoiDungId,
                        TieuDe = $"Shop '{shop.TenCuaHang}' đã phản hồi đánh giá của bạn",
                        NoiDung = $"Shop '{shop.TenCuaHang}' đã phản hồi đánh giá {review.SoSao} sao của bạn về ấn phẩm '{product.TenSanPham}': \"{model.PhanHoi.Trim()}\"",
                        LoaiThongBao = "DanhGia",
                        MaThamChieu = review.DanhGiaId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(review, "Đã gửi phản hồi đánh giá thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // POST: api/reviews/{id}/report (Báo cáo vi phạm đánh giá)
        // ==============================================================
        [HttpPost("api/reviews/{id:int}/report")]
        public async Task<IActionResult> ReportReview(int id, [FromBody] ReportReviewDto model)
        {
            try
            {
                var review = await _context.DanhGias.FindAsync(id);
                if (review == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đánh giá cần báo cáo"));
                }

                review.BiBaoCao = 1;
                review.LyDoBaoCao = string.IsNullOrWhiteSpace(model?.LyDo) 
                    ? "Nội dung vi phạm tiêu chuẩn cộng đồng Bookora" 
                    : model.LyDo.Trim();

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(new { review.DanhGiaId, review.BiBaoCao, review.LyDoBaoCao }, "Báo cáo vi phạm đã được gửi thành công tới Quản trị viên để kiểm duyệt!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // GET: api/reviews/eligibility/{productId} (Kiểm tra quyền đánh giá)
        // ==============================================================
        [HttpGet("api/reviews/eligibility/{productId:int}")]
        public async Task<IActionResult> CheckReviewEligibility(int productId, [FromQuery] int? userId)
        {
            try
            {
                var currentUserId = GetCurrentUserId() ?? (userId.HasValue && userId.Value > 0 ? userId.Value : 0);
                if (currentUserId <= 0)
                {
                    return Ok(ApiResponse<object>.Ok(new
                    {
                        canReview = false,
                        hasPurchased = false,
                        reason = "Vui lòng đăng nhập để đánh giá sản phẩm"
                    }));
                }

                // Kiểm tra đơn hàng đã giao hoặc hoàn thành có chứa sản phẩm này
                var completedDetails = await (from c in _context.ChiTietDonHangs
                                              join d in _context.DonHangs on c.DonHangId equals d.DonHangId
                                              where c.SanPhamId == productId
                                                 && d.NguoiDungId == currentUserId
                                                 && (d.TrangThaiDonHang == "HoanThanh" || d.TrangThaiDonHang == "DaGiao")
                                              select c.ChiTietDonHangId).ToListAsync();

                if (!completedDetails.Any())
                {
                    return Ok(ApiResponse<object>.Ok(new
                    {
                        canReview = false,
                        hasPurchased = false,
                        reason = "Đánh giá sản phẩm chỉ dành cho khách hàng đã mua và nhận hàng thành công tại Bookora."
                    }));
                }

                // Kiểm tra chi tiết đơn hàng nào chưa được đánh giá
                var reviewedDetails = await _context.DanhGias
                    .Where(r => r.SanPhamId == productId && r.NguoiDungId == currentUserId && r.ChiTietDonHangId.HasValue)
                    .Select(r => r.ChiTietDonHangId!.Value)
                    .ToListAsync();

                var unreviewedDetailId = completedDetails.FirstOrDefault(id => !reviewedDetails.Contains(id));

                if (unreviewedDetailId == 0)
                {
                    return Ok(ApiResponse<object>.Ok(new
                    {
                        canReview = false,
                        hasPurchased = true,
                        reason = "Bạn đã hoàn tất gửi đánh giá cho sản phẩm này."
                    }));
                }

                return Ok(ApiResponse<object>.Ok(new
                {
                    canReview = true,
                    hasPurchased = true,
                    chiTietDonHangId = unreviewedDetailId,
                    reason = "Bạn đủ điều kiện để đánh giá sản phẩm này."
                }));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class ReportReviewDto
    {
        public string? LyDo { get; set; }
    }

    public class ReplyReviewDto
    {
        public string PhanHoi { get; set; } = string.Empty;
    }

    public class SubmitReviewDto
    {
        public int SanPhamId { get; set; }
        public int UserId { get; set; } = 1;
        public int? ChiTietDonHangId { get; set; }
        public int SoSao { get; set; } = 5;
        public string? NoiDung { get; set; }
    }

    public class SubmitComplaintDto
    {
        public int UserId { get; set; } = 1;
        public int? DonHangId { get; set; }
        public string TieuDe { get; set; } = string.Empty;
        public string NoiDung { get; set; } = string.Empty;
    }

    public class SubmitReturnDto
    {
        public int UserId { get; set; } = 1;
        public int DonHangId { get; set; }
        public int? ChiTietDonHangId { get; set; }
        public string LyDo { get; set; } = string.Empty;
        public string? MoTa { get; set; }
        public string? AnhMinhChung { get; set; }
        public string? NganHangHoanTien { get; set; }
        public string? SoTaiKhoanHoanTien { get; set; }
        public string? TenChuTaiKhoanHoanTien { get; set; }
    }

    public class UpdateReturnBankInfoDto
    {
        public string NganHang { get; set; } = string.Empty;
        public string SoTaiKhoan { get; set; } = string.Empty;
        public string TenChuTaiKhoan { get; set; } = string.Empty;
    }
}

