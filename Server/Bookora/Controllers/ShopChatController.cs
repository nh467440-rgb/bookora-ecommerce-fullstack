using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/shop-chat")]
    public class ShopChatController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ShopChatController(AppDbContext context)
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
                            if (c != null && int.TryParse(c.Value, out var parsedId)) return parsedId;
                        }
                    }
                    catch { }
                }
            }

            return null;
        }

        // ==============================================================
        // 1. GET: api/shop-chat/conversations
        // Danh sách các shop mà người dùng đã từng nhắn tin
        // ==============================================================
        [HttpGet("conversations")]
        public async Task<IActionResult> GetConversations([FromQuery] int? userId)
        {
            try
            {
                var currentUserId = GetCurrentUserId() ?? (userId.HasValue && userId.Value > 0 ? userId.Value : (int?)null);
                if (!currentUserId.HasValue)
                {
                    return Ok(ApiResponse<object>.Ok(new List<object>(), "Chưa có cuộc trò chuyện"));
                }

                // Lấy tất cả tin nhắn của user
                var userMessages = await _context.TinNhanShops
                    .Where(m => m.NguoiDungId == currentUserId.Value)
                    .OrderByDescending(m => m.NgayTao)
                    .ToListAsync();

                var shopIds = userMessages.Select(m => m.CuaHangId).Distinct().ToList();

                // Lấy thông tin các shop
                var shops = await _context.CuaHangs
                    .Where(c => shopIds.Contains(c.CuaHangId))
                    .ToDictionaryAsync(c => c.CuaHangId);

                var conversations = new List<object>();

                foreach (var sId in shopIds)
                {
                    if (!shops.TryGetValue(sId, out var shop)) continue;

                    var shopMsgs = userMessages.Where(m => m.CuaHangId == sId).ToList();
                    var lastMsg = shopMsgs.FirstOrDefault();
                    var unread = shopMsgs.Count(m => m.NguoiGui == "Shop" && !m.DaDoc);

                    conversations.Add(new
                    {
                        CuaHangId = shop.CuaHangId,
                        TenCuaHang = shop.TenCuaHang,
                        Logo = shop.Logo ?? "/images/default-shop.png",
                        DiaChi = shop.DiaChi,
                        SoDienThoai = shop.SoDienThoai,
                        LastMessage = lastMsg?.NoiDung ?? "",
                        LastMessageTime = lastMsg?.NgayTao ?? DateTime.Now,
                        LastSender = lastMsg?.NguoiGui ?? "Customer",
                        UnreadCount = unread,
                        IsOnline = true
                    });
                }

                // Chỉ trả về các shop mà người dùng thực sự đã nhắn tin trò chuyện
                return Ok(ApiResponse<object>.Ok(conversations, "Lấy danh sách cuộc trò chuyện thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. GET: api/shop-chat/messages/{cuaHangId}
        // Lịch sử tin nhắn 1-1 với một Shop cụ thể
        // ==============================================================
        [HttpGet("messages/{cuaHangId:int}")]
        public async Task<IActionResult> GetMessages(int cuaHangId, [FromQuery] int? userId)
        {
            try
            {
                var currentUserId = GetCurrentUserId() ?? (userId.HasValue && userId.Value > 0 ? userId.Value : (int?)null);
                if (!currentUserId.HasValue)
                {
                    return Ok(ApiResponse<object>.Ok(new List<object>(), "Chưa có cuộc trò chuyện"));
                }

                var shop = await _context.CuaHangs.FindAsync(cuaHangId);
                if (shop == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy thông tin gian hàng"));
                }

                // Lấy tất cả tin nhắn giữa User và Shop
                var messages = await _context.TinNhanShops
                    .Where(m => m.NguoiDungId == currentUserId.Value && m.CuaHangId == cuaHangId)
                    .OrderBy(m => m.NgayTao)
                    .ToListAsync();

                // Đánh dấu các tin nhắn chưa đọc từ Shop thành Đã đọc
                var unreadFromShop = messages.Where(m => m.NguoiGui == "Shop" && !m.DaDoc).ToList();
                if (unreadFromShop.Any())
                {
                    foreach (var m in unreadFromShop)
                    {
                        m.DaDoc = true;
                    }
                    await _context.SaveChangesAsync();
                }

                // Lấy thông tin các sản phẩm được gắn vào tin nhắn
                var productIds = messages.Where(m => m.SanPhamId.HasValue).Select(m => m.SanPhamId!.Value).Distinct().ToList();
                var products = await (from p in _context.SanPhams
                                      where productIds.Contains(p.SanPhamId)
                                      select new
                                      {
                                          p.SanPhamId,
                                          p.TenSanPham,
                                          p.Gia,
                                          p.GiaKhuyenMai,
                                          HinhAnhChinh = _context.HinhAnhSanPhams
                                              .Where(h => h.SanPhamId == p.SanPhamId && h.LaAnhChinh)
                                              .Select(h => h.DuongDanAnh)
                                              .FirstOrDefault()
                                      }).ToDictionaryAsync(p => p.SanPhamId);

                var result = messages.Select(m => new
                {
                    m.TinNhanId,
                    m.NguoiDungId,
                    m.CuaHangId,
                    m.NguoiGui,
                    m.NoiDung,
                    m.SanPhamId,
                    SanPham = m.SanPhamId.HasValue && products.ContainsKey(m.SanPhamId.Value) ? products[m.SanPhamId.Value] : null,
                    m.DaDoc,
                    m.NgayTao
                }).ToList();

                return Ok(ApiResponse<object>.Ok(new
                {
                    Shop = new
                    {
                        shop.CuaHangId,
                        shop.TenCuaHang,
                        Logo = shop.Logo ?? "/images/default-shop.png",
                        shop.MoTa,
                        shop.DiaChi,
                        IsOnline = true,
                        ThoiGianPhanHoi = "Thường trả lời trong vài phút"
                    },
                    Messages = result
                }, "Lấy lịch sử tin nhắn thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. POST: api/shop-chat/send
        // Gửi tin nhắn từ người dùng đến Shop (kèm Auto-Reply thông minh)
        // ==============================================================
        [HttpPost("send")]
        public async Task<IActionResult> SendMessage([FromBody] SendShopMessageDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.NoiDung) && (!model.SanPhamId.HasValue || model.SanPhamId.Value <= 0))
                {
                    return BadRequest(ApiResponse<object>.Fail("Nội dung tin nhắn không được để trống"));
                }

                var currentUserId = GetCurrentUserId() ?? (model.UserId.HasValue && model.UserId.Value > 0 ? model.UserId.Value : (int?)null);
                if (!currentUserId.HasValue)
                {
                    return Unauthorized(ApiResponse<object>.Fail("Vui lòng đăng nhập để gửi tin nhắn cho gian hàng"));
                }

                var shop = await _context.CuaHangs.FindAsync(model.CuaHangId);
                if (shop == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy gian hàng"));
                }

                // Tạo tin nhắn của khách hàng
                var customerMessage = new TinNhanShop
                {
                    NguoiDungId = currentUserId.Value,
                    CuaHangId = model.CuaHangId,
                    NguoiGui = "Customer",
                    NoiDung = string.IsNullOrWhiteSpace(model.NoiDung) ? "Tôi muốn tư vấn về sản phẩm này" : model.NoiDung.Trim(),
                    SanPhamId = model.SanPhamId,
                    DaDoc = true,
                    NgayTao = DateTime.Now
                };

                _context.TinNhanShops.Add(customerMessage);
                await _context.SaveChangesAsync();

                // Lấy thông tin sản phẩm nếu có
                object? attachedProduct = null;
                SanPham? productEntity = null;
                if (model.SanPhamId.HasValue && model.SanPhamId.Value > 0)
                {
                    productEntity = await _context.SanPhams.FindAsync(model.SanPhamId.Value);
                    if (productEntity != null)
                    {
                        var mainImg = await _context.HinhAnhSanPhams
                            .Where(h => h.SanPhamId == productEntity.SanPhamId && h.LaAnhChinh)
                            .Select(h => h.DuongDanAnh)
                            .FirstOrDefaultAsync();

                        attachedProduct = new
                        {
                            productEntity.SanPhamId,
                            productEntity.TenSanPham,
                            productEntity.Gia,
                            productEntity.GiaKhuyenMai,
                            HinhAnhChinh = mainImg
                        };
                    }
                }

                // ==============================================================
                // AUTO-REPLY TỰ ĐỘNG CỦA SHOP (Shopee Bot / FAQ Response)
                // ==============================================================
                string replyText = "";
                string lowerText = (customerMessage.NoiDung ?? "").ToLower();

                if (lowerText.Contains("seal") || lowerText.Contains("mới") || lowerText.Contains("chính hãng") || lowerText.Contains("rách") || lowerText.Contains("ố"))
                {
                    replyText = "Dạ 100% truyện tranh và ấn phẩm bên Shop là sách mới nguyên seal màng co từ các NXB chính thức (Kim Đồng, Trẻ, IPM, Amak,...). Khi giao hàng Shop đóng gói kèm bọc bóng khí chống sốc 3 lớp cẩn thận để giữ sách đẹp phẳng phiu đến tay bạn nha! 📚✨";
                }
                else if (lowerText.Contains("còn hàng") || lowerText.Contains("còn k") || lowerText.Contains("hết hàng") || lowerText.Contains("con hang"))
                {
                    replyText = "Dạ sản phẩm bạn đang hỏi hiện tại còn hàng sẵn trong kho của Shop ạ! Bạn có thể đặt hàng ngay để Shop đóng gói và bàn giao sớm cho bên vận chuyển nhé.";
                }
                else if (lowerText.Contains("quà") || lowerText.Contains("bookmark") || lowerText.Contains("postcard") || lowerText.Contains("poster") || lowerText.Contains("đặc biệt") || lowerText.Contains("limited"))
                {
                    replyText = "Dạ các phiên bản đặc biệt / giới hạn đều đi kèm đầy đủ quà tặng chính hãng (Bookmark, Postcard, Obi...) theo đúng tiêu chuẩn niêm phong của NXB bạn nhé!";
                }
                else if (lowerText.Contains("ship") || lowerText.Contains("vận chuyển") || lowerText.Contains("giao") || lowerText.Contains("bao lâu") || lowerText.Contains("khi nào"))
                {
                    replyText = "Dạ Shop sẽ xác nhận đơn và bàn giao cho ĐVVC trong 24 giờ làm việc. Khu vực Hà Nội / TP.HCM thường nhận sau 1-2 ngày, các tỉnh khác từ 2-3 ngày bạn nhé!";
                }
                else if (lowerText.Contains("chào") || lowerText.Contains("hello") || lowerText.Contains("hi") || lowerText.Contains("shop ơi") || lowerText.Contains("ad ơi"))
                {
                    replyText = $"Chào bạn! {shop.TenCuaHang} rất vui được phục vụ bạn trên Bookora. Bạn đang quan tâm đến bộ truyện hay chương trình ưu đãi nào cứ nhắn Shop hỗ trợ ngay nhé!";
                }
                else if (productEntity != null)
                {
                    replyText = $"Dạ chào bạn! Shop đã nhận được câu hỏi về tập truyện \"{productEntity.TenSanPham}\". Tác phẩm này đang có sẵn tại kho và được hỗ trợ đổi trả nếu có lỗi in ấn. Shop sẽ phản hồi chi tiết thêm cho bạn trong ít phút nữa nhé ạ! ✨";
                }
                else
                {
                    replyText = $"Dạ {shop.TenCuaHang} đã nhận được tin nhắn của bạn. Nhân viên tư vấn của Shop sẽ kiểm tra và phản hồi lại cho bạn trong ít phút nữa nhé ạ! ✨";
                }

                // Lưu phản hồi tự động của Shop
                var shopReply = new TinNhanShop
                {
                    NguoiDungId = currentUserId.Value,
                    CuaHangId = model.CuaHangId,
                    NguoiGui = "Shop",
                    NoiDung = replyText,
                    SanPhamId = model.SanPhamId,
                    DaDoc = false,
                    NgayTao = DateTime.Now.AddSeconds(1)
                };

                _context.TinNhanShops.Add(shopReply);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(new
                {
                    CustomerMessage = new
                    {
                        customerMessage.TinNhanId,
                        customerMessage.NguoiDungId,
                        customerMessage.CuaHangId,
                        customerMessage.NguoiGui,
                        customerMessage.NoiDung,
                        customerMessage.SanPhamId,
                        SanPham = attachedProduct,
                        customerMessage.DaDoc,
                        customerMessage.NgayTao
                    },
                    ShopReply = new
                    {
                        shopReply.TinNhanId,
                        shopReply.NguoiDungId,
                        shopReply.CuaHangId,
                        shopReply.NguoiGui,
                        shopReply.NoiDung,
                        shopReply.SanPhamId,
                        SanPham = attachedProduct,
                        shopReply.DaDoc,
                        shopReply.NgayTao
                    }
                }, "Gửi tin nhắn thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 4. POST: api/shop-chat/read/{cuaHangId}
        // Đánh dấu đã đọc các tin nhắn từ Shop
        // ==============================================================
        [HttpPost("read/{cuaHangId:int}")]
        public async Task<IActionResult> MarkAsRead(int cuaHangId, [FromQuery] int? userId)
        {
            try
            {
                var currentUserId = GetCurrentUserId() ?? (userId.HasValue && userId.Value > 0 ? userId.Value : (int?)null);
                if (!currentUserId.HasValue)
                {
                    return Ok(ApiResponse<object>.Ok(new List<object>(), "Chưa có cuộc trò chuyện"));
                }

                var unreadMsgs = await _context.TinNhanShops
                    .Where(m => m.NguoiDungId == currentUserId.Value && m.CuaHangId == cuaHangId && m.NguoiGui == "Shop" && !m.DaDoc)
                    .ToListAsync();

                foreach (var msg in unreadMsgs)
                {
                    msg.DaDoc = true;
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(new { ReadCount = unreadMsgs.Count }, "Đã đánh dấu đọc tin nhắn"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 5. GET: api/shop-chat/shops
        // Danh sách các shop đang hoạt động để chat
        // ==============================================================
        [HttpGet("shops")]
        public async Task<IActionResult> GetActiveShops()
        {
            try
            {
                var shops = await _context.CuaHangs
                    .Where(c => c.TrangThai)
                    .Select(c => new
                    {
                        c.CuaHangId,
                        c.TenCuaHang,
                        Logo = c.Logo ?? "/images/default-shop.png",
                        c.MoTa,
                        c.DiaChi,
                        c.SoDienThoai
                    })
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(shops, "Lấy danh sách shop thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // HELPER: Xác định CuaHangId của Seller đang đăng nhập
        // ==============================================================
        private async Task<int> ResolveSellerShopIdAsync(int? requestedShopId)
        {
            if (requestedShopId.HasValue && requestedShopId.Value > 0)
            {
                var exists = await _context.CuaHangs.AnyAsync(c => c.CuaHangId == requestedShopId.Value);
                if (exists) return requestedShopId.Value;
            }

            var currentUserId = GetCurrentUserId();
            if (currentUserId.HasValue)
            {
                var userShop = await _context.CuaHangs
                    .Where(c => c.NguoiBanId == currentUserId.Value)
                    .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                    .ThenByDescending(c => c.CuaHangId)
                    .Select(c => c.CuaHangId)
                    .FirstOrDefaultAsync();

                if (userShop > 0) return userShop;
            }

            // Fallback về shop đầu tiên
            var firstShopId = await _context.CuaHangs.OrderBy(c => c.CuaHangId).Select(c => c.CuaHangId).FirstOrDefaultAsync();
            return firstShopId > 0 ? firstShopId : 1;
        }

        // ==============================================================
        // 6. GET: api/shop-chat/seller/conversations
        // Danh sách khách hàng đã nhắn tin đến Shop (dành cho Kênh Người Bán)
        // ==============================================================
        [HttpGet("seller/conversations")]
        public async Task<IActionResult> GetSellerConversations([FromQuery] int? shopId)
        {
            try
            {
                var targetShopId = await ResolveSellerShopIdAsync(shopId);

                // Lấy tất cả tin nhắn thuộc gian hàng này
                var allMessages = await _context.TinNhanShops
                    .Where(m => m.CuaHangId == targetShopId)
                    .OrderByDescending(m => m.NgayTao)
                    .ToListAsync();

                var customerIds = allMessages.Select(m => m.NguoiDungId).Distinct().ToList();

                var customers = await _context.NguoiDungs
                    .Where(u => customerIds.Contains(u.NguoiDungId))
                    .ToDictionaryAsync(u => u.NguoiDungId);

                var conversations = new List<object>();

                foreach (var cId in customerIds)
                {
                    if (!customers.TryGetValue(cId, out var cust) || cust == null) continue;
                    var custMsgs = allMessages.Where(m => m.NguoiDungId == cId).ToList();
                    var lastMsg = custMsgs.FirstOrDefault();
                    var unread = custMsgs.Count(m => m.NguoiGui == "Customer" && !m.DaDoc);

                    conversations.Add(new
                    {
                        NguoiDungId = cId,
                        HoTen = cust.HoTen ?? "Khách Hàng",
                        Email = cust.Email ?? "",
                        SoDienThoai = cust.SoDienThoai ?? "",
                        Avatar = cust.AnhDaiDien ?? "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120",
                        LastMessage = lastMsg?.NoiDung ?? "",
                        LastMessageTime = lastMsg?.NgayTao ?? DateTime.Now,
                        LastSender = lastMsg?.NguoiGui ?? "Customer",
                        UnreadCount = unread,
                        IsOnline = true
                    });
                }

                return Ok(ApiResponse<object>.Ok(new
                {
                    ShopId = targetShopId,
                    Conversations = conversations
                }, "Lấy danh sách khách hàng nhắn tin thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 7. GET: api/shop-chat/seller/messages/{nguoiDungId}
        // Xem chi tiết hội thoại 1-1 với một khách hàng (dành cho Shop)
        // ==============================================================
        [HttpGet("seller/messages/{nguoiDungId:int}")]
        public async Task<IActionResult> GetSellerMessages(int nguoiDungId, [FromQuery] int? shopId)
        {
            try
            {
                var targetShopId = await ResolveSellerShopIdAsync(shopId);

                var customer = await _context.NguoiDungs.FindAsync(nguoiDungId);
                var messages = await _context.TinNhanShops
                    .Where(m => m.CuaHangId == targetShopId && m.NguoiDungId == nguoiDungId)
                    .OrderBy(m => m.NgayTao)
                    .ToListAsync();

                // Đánh dấu các tin nhắn chưa đọc của Khách thành Đã đọc
                var unreadFromCustomer = messages.Where(m => m.NguoiGui == "Customer" && !m.DaDoc).ToList();
                if (unreadFromCustomer.Any())
                {
                    foreach (var m in unreadFromCustomer)
                    {
                        m.DaDoc = true;
                    }
                    await _context.SaveChangesAsync();
                }

                // Lấy thông tin các sản phẩm nếu có
                var productIds = messages.Where(m => m.SanPhamId.HasValue).Select(m => m.SanPhamId!.Value).Distinct().ToList();
                var products = await (from p in _context.SanPhams
                                      where productIds.Contains(p.SanPhamId)
                                      select new
                                      {
                                          p.SanPhamId,
                                          p.TenSanPham,
                                          p.Gia,
                                          p.GiaKhuyenMai,
                                          HinhAnhChinh = _context.HinhAnhSanPhams
                                              .Where(h => h.SanPhamId == p.SanPhamId && h.LaAnhChinh)
                                              .Select(h => h.DuongDanAnh)
                                              .FirstOrDefault()
                                      }).ToDictionaryAsync(p => p.SanPhamId);

                var result = messages.Select(m => new
                {
                    m.TinNhanId,
                    m.NguoiDungId,
                    m.CuaHangId,
                    m.NguoiGui,
                    m.NoiDung,
                    m.SanPhamId,
                    SanPham = m.SanPhamId.HasValue && products.ContainsKey(m.SanPhamId.Value) ? products[m.SanPhamId.Value] : null,
                    m.DaDoc,
                    m.NgayTao
                }).ToList();

                return Ok(ApiResponse<object>.Ok(new
                {
                    Customer = new
                    {
                        NguoiDungId = nguoiDungId,
                        HoTen = customer?.HoTen ?? "Khách Hàng",
                        Email = customer?.Email ?? "",
                        SoDienThoai = customer?.SoDienThoai ?? "",
                        Avatar = customer?.AnhDaiDien ?? "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120"
                    },
                    Messages = result
                }, "Lấy lịch sử hội thoại với khách hàng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 8. POST: api/shop-chat/seller/send
        // Shop gửi phản hồi trực tiếp cho khách hàng
        // ==============================================================
        [HttpPost("seller/send")]
        public async Task<IActionResult> SendSellerReply([FromBody] SendSellerReplyDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.NoiDung))
                {
                    return BadRequest(ApiResponse<object>.Fail("Nội dung phản hồi không được để trống"));
                }

                if (model.NguoiDungId <= 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("ID khách hàng không hợp lệ"));
                }

                var targetShopId = await ResolveSellerShopIdAsync(model.ShopId);

                var reply = new TinNhanShop
                {
                    NguoiDungId = model.NguoiDungId,
                    CuaHangId = targetShopId,
                    NguoiGui = "Shop",
                    NoiDung = model.NoiDung.Trim(),
                    SanPhamId = model.SanPhamId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                };

                _context.TinNhanShops.Add(reply);
                await _context.SaveChangesAsync();

                // Lấy thông tin sản phẩm nếu có
                object? attachedProduct = null;
                if (model.SanPhamId.HasValue && model.SanPhamId.Value > 0)
                {
                    var p = await _context.SanPhams.FindAsync(model.SanPhamId.Value);
                    if (p != null)
                    {
                        var mainImg = await _context.HinhAnhSanPhams
                            .Where(h => h.SanPhamId == p.SanPhamId && h.LaAnhChinh)
                            .Select(h => h.DuongDanAnh)
                            .FirstOrDefaultAsync();

                        attachedProduct = new
                        {
                            p.SanPhamId,
                            p.TenSanPham,
                            p.Gia,
                            p.GiaKhuyenMai,
                            HinhAnhChinh = mainImg
                        };
                    }
                }

                return Ok(ApiResponse<object>.Ok(new
                {
                    reply.TinNhanId,
                    reply.NguoiDungId,
                    reply.CuaHangId,
                    reply.NguoiGui,
                    reply.NoiDung,
                    reply.SanPhamId,
                    SanPham = attachedProduct,
                    reply.DaDoc,
                    reply.NgayTao
                }, "Gửi phản hồi thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 9. GET: api/shop-chat/seller/unread-count
        // Đếm số tin nhắn chưa đọc từ khách hàng gửi đến Shop
        // ==============================================================
        [HttpGet("seller/unread-count")]
        public async Task<IActionResult> GetSellerUnreadCount([FromQuery] int? shopId)
        {
            try
            {
                var targetShopId = await ResolveSellerShopIdAsync(shopId);

                var unreadCount = await _context.TinNhanShops
                    .CountAsync(m => m.CuaHangId == targetShopId && m.NguoiGui == "Customer" && !m.DaDoc);

                return Ok(ApiResponse<object>.Ok(new
                {
                    ShopId = targetShopId,
                    UnreadCount = unreadCount
                }, "Lấy số tin nhắn chưa đọc thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class SendShopMessageDto
    {
        public int CuaHangId { get; set; }
        public string? NoiDung { get; set; }
        public int? SanPhamId { get; set; }
        public int? UserId { get; set; }
    }

    public class SendSellerReplyDto
    {
        public int NguoiDungId { get; set; }
        public string NoiDung { get; set; } = string.Empty;
        public int? ShopId { get; set; }
        public int? SanPhamId { get; set; }
    }
}
