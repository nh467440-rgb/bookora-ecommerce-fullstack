using System.Net;
using System.Net.Mail;

namespace Bookora.Api.Services;

public sealed class EmailService(IConfiguration configuration)
{
    public string BaseUrl => (configuration["ClientUrl"] ?? "http://localhost:3000").TrimEnd('/');

    public async Task SendPasswordPinAsync(string email, string pin, CancellationToken cancellationToken)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from))
        {
            throw new InvalidOperationException("Cấu hình SMTP chưa được thiết lập đầy đủ trong appsettings.json.");
        }

        // Kiểm tra nếu đang là thông tin giả lập mẫu
        if (username.Contains("noreply@bookora.vn", StringComparison.OrdinalIgnoreCase) ||
            password.Equals("password", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Cấu hình SMTP đang dùng tài khoản mẫu (noreply@bookora.vn / password). Vui lòng cập nhật thông tin Gmail thật và Mật khẩu ứng dụng (App Password) trong appsettings.json.");
        }

        var expiryTime = DateTime.Now.AddMinutes(15).ToString("HH:mm");
        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 540px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fee2e2; }
                .header { background: linear-gradient(135deg, #ef7a34 0%, #d86621 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: 0.5px; }
                .header p { margin: 6px 0 0; font-size: 13px; opacity: 0.92; }
                .content { padding: 32px 28px; color: #1e293b; line-height: 1.6; }
                .greeting { font-size: 15px; font-weight: 600; color: #0f172a; margin-bottom: 12px; }
                .pin-box { margin: 24px 0; padding: 20px; background: #fffaf5; border: 2px dashed #ef7a34; border-radius: 12px; text-align: center; }
                .pin-label { font-size: 12px; font-weight: 700; color: #ef7a34; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px; }
                .pin-code { font-size: 36px; font-weight: 900; letter-spacing: 10px; color: #133146; font-family: 'Consolas', 'Courier New', monospace; }
                .pin-expiry { font-size: 12px; color: #64748b; margin-top: 8px; }
                .note { background: #f8fafc; border-left: 4px solid #ef7a34; padding: 12px 16px; border-radius: 4px; font-size: 12px; color: #475569; margin: 20px 0; }
                .footer { background: #f1f5f9; padding: 18px 24px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA</h1>
                  <p>Sàn Thương Mại Điện Tử Truyện Tranh Hàng Đầu</p>
                </div>
                <div class="content">
                  <div class="greeting">Xin chào quý khách,</div>
                  <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>{{EMAIL}}</strong> tại hệ thống Bookora.</p>
                  <p>Vui lòng sử dụng mã PIN 6 chữ số dưới đây để xác thực quyền sở hữu và tiến hành đặt lại mật khẩu:</p>
                  
                  <div class="pin-box">
                    <div class="pin-label">MÃ PIN XÁC THỰC CỦA BẠN</div>
                    <div class="pin-code">{{PIN}}</div>
                    <div class="pin-expiry">⏱ Mã có hiệu lực trong <strong>15 phút</strong> (hết hạn lúc {{EXPIRY}})</div>
                  </div>

                  <div class="note">
                    🔒 <strong>Bảo mật:</strong> Tuyệt đối không chia sẻ mã PIN này cho bất kỳ ai. Nhân viên Bookora sẽ không bao giờ yêu cầu bạn cung cấp mã xác thực này. Nếu bạn không yêu cầu đặt lại mật khẩu, xin vui lòng bỏ qua email này.
                  </div>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Mọi quyền được bảo lưu.<br>
                  Email này được gửi tự động từ hệ thống Bookora Security.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{EMAIL}}", WebUtility.HtmlEncode(email))
            .Replace("{{PIN}}", WebUtility.HtmlEncode(pin))
            .Replace("{{EXPIRY}}", expiryTime);

        var fromAddress = new MailAddress(from, "Bookora Security");
        using var message = new MailMessage(fromAddress, new MailAddress(email))
        {
            Subject = $"[{pin}] Mã PIN xác thực đặt lại mật khẩu - Bookora",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendContactReplyAsync(string toEmail, string customerName, int ticketId, string topic, string customerQuestion, string adminReply, CancellationToken cancellationToken)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from))
        {
            return;
        }

        if (username.Contains("noreply@bookora.vn", StringComparison.OrdinalIgnoreCase) ||
            password.Equals("password", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var ticketNumber = $"LH{ticketId:D6}";
        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fed7aa; }
                .header { background: linear-gradient(135deg, #ef7a34 0%, #ea580c 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px; }
                .header p { margin: 6px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 28px 24px; color: #1e293b; line-height: 1.6; font-size: 14px; }
                .badge { display: inline-block; padding: 4px 10px; background: #fff7ed; color: #ea580c; border: 1px solid #ffedd5; border-radius: 6px; font-weight: 700; font-size: 12px; }
                .question-box { margin: 16px 0; padding: 14px 18px; background: #f8fafc; border-left: 4px solid #94a3b8; border-radius: 6px; font-style: italic; color: #475569; }
                .reply-box { margin: 18px 0; padding: 18px 20px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; color: #166534; }
                .reply-title { font-weight: 700; font-size: 13px; color: #15803d; margin-bottom: 8px; text-transform: uppercase; }
                .footer { background: #f1f5f9; padding: 16px 20px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA CSKH</h1>
                  <p>Phản Hồi Thư Liên Hệ #{{TICKET_NUMBER}}</p>
                </div>
                <div class="content">
                  <p>Kính gửi <strong>{{CUSTOMER_NAME}}</strong>,</p>
                  <p>Ban Quản Trị sàn thương mại điện tử truyện tranh <strong>Bookora</strong> đã nhận được yêu cầu của bạn về chủ đề: <span class="badge">{{TOPIC}}</span></p>
                  
                  <div class="question-box">
                    <strong>Nội dung câu hỏi của bạn:</strong><br/>
                    {{QUESTION}}
                  </div>

                  <div class="reply-box">
                    <div class="reply-title">✉️ Câu trả lời từ Ban Biên Tập / Chăm Sóc Khách Hàng:</div>
                    <div style="white-space: pre-line; line-height: 1.7;">{{ADMIN_REPLY}}</div>
                  </div>

                  <p>Nếu bạn còn thắc mắc cần hỗ trợ thêm, bạn có thể gửi phản hồi trực tiếp hoặc liên hệ Hotline: <strong>1900 6868</strong>.</p>
                  <p style="margin-top: 20px;">Trân trọng,<br/><strong>Đội ngũ CSKH Bookora</strong></p>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Mọi quyền được bảo lưu.<br>
                  Email này được gửi tự động đến địa chỉ {{EMAIL}}.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{TICKET_NUMBER}}", ticketNumber)
            .Replace("{{CUSTOMER_NAME}}", WebUtility.HtmlEncode(customerName))
            .Replace("{{TOPIC}}", WebUtility.HtmlEncode(topic))
            .Replace("{{QUESTION}}", WebUtility.HtmlEncode(customerQuestion))
            .Replace("{{ADMIN_REPLY}}", WebUtility.HtmlEncode(adminReply))
            .Replace("{{EMAIL}}", WebUtility.HtmlEncode(toEmail));

        var fromAddress = new MailAddress(from, "Bookora Support");
        using var message = new MailMessage(fromAddress, new MailAddress(toEmail))
        {
            Subject = $"[Bookora CSKH #{ticketNumber}] Phản hồi yêu cầu của bạn: {topic}",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendContactNotificationToAdminAsync(string adminEmail, int ticketId, string customerName, string customerEmail, string? customerPhone, string topic, string? orderCode, string messageContent, CancellationToken cancellationToken)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(adminEmail))
        {
            return;
        }

        var ticketNumber = $"LH{ticketId:D6}";
        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fecdd3; }
                .header { background: linear-gradient(135deg, #e11d48 0%, #be123c 100%); padding: 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 20px; font-weight: 800; }
                .header p { margin: 4px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 28px 24px; color: #1e293b; line-height: 1.6; font-size: 13px; }
                .info-table { width: 100%; border-collapse: collapse; margin: 16px 0; background: #fff1f2; border-radius: 8px; overflow: hidden; }
                .info-table td { padding: 10px 14px; border-bottom: 1px solid #ffe4e6; font-size: 13px; }
                .info-table td:first-child { font-weight: 700; width: 140px; color: #9f1239; }
                .msg-box { margin: 16px 0; padding: 16px; background: #f8fafc; border-left: 4px solid #e11d48; border-radius: 4px; color: #334155; font-style: italic; white-space: pre-line; }
                .footer { background: #f1f5f9; padding: 14px 20px; text-align: center; font-size: 11px; color: #94a3b8; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA ADMIN - YÊU CẦU CSKH MỚI</h1>
                  <p>Phiếu hỗ trợ trực tuyến #{{TICKET_NUMBER}}</p>
                </div>
                <div class="content">
                  <p>Kính gửi <strong>Ban Quản Trị Bookora</strong>,</p>
                  <p>Hệ thống vừa tiếp nhận một phiếu yêu cầu hỗ trợ trực tuyến từ độc giả:</p>
                  
                  <table class="info-table">
                    <tr><td>Họ và tên:</td><td><strong>{{CUSTOMER_NAME}}</strong></td></tr>
                    <tr><td>Email liên hệ:</td><td><a href="mailto:{{CUSTOMER_EMAIL}}">{{CUSTOMER_EMAIL}}</a></td></tr>
                    <tr><td>Số điện thoại:</td><td>{{CUSTOMER_PHONE}}</td></tr>
                    <tr><td>Chủ đề:</td><td><strong>{{TOPIC}}</strong></td></tr>
                    <tr><td>Mã đơn hàng:</td><td>{{ORDER_CODE}}</td></tr>
                    <tr><td>Thời gian gửi:</td><td>{{SENT_TIME}}</td></tr>
                  </table>

                  <p><strong>Nội dung yêu cầu từ độc giả:</strong></p>
                  <div class="msg-box">{{MESSAGE_CONTENT}}</div>

                  <p style="margin-top: 20px;">Vui lòng truy cập trang <strong>Quản Lý Hộp Thư Liên Hệ (Admin)</strong> để kiểm tra và gửi email phản hồi cho độc giả.</p>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Thông báo nội bộ hệ thống CSKH Bookora.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{TICKET_NUMBER}}", ticketNumber)
            .Replace("{{CUSTOMER_NAME}}", WebUtility.HtmlEncode(customerName))
            .Replace("{{CUSTOMER_EMAIL}}", WebUtility.HtmlEncode(customerEmail))
            .Replace("{{CUSTOMER_PHONE}}", WebUtility.HtmlEncode(customerPhone ?? "Không cung cấp"))
            .Replace("{{TOPIC}}", WebUtility.HtmlEncode(topic))
            .Replace("{{ORDER_CODE}}", WebUtility.HtmlEncode(orderCode ?? "Không có"))
            .Replace("{{SENT_TIME}}", DateTime.Now.ToString("HH:mm dd/MM/yyyy"))
            .Replace("{{MESSAGE_CONTENT}}", WebUtility.HtmlEncode(messageContent));

        var fromAddress = new MailAddress(from, "Bookora Notification");
        using var message = new MailMessage(fromAddress, new MailAddress(adminEmail))
        {
            Subject = $"[Bookora Admin #{ticketNumber}] Yêu cầu hỗ trợ mới từ {customerName} ({topic})",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendNewOrderBuyerAsync(
        string buyerEmail,
        string buyerName,
        int orderId,
        string paymentMethod,
        decimal totalAmount,
        decimal shippingFee,
        decimal discount,
        string shippingAddress,
        string shippingPhone,
        List<(string ProductName, int Quantity, decimal Price)> items,
        CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(buyerEmail))
        {
            return;
        }

        var isCod = !paymentMethod.Contains("ChuyenKhoan", StringComparison.OrdinalIgnoreCase) && !paymentMethod.Contains("bank", StringComparison.OrdinalIgnoreCase);
        var paymentTitle = isCod ? "Thanh toán khi nhận hàng (COD)" : "Chuyển khoản Ngân hàng MB Bank / QR";
        var paymentNote = isCod
            ? "Đơn hàng sẽ được Shop chuẩn bị đóng gói và bàn giao bưu tá sớm nhất. Quý khách được quyền đồng kiểm tra hàng trước khi thanh toán cho shipper."
            : "Vui lòng hoàn tất chuyển khoản theo mã đơn hàng #BK" + orderId + ". Sau khi nhận được tiền, Ban Quản Trị sẽ xác nhận và gửi hàng ngay cho quý khách.";

        var rowsHtml = "";
        foreach (var item in items)
        {
            var lineTotal = item.Quantity * item.Price;
            rowsHtml += $"""
                <tr>
                  <td style="padding: 10px 12px; border-bottom: 1px solid #f1f5f9; font-weight: 600; color: #1e293b;">{WebUtility.HtmlEncode(item.ProductName)}</td>
                  <td style="padding: 10px 12px; border-bottom: 1px solid #f1f5f9; text-align: center; color: #475569;">x{item.Quantity}</td>
                  <td style="padding: 10px 12px; border-bottom: 1px solid #f1f5f9; text-align: right; color: #475569;">{item.Price:N0}đ</td>
                  <td style="padding: 10px 12px; border-bottom: 1px solid #f1f5f9; text-align: right; font-weight: 700; color: #0f172a;">{lineTotal:N0}đ</td>
                </tr>
                """;
        }

        var discountRow = discount > 0 ? $"<tr><td>Giảm giá voucher:</td><td style=\"color: #16a34a; font-weight: 600;\">-{discount:N0}đ</td></tr>" : "";

        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fed7aa; }
                .header { background: linear-gradient(135deg, #f97316 0%, #ea580c 100%); padding: 26px 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 22px; font-weight: 800; }
                .header p { margin: 6px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 28px 24px; color: #1e293b; line-height: 1.6; font-size: 13px; }
                .order-table { width: 100%; border-collapse: collapse; margin: 16px 0; }
                .order-table th { background: #f8fafc; padding: 10px 12px; border-bottom: 2px solid #e2e8f0; font-size: 11px; text-transform: uppercase; color: #64748b; text-align: left; }
                .summary-table { width: 100%; margin-top: 14px; border-top: 2px solid #fed7aa; }
                .summary-table td { padding: 6px 12px; text-align: right; font-size: 13px; }
                .notice-box { margin: 20px 0; padding: 16px; border-radius: 6px; font-size: 12.5px; color: #1e293b; }
                .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA - XÁC NHẬN ĐƠN HÀNG</h1>
                  <p>Cảm ơn bạn đã đặt truyện tại Bookora!</p>
                </div>
                <div class="content">
                  <p>Kính gửi <strong>{{BUYER_NAME}}</strong>,</p>
                  <p>Đơn hàng <strong>#BK{{ORDER_ID}}</strong> của bạn đã được hệ thống Bookora tiếp nhận thành công vào lúc {{ORDER_TIME}}.</p>

                  <div style="background: #f8fafc; border-radius: 8px; padding: 12px 16px; margin: 16px 0; border: 1px solid #e2e8f0;">
                    <div style="font-weight: 700; color: #0f172a; margin-bottom: 6px;">📍 Thông tin giao hàng:</div>
                    <div>Người nhận: <strong>{{BUYER_NAME}}</strong> - {{BUYER_PHONE}}</div>
                    <div>Địa chỉ: {{SHIPPING_ADDRESS}}</div>
                    <div style="margin-top: 4px;">Phương thức thanh toán: <strong>{{PAYMENT_TITLE}}</strong></div>
                  </div>

                  <table class="order-table">
                    <thead>
                      <tr>
                        <th>Tên tác phẩm</th>
                        <th style="text-align: center;">SL</th>
                        <th style="text-align: right;">Đơn giá</th>
                        <th style="text-align: right;">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody>
                      {{ROWS_HTML}}
                    </tbody>
                  </table>

                  <table class="summary-table">
                    <tr><td style="width: 70%;">Phí vận chuyển:</td><td style="font-weight: 600;">{{SHIPPING_FEE}}</td></tr>
                    {{DISCOUNT_ROW}}
                    <tr><td style="font-size: 15px; font-weight: 700; color: #ea580c;">TỔNG THANH TOÁN:</td><td style="font-size: 16px; font-weight: 900; color: #ea580c;">{{TOTAL_AMOUNT}}</td></tr>
                  </table>

                  <div class="notice-box" style="background: {{NOTICE_BG}}; border-left: 4px solid {{NOTICE_BORDER}};">
                    💡 <strong>Lưu ý quan trọng:</strong><br/>
                    {{PAYMENT_NOTE}}
                  </div>

                  <p>Bạn có thể theo dõi tiến trình đơn hàng tại trang <a href="{{CLIENT_URL}}/orders" style="color: #ea580c; font-weight: 600;">Đơn Hàng Của Tôi</a>.</p>
                  <p style="margin-top: 18px;">Trân trọng cảm ơn,<br/><strong>Đội ngũ Bookora</strong></p>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Hotline hỗ trợ: 1900 6868 - Email: support@bookora.vn
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{BUYER_NAME}}", WebUtility.HtmlEncode(buyerName))
            .Replace("{{BUYER_PHONE}}", WebUtility.HtmlEncode(shippingPhone))
            .Replace("{{ORDER_ID}}", orderId.ToString())
            .Replace("{{ORDER_TIME}}", DateTime.Now.ToString("HH:mm dd/MM/yyyy"))
            .Replace("{{SHIPPING_ADDRESS}}", WebUtility.HtmlEncode(shippingAddress))
            .Replace("{{PAYMENT_TITLE}}", paymentTitle)
            .Replace("{{ROWS_HTML}}", rowsHtml)
            .Replace("{{SHIPPING_FEE}}", $"{shippingFee:N0}đ")
            .Replace("{{DISCOUNT_ROW}}", discountRow)
            .Replace("{{TOTAL_AMOUNT}}", $"{totalAmount:N0}đ")
            .Replace("{{NOTICE_BG}}", isCod ? "#fefce8" : "#eff6ff")
            .Replace("{{NOTICE_BORDER}}", isCod ? "#eab308" : "#3b82f6")
            .Replace("{{PAYMENT_NOTE}}", paymentNote)
            .Replace("{{CLIENT_URL}}", BaseUrl);

        var fromAddress = new MailAddress(from, "Bookora Order");
        using var message = new MailMessage(fromAddress, new MailAddress(buyerEmail))
        {
            Subject = $"[Bookora] Xác nhận đặt hàng thành công đơn #BK{orderId} ({totalAmount:N0}đ)",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendNewOrderSellerAsync(
        string sellerEmail,
        string shopName,
        int orderId,
        string buyerName,
        string buyerPhone,
        string buyerAddress,
        decimal totalAmount,
        List<(string ProductName, int Quantity, decimal Price)> items,
        CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(sellerEmail))
        {
            return;
        }

        var itemsSummary = string.Join("<br/>", items.Select(i => $"• <strong>{WebUtility.HtmlEncode(i.ProductName)}</strong> (x{i.Quantity}) - {i.Price:N0}đ"));

        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fed7aa; }
                .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 26px 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 20px; font-weight: 800; }
                .header p { margin: 4px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 28px 24px; color: #1e293b; line-height: 1.6; font-size: 13px; }
                .info-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 14px 16px; margin: 16px 0; }
                .footer { background: #f1f5f9; padding: 14px 20px; text-align: center; font-size: 11px; color: #94a3b8; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>KÊNH NGƯỜI BÁN BOOKORA</h1>
                  <p>Bạn có đơn hàng COD mới #BK{{ORDER_ID}}</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{SHOP_NAME}}</strong>,</p>
                  <p>Gian hàng của bạn vừa có đơn đặt hàng COD mới từ khách hàng <strong>{{BUYER_NAME}}</strong>:</p>

                  <div class="info-box">
                    <div style="font-weight: 700; color: #15803d; margin-bottom: 8px;">📦 Chi tiết đơn hàng #BK{{ORDER_ID}}:</div>
                    <div>Khách hàng: <strong>{{BUYER_NAME}}</strong> ({{BUYER_PHONE}})</div>
                    <div>Địa chỉ giao: {{BUYER_ADDRESS}}</div>
                    <div>Phương thức: <strong>Thu hộ tiền mặt khi nhận hàng (COD)</strong></div>
                    <div style="font-size: 15px; font-weight: 800; color: #047857; margin-top: 6px;">Tổng tiền thu hộ (COD): {{TOTAL_AMOUNT}}</div>
                  </div>

                  <div style="background: #f8fafc; border-radius: 8px; padding: 12px 16px; margin: 16px 0; border: 1px solid #e2e8f0;">
                    <div style="font-weight: 700; color: #334155; margin-bottom: 6px;">Tác phẩm cần đóng gói:</div>
                    <div style="line-height: 1.8;">{{ITEMS_SUMMARY}}</div>
                  </div>

                  <p><strong>Hành động cần làm:</strong> Vui lòng truy cập <strong>Kênh Người Bán &gt; Quản Lý Đơn Hàng</strong> để xác nhận đơn, in vận đơn và đóng gói truyện sẵn sàng bàn giao cho bưu tá.</p>
                </div>
                <div class="footer">
                  © 2026 Bookora Seller Center. Thông báo tự động từ hệ thống gian hàng Bookora.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{ORDER_ID}}", orderId.ToString())
            .Replace("{{SHOP_NAME}}", WebUtility.HtmlEncode(shopName))
            .Replace("{{BUYER_NAME}}", WebUtility.HtmlEncode(buyerName))
            .Replace("{{BUYER_PHONE}}", WebUtility.HtmlEncode(buyerPhone))
            .Replace("{{BUYER_ADDRESS}}", WebUtility.HtmlEncode(buyerAddress))
            .Replace("{{TOTAL_AMOUNT}}", $"{totalAmount:N0}đ")
            .Replace("{{ITEMS_SUMMARY}}", itemsSummary);

        var fromAddress = new MailAddress(from, "Bookora Seller Center");
        using var message = new MailMessage(fromAddress, new MailAddress(sellerEmail))
        {
            Subject = $"[Bookora Seller] Đơn hàng COD mới #BK{orderId} - Khách {buyerName} ({totalAmount:N0}đ)",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendNewOrderAdminTransferAsync(
        string adminEmail,
        int orderId,
        string buyerName,
        string buyerPhone,
        string shopName,
        decimal totalAmount,
        CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(adminEmail))
        {
            return;
        }

        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #bfdbfe; }
                .header { background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); padding: 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 20px; font-weight: 800; }
                .header p { margin: 4px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 28px 24px; color: #1e293b; line-height: 1.6; font-size: 13px; }
                .alert-box { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 14px 16px; margin: 16px 0; }
                .footer { background: #f1f5f9; padding: 14px 20px; text-align: center; font-size: 11px; color: #94a3b8; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA ADMIN - ĐƠN CHUYỂN KHOẢN MB BANK</h1>
                  <p>Yêu cầu đối soát & xác nhận tiền về</p>
                </div>
                <div class="content">
                  <p>Kính gửi <strong>Ban Quản Trị Bookora</strong>,</p>
                  <p>Khách hàng vừa đặt đơn hàng thanh toán qua hình thức <strong>Chuyển khoản Ngân hàng MB Bank / QR</strong>:</p>

                  <div class="alert-box">
                    <div style="font-weight: 700; color: #1d4ed8; margin-bottom: 8px;">💳 Thông tin đơn hàng cần đối soát:</div>
                    <div>Mã đơn hàng: <strong>#BK{{ORDER_ID}}</strong></div>
                    <div>Khách đặt: <strong>{{BUYER_NAME}}</strong> ({{BUYER_PHONE}})</div>
                    <div>Gian hàng thụ hưởng: <strong>{{SHOP_NAME}}</strong></div>
                    <div>Nội dung chuyển khoản chuẩn: <strong style="font-family: monospace; color: #dc2626;">BOOKORA DH{{ORDER_ID}}</strong></div>
                    <div style="font-size: 16px; font-weight: 900; color: #1e40af; margin-top: 8px;">Số tiền chuyển: {{TOTAL_AMOUNT}}</div>
                  </div>

                  <p><strong>Hành động của Admin:</strong></p>
                  <p>Vui lòng kiểm tra sao kê App MB Bank (hoặc cổng ngân hàng). Sau khi tiền đã vào tài khoản Sàn, vui lòng truy cập <strong>Admin &gt; Quản Lý Đơn Hàng</strong> và bấm <strong>"Xác nhận tiền về"</strong> để thông báo cho Shop gửi hàng cho độc giả.</p>
                </div>
                <div class="footer">
                  © 2026 Bookora Finance & Operations.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{ORDER_ID}}", orderId.ToString())
            .Replace("{{BUYER_NAME}}", WebUtility.HtmlEncode(buyerName))
            .Replace("{{BUYER_PHONE}}", WebUtility.HtmlEncode(buyerPhone))
            .Replace("{{SHOP_NAME}}", WebUtility.HtmlEncode(shopName))
            .Replace("{{TOTAL_AMOUNT}}", $"{totalAmount:N0}đ");

        var fromAddress = new MailAddress(from, "Bookora Admin Finance");
        using var message = new MailMessage(fromAddress, new MailAddress(adminEmail))
        {
            Subject = $"[Bookora Admin] Yêu cầu xác nhận Chuyển khoản Đơn #BK{orderId} ({totalAmount:N0}đ - {buyerName})",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendReturnApprovedCustomerAsync(
        string customerEmail,
        string customerName,
        int orderId,
        string productName,
        decimal totalRefund,
        string shopName,
        string shopPhone,
        string shopAddress,
        string? adminDecision,
        CancellationToken cancellationToken)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from))
        {
            return;
        }

        if (username.Contains("noreply@bookora.vn", StringComparison.OrdinalIgnoreCase) ||
            password.Equals("password", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fed7aa; }
                .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 22px; font-weight: 800; }
                .header p { margin: 6px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 28px 24px; color: #1e293b; line-height: 1.6; font-size: 14px; }
                .refund-badge { background: #ecfdf5; border: 2px solid #a7f3d0; border-radius: 12px; padding: 16px; text-align: center; margin: 18px 0; }
                .refund-amount { font-size: 26px; font-weight: 900; color: #047857; }
                .shop-card { background: #fff7ed; border: 1px solid #ffedd5; border-radius: 12px; padding: 18px; margin: 18px 0; }
                .shop-title { font-weight: 800; color: #c2410c; margin-bottom: 8px; font-size: 15px; }
                .rule-box { background: #f1f5f9; border-left: 4px solid #ef7a34; padding: 12px 16px; border-radius: 6px; font-size: 13px; margin: 18px 0; }
                .footer { background: #f8fafc; padding: 16px 20px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA - CHẤP THUẬN ĐỔI TRẢ & HOÀN TIỀN</h1>
                  <p>Thông báo kết quả xử lý yêu cầu đổi trả đơn hàng #{{ORDER_ID}}</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{CUSTOMER_NAME}}</strong>,</p>
                  <p>Yêu cầu đổi trả tác phẩm <strong>{{PRODUCT_NAME}}</strong> thuộc đơn hàng <strong>#BK{{ORDER_ID}}</strong> của bạn đã được Ban Quản Trị Bookora xem xét và <strong>CHẤP THUẬN HOÀN TIỀN 100%</strong>.</p>
                  
                  <div class="refund-badge">
                    <div style="font-size: 12px; font-weight: 700; color: #065f46; text-transform: uppercase;">Tổng số tiền được hoàn trả (Full 100% gồm cả phí vận chuyển ban đầu):</div>
                    <div class="refund-amount">{{TOTAL_REFUND}}</div>
                    <div style="font-size: 12px; color: #047857; margin-top: 4px;">Tiền sẽ được tự động hoàn lại theo phương thức thanh toán ban đầu của quý khách.</div>
                  </div>

                  <div class="shop-card">
                    <div class="shop-title">📦 THÔNG TIN SHOP ĐỂ QUÝ KHÁCH GỬI TRẢ HÀNG:</div>
                    <div>• <strong>Tên gian hàng:</strong> {{SHOP_NAME}}</div>
                    <div>• <strong>Hotline hỗ trợ:</strong> {{SHOP_PHONE}}</div>
                    <div>• <strong>Địa chỉ nhận hàng hoàn:</strong> {{SHOP_ADDRESS}}</div>
                  </div>

                  <div class="rule-box">
                    🚚 <strong>Lưu ý về cước phí gửi trả hàng:</strong><br/>
                    Toàn bộ phí vận chuyển gửi trả hàng về kho do <strong>Shop chi trả 100%</strong> cho nhân viên giao hàng (shipper) khi nhận lại bưu kiện. Quý khách <strong>không phải thanh toán bất kỳ khoản phí nào</strong> khi gửi trả sách.
                  </div>

                  <p><strong>Căn cứ phán quyết từ Ban Quản Trị:</strong></p>
                  <p style="font-style: italic; color: #475569; background: #fafafa; padding: 10px 14px; border-radius: 8px;">{{ADMIN_DECISION}}</p>

                  <p>Cảm ơn quý khách đã tin tưởng và đồng hành cùng Bookora!</p>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Mọi quyền được bảo lưu.<br/>
                  Email này được gửi tự động từ Trung Tâm Trọng Tài & CSKH Bookora.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{ORDER_ID}}", orderId.ToString())
            .Replace("{{CUSTOMER_NAME}}", WebUtility.HtmlEncode(customerName))
            .Replace("{{PRODUCT_NAME}}", WebUtility.HtmlEncode(productName))
            .Replace("{{TOTAL_REFUND}}", $"{totalRefund:N0}đ")
            .Replace("{{SHOP_NAME}}", WebUtility.HtmlEncode(shopName))
            .Replace("{{SHOP_PHONE}}", WebUtility.HtmlEncode(shopPhone))
            .Replace("{{SHOP_ADDRESS}}", WebUtility.HtmlEncode(shopAddress))
            .Replace("{{ADMIN_DECISION}}", WebUtility.HtmlEncode(adminDecision ?? "Đồng ý chấp thuận đổi trả hoàn tiền cho khách hàng."));

        var fromAddress = new MailAddress(from, "Bookora CSKH");
        using var message = new MailMessage(fromAddress, new MailAddress(customerEmail))
        {
            Subject = $"[Bookora] Chấp thuận Đổi trả & Hoàn 100% Đơn #{orderId} - Hướng dẫn gửi trả sách",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendShopApprovedEmailAsync(
        string sellerEmail,
        string sellerName,
        string shopName,
        string? shopPhone,
        string? shopAddress,
        CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(sellerEmail))
        {
            return;
        }

        if (username.Contains("noreply@bookora.vn", StringComparison.OrdinalIgnoreCase) ||
            password.Equals("password", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #bbf7d0; }
                .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px; }
                .header p { margin: 6px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 32px 28px; color: #1e293b; line-height: 1.6; font-size: 14px; }
                .success-badge { background: #f0fdf4; border: 2px dashed #22c55e; border-radius: 12px; padding: 18px 20px; margin: 20px 0; text-align: center; }
                .success-title { font-size: 15px; font-weight: 800; color: #15803d; text-transform: uppercase; margin-bottom: 6px; }
                .shop-name-highlight { font-size: 22px; font-weight: 900; color: #047857; }
                .info-card { background: #f8fafc; border-radius: 10px; padding: 16px 20px; margin: 20px 0; border: 1px solid #e2e8f0; }
                .action-wrap { text-align: center; margin: 26px 0 20px; }
                .btn-cta { display: inline-block; background: linear-gradient(135deg, #ef7a34 0%, #ea580c 100%); color: #ffffff !important; font-weight: 700; font-size: 14px; padding: 14px 32px; border-radius: 10px; text-decoration: none; box-shadow: 0 4px 14px rgba(239, 122, 52, 0.35); }
                .steps-box { background: #fffaf5; border: 1px solid #fed7aa; border-radius: 8px; padding: 16px 20px; margin: 20px 0; }
                .steps-title { font-weight: 700; color: #c2410c; margin-bottom: 8px; font-size: 13px; text-transform: uppercase; }
                .steps-list { margin: 0; padding-left: 20px; color: #475569; font-size: 13px; line-height: 1.7; }
                .footer { background: #f1f5f9; padding: 18px 24px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA SELLER CENTER</h1>
                  <p>Hệ Thống Quản Lý Gian Hàng Trực Tuyến Bookora</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{SELLER_NAME}}</strong>,</p>
                  <p>Ban Quản Trị sàn thương mại điện tử <strong>Bookora</strong> trân trọng thông báo: Hồ sơ đăng ký mở gian hàng của bạn đã được <strong>XÉT DUYỆT VÀ KÍCH HOẠT THÀNH CÔNG</strong>!</p>
                  
                  <div class="success-badge">
                    <div class="success-title">🎉 GIAN HÀNG ĐÃ ĐƯỢC DUYỆT CHÍNH THỨC</div>
                    <div class="shop-name-highlight">🏪 {{SHOP_NAME}}</div>
                    <div style="font-size: 12px; color: #16a34a; margin-top: 6px;">Trạng thái: <strong>Đang hoạt động (Active)</strong> • Quyền hạn: <strong>Người Bán (Seller)</strong></div>
                  </div>

                  <div class="info-card">
                    <div style="font-weight: 700; color: #0f172a; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
                      📋 Thông tin hồ sơ gian hàng:
                    </div>
                    <div style="line-height: 1.8;">
                      <div>• <strong>Tên gian hàng:</strong> {{SHOP_NAME}}</div>
                      <div>• <strong>Chủ gian hàng:</strong> {{SELLER_NAME}}</div>
                      <div>• <strong>Email nhận thông báo:</strong> <a href="mailto:{{SELLER_EMAIL}}" style="color: #ea580c;">{{SELLER_EMAIL}}</a></div>
                      <div>• <strong>Hotline liên hệ:</strong> {{SHOP_PHONE}}</div>
                      <div>• <strong>Địa chỉ kho lấy hàng:</strong> {{SHOP_ADDRESS}}</div>
                      <div>• <strong>Thời điểm phê duyệt:</strong> {{APPROVED_TIME}}</div>
                    </div>
                  </div>

                  <div class="steps-box">
                    <div class="steps-title">🚀 Hướng dẫn bắt đầu bán truyện trên Bookora:</div>
                    <ol class="steps-list">
                      <li>Đăng nhập tài khoản trên Bookora và truy cập vào <strong>Kênh Người Bán (Seller Center)</strong>.</li>
                      <li>Đăng tải các tác phẩm / bộ truyện, cập nhật giá bán, số lượng tồn kho và thông tin phát hành.</li>
                      <li>Theo dõi đơn đặt hàng mới từ độc giả, tiến hành xác nhận và đóng gói giao bưu tá.</li>
                    </ol>
                  </div>

                  <div class="action-wrap">
                    <a href="{{CLIENT_URL}}/seller" class="btn-cta" target="_blank">
                      Truy Cập Kênh Người Bán Ngay &rarr;
                    </a>
                  </div>

                  <p style="font-size: 12px; color: #64748b; margin-top: 24px;">
                    Nếu bạn có bất kỳ câu hỏi nào trong quá trình bán hàng, vui lòng liên hệ Ban Quản Trị qua Hotline Đối tác: <strong>1900 6868</strong> hoặc email: <a href="mailto:support@bookora.vn" style="color: #ea580c;">support@bookora.vn</a>.
                  </p>
                  <p style="margin-top: 16px;">Chúc gian hàng kinh doanh hồng phát và gặt hái nhiều thành công cùng Bookora!<br/><strong>Ban Quản Trị Sàn Bookora</strong></p>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Mọi quyền được bảo lưu.<br/>
                  Email này được gửi tự động đến địa chỉ {{SELLER_EMAIL}} khi hồ sơ gian hàng được phê duyệt thành công.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{SELLER_NAME}}", WebUtility.HtmlEncode(sellerName))
            .Replace("{{SHOP_NAME}}", WebUtility.HtmlEncode(shopName))
            .Replace("{{SELLER_EMAIL}}", WebUtility.HtmlEncode(sellerEmail))
            .Replace("{{SHOP_PHONE}}", WebUtility.HtmlEncode(shopPhone ?? "Chưa cập nhật"))
            .Replace("{{SHOP_ADDRESS}}", WebUtility.HtmlEncode(shopAddress ?? "Chưa cập nhật"))
            .Replace("{{CLIENT_URL}}", BaseUrl)
            .Replace("{{APPROVED_TIME}}", DateTime.Now.ToString("HH:mm dd/MM/yyyy"));

        var fromAddress = new MailAddress(from, "Bookora Seller Center");
        using var message = new MailMessage(fromAddress, new MailAddress(sellerEmail))
        {
            Subject = $"[Bookora] Chúc mừng! Hồ sơ mở gian hàng \"{shopName}\" đã được phê duyệt thành công",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendShopRegistrationReceivedEmailAsync(
        string sellerEmail,
        string sellerName,
        string shopName,
        string? shopPhone,
        string? shopAddress,
        CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(sellerEmail))
        {
            return;
        }

        if (username.Contains("noreply@bookora.vn", StringComparison.OrdinalIgnoreCase) ||
            password.Equals("password", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fed7aa; }
                .header { background: linear-gradient(135deg, #ef7a34 0%, #ea580c 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px; }
                .header p { margin: 6px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 32px 28px; color: #1e293b; line-height: 1.6; font-size: 14px; }
                .pending-badge { background: #fffaf5; border: 2px dashed #f97316; border-radius: 12px; padding: 18px 20px; margin: 20px 0; text-align: center; }
                .pending-title { font-size: 15px; font-weight: 800; color: #ea580c; text-transform: uppercase; margin-bottom: 6px; }
                .shop-name-highlight { font-size: 22px; font-weight: 900; color: #c2410c; }
                .info-card { background: #f8fafc; border-radius: 10px; padding: 16px 20px; margin: 20px 0; border: 1px solid #e2e8f0; }
                .note-box { background: #eff6ff; border-left: 4px solid #3b82f6; padding: 14px 18px; border-radius: 6px; font-size: 13px; color: #1e40af; margin: 20px 0; line-height: 1.6; }
                .footer { background: #f1f5f9; padding: 18px 24px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA SELLER REGISTRATION</h1>
                  <p>Xác Nhận Hồ Sơ Đăng Ký Mở Gian Hàng Mới</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{SELLER_NAME}}</strong>,</p>
                  <p>Hệ thống Bookora đã tiếp nhận hồ sơ đăng ký mở gian hàng mới của bạn và đã chuyển đến <strong>Ban Quản Trị sàn Bookora</strong> để kiểm duyệt thông tin.</p>
                  
                  <div class="pending-badge">
                    <div class="pending-title">⏳ HỒ SƠ ĐANG CHỜ ADMIN XÉT DUYỆT</div>
                    <div class="shop-name-highlight">🏪 {{SHOP_NAME}}</div>
                    <div style="font-size: 12px; color: #d97706; margin-top: 6px;">Trạng thái: <strong>Chờ xét duyệt</strong> • Thời gian gửi: <strong>{{SENT_TIME}}</strong></div>
                  </div>

                  <div class="info-card">
                    <div style="font-weight: 700; color: #0f172a; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
                      📋 Chi tiết hồ sơ đã đăng ký:
                    </div>
                    <div style="line-height: 1.8;">
                      <div>• <strong>Tên gian hàng:</strong> {{SHOP_NAME}}</div>
                      <div>• <strong>Chủ tài khoản:</strong> {{SELLER_NAME}}</div>
                      <div>• <strong>Email đăng ký:</strong> <a href="mailto:{{SELLER_EMAIL}}" style="color: #ea580c;">{{SELLER_EMAIL}}</a></div>
                      <div>• <strong>Số điện thoại liên hệ:</strong> {{SHOP_PHONE}}</div>
                      <div>• <strong>Địa chỉ kho lấy hàng:</strong> {{SHOP_ADDRESS}}</div>
                    </div>
                  </div>

                  <div class="note-box">
                    ⏱ <strong>Thời gian xử lý:</strong><br/>
                    Ban Quản Trị Bookora sẽ tiến hành đối soát thông tin gian hàng và địa chỉ kho gửi hàng trong vòng <strong>24 giờ làm việc</strong>. Ngay khi được duyệt thành công, hệ thống sẽ tự động gửi email chúc mừng và kích hoạt quyền Người Bán (Seller) cho tài khoản của bạn.
                  </div>

                  <p style="margin-top: 20px;">Trân trọng cảm ơn bạn đã lựa chọn đồng hành cùng Bookora!<br/><strong>Ban Quản Trị Bookora</strong></p>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Hotline hỗ trợ: 1900 6868 - Email: support@bookora.vn<br/>
                  Email này được gửi tự động xác nhận tiếp nhận hồ sơ đăng ký Shop.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{SELLER_NAME}}", WebUtility.HtmlEncode(sellerName))
            .Replace("{{SHOP_NAME}}", WebUtility.HtmlEncode(shopName))
            .Replace("{{SELLER_EMAIL}}", WebUtility.HtmlEncode(sellerEmail))
            .Replace("{{SHOP_PHONE}}", WebUtility.HtmlEncode(shopPhone ?? "Chưa cập nhật"))
            .Replace("{{SHOP_ADDRESS}}", WebUtility.HtmlEncode(shopAddress ?? "Chưa cập nhật"))
            .Replace("{{SENT_TIME}}", DateTime.Now.ToString("HH:mm dd/MM/yyyy"));

        var fromAddress = new MailAddress(from, "Bookora Seller Center");
        using var message = new MailMessage(fromAddress, new MailAddress(sellerEmail))
        {
            Subject = $"[Bookora] Đã tiếp nhận hồ sơ đăng ký gian hàng \"{shopName}\" (Chờ Admin duyệt)",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendShopRejectedEmailAsync(
        string sellerEmail,
        string sellerName,
        string shopName,
        string reason,
        CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(sellerEmail))
        {
            return;
        }

        if (username.Contains("noreply@bookora.vn", StringComparison.OrdinalIgnoreCase) ||
            password.Equals("password", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fecdd3; }
                .header { background: linear-gradient(135deg, #e11d48 0%, #be123c 100%); padding: 26px 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 21px; font-weight: 800; letter-spacing: 0.5px; }
                .header p { margin: 6px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 30px 28px; color: #1e293b; line-height: 1.6; font-size: 14px; }
                .reason-box { background: #fff1f2; border: 1px solid #fecdd3; border-left: 4px solid #e11d48; border-radius: 8px; padding: 16px 20px; margin: 20px 0; }
                .reason-title { font-size: 13px; font-weight: 700; color: #9f1239; text-transform: uppercase; margin-bottom: 6px; }
                .reason-text { font-size: 14px; color: #881337; font-weight: 600; white-space: pre-line; }
                .guide-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px 20px; margin: 20px 0; font-size: 13px; color: #475569; }
                .footer { background: #f1f5f9; padding: 16px 20px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA SELLER CENTER</h1>
                  <p>Thông Báo Kết Quả Xét Duyệt Hồ Sơ Mở Gian Hàng</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{SELLER_NAME}}</strong>,</p>
                  <p>Ban Quản Trị sàn thương mại điện tử <strong>Bookora</strong> đã tiến hành kiểm tra hồ sơ đăng ký mở gian hàng <strong>{{SHOP_NAME}}</strong> của bạn.</p>
                  <p>Rất tiếc, hồ sơ hiện tại <strong>chưa đủ điều kiện phê duyệt</strong> theo tiêu chuẩn sàn:</p>

                  <div class="reason-box">
                    <div class="reason-title">⚠️ Lý do chưa được phê duyệt:</div>
                    <div class="reason-text">{{REASON}}</div>
                  </div>

                  <div class="guide-box">
                    <strong>💡 Hướng dẫn gửi lại hồ sơ:</strong><br/>
                    Bạn vui lòng đăng nhập vào tài khoản Bookora, vào mục <strong>Kênh Người Bán &gt; Đăng Ký Gian Hàng</strong> để chỉnh sửa và bổ sung thông tin chính xác theo phản hồi phía trên, sau đó bấm <strong>"Gửi lại hồ sơ"</strong> để Ban Quản Trị xem xét lại.
                  </div>

                  <p>Nếu bạn cần giải đáp thêm, vui lòng liên hệ Hotline: <strong>1900 6868</strong> hoặc email: <a href="mailto:support@bookora.vn" style="color: #ea580c;">support@bookora.vn</a>.</p>
                  <p style="margin-top: 18px;">Trân trọng,<br/><strong>Ban Quản Trị Bookora</strong></p>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Mọi quyền được bảo lưu.<br/>
                  Email này được gửi tự động đến địa chỉ {{SELLER_EMAIL}}.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{SELLER_NAME}}", WebUtility.HtmlEncode(sellerName))
            .Replace("{{SHOP_NAME}}", WebUtility.HtmlEncode(shopName))
            .Replace("{{SELLER_EMAIL}}", WebUtility.HtmlEncode(sellerEmail))
            .Replace("{{REASON}}", WebUtility.HtmlEncode(reason));

        var fromAddress = new MailAddress(from, "Bookora Seller Center");
        using var message = new MailMessage(fromAddress, new MailAddress(sellerEmail))
        {
            Subject = $"[Bookora] Thông báo kết quả duyệt hồ sơ gian hàng \"{shopName}\"",
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendWelcomeRegistrationEmailAsync(
        string email,
        string fullName,
        string? phone,
        string registrationMethod,
        CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username)
            || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(email))
        {
            return;
        }

        if (username.Contains("noreply@bookora.vn", StringComparison.OrdinalIgnoreCase) ||
            password.Equals("password", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var isGoogle = registrationMethod.Contains("Google", StringComparison.OrdinalIgnoreCase);
        var subject = isGoogle
            ? $"[Bookora] Chúc mừng {fullName} đã đăng ký tài khoản thành công qua Google!"
            : $"[Bookora] Chúc mừng {fullName} đã đăng ký tài khoản thành công!";

        var htmlBody = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }
                .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fed7aa; }
                .header { background: linear-gradient(135deg, #ef7a34 0%, #ea580c 100%); padding: 30px 24px; text-align: center; color: #ffffff; }
                .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: 0.5px; }
                .header p { margin: 6px 0 0; font-size: 13px; opacity: 0.95; }
                .content { padding: 32px 28px; color: #1e293b; line-height: 1.6; font-size: 14px; }
                .welcome-badge { background: #fffaf5; border: 2px dashed #f97316; border-radius: 12px; padding: 18px 20px; margin: 20px 0; text-align: center; }
                .welcome-title { font-size: 14px; font-weight: 800; color: #c2410c; text-transform: uppercase; margin-bottom: 6px; }
                .user-name-highlight { font-size: 22px; font-weight: 900; color: #133146; }
                .info-card { background: #f8fafc; border-radius: 10px; padding: 18px 20px; margin: 20px 0; border: 1px solid #e2e8f0; }
                .features-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 18px 20px; margin: 20px 0; }
                .features-title { font-weight: 800; color: #15803d; margin-bottom: 10px; font-size: 13px; text-transform: uppercase; }
                .features-list { margin: 0; padding-left: 20px; color: #334155; font-size: 13px; line-height: 1.8; }
                .action-wrap { text-align: center; margin: 28px 0 20px; }
                .btn-cta { display: inline-block; background: linear-gradient(135deg, #ef7a34 0%, #ea580c 100%); color: #ffffff !important; font-weight: 700; font-size: 14px; padding: 14px 36px; border-radius: 10px; text-decoration: none; box-shadow: 0 4px 14px rgba(239, 122, 52, 0.35); }
                .security-note { background: #f8fafc; border-left: 4px solid #ef7a34; padding: 12px 16px; border-radius: 4px; font-size: 12.5px; color: #475569; margin: 22px 0; line-height: 1.6; }
                .footer { background: #f1f5f9; padding: 18px 24px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>BOOKORA</h1>
                  <p>Sàn Thương Mại Điện Tử & Đọc Truyện Tranh Bản Quyền Hàng Đầu</p>
                </div>
                <div class="content">
                  <p>Kính gửi <strong>{{FULL_NAME}}</strong>,</p>
                  <p>Chào mừng bạn đã chính thức gia nhập cộng đồng độc giả và nhà sưu tầm truyện tranh tại <strong>Bookora</strong>! Tài khoản của bạn đã được đăng ký và kích hoạt thành công.</p>
                  
                  <div class="welcome-badge">
                    <div class="welcome-title">🎉 ĐĂNG KÝ TÀI KHOẢN THÀNH CÔNG</div>
                    <div class="user-name-highlight">{{FULL_NAME}}</div>
                    <div style="font-size: 12px; color: #16a34a; margin-top: 6px; font-weight: 600;">Trạng thái: 🟢 Đã kích hoạt • Vai trò: Độc giả (Khách hàng)</div>
                  </div>

                  <div class="info-card">
                    <div style="font-weight: 700; color: #0f172a; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
                      📋 Thông tin tài khoản của bạn:
                    </div>
                    <div style="line-height: 1.8;">
                      <div>• <strong>Họ và tên:</strong> {{FULL_NAME}}</div>
                      <div>• <strong>Email đăng nhập:</strong> <a href="mailto:{{EMAIL}}" style="color: #ea580c; font-weight: 600;">{{EMAIL}}</a></div>
                      <div>• <strong>Số điện thoại:</strong> {{PHONE}}</div>
                      <div>• <strong>Phương thức đăng ký:</strong> {{REG_METHOD}}</div>
                      <div>• <strong>Thời gian tạo tài khoản:</strong> {{REG_TIME}}</div>
                    </div>
                  </div>

                  <div class="features-box">
                    <div class="features-title">✨ Bạn có thể làm gì trên Bookora:</div>
                    <ul class="features-list">
                      <li><strong>Mua sắm manga & comic:</strong> Khám phá hàng ngàn bộ truyện tranh bản quyền, sách sưu tầm từ các NXB lớn và các Shop uy tín.</li>
                      <li><strong>Chat 1-1 trực tiếp với Shop:</strong> Trao đổi tình trạng sách thật, xin ảnh chụp bìa và gáy sách trước khi mua.</li>
                      <li><strong>Voucher thành viên mới:</strong> Săn ngay các mã giảm giá và mã freeship tại mục Voucher.</li>
                      <li><strong>Đăng ký mở gian hàng (Seller):</strong> Dễ dàng trở thành đối tác bán sách để kinh doanh cùng Bookora bất kỳ lúc nào.</li>
                    </ul>
                  </div>

                  <div class="action-wrap">
                    <a href="{{CLIENT_URL}}" class="btn-cta" target="_blank">
                      Khám Phá Sàn Bookora Ngay &rarr;
                    </a>
                  </div>

                  <div class="security-note">
                    🔒 <strong>Lưu ý bảo mật:</strong> Để bảo vệ tài khoản, tuyệt đối không cung cấp mật khẩu hoặc mã xác thực cho bất kỳ ai. Nếu bạn không thực hiện việc đăng ký này, vui lòng bỏ qua email hoặc liên hệ ngay với chúng tôi.
                  </div>

                  <p style="margin-top: 18px;">Chúc bạn có những phút giây đọc và sưu tầm truyện thật tuyệt vời!<br/><strong>Đội ngũ Ban Quản Trị Bookora</strong></p>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Hotline hỗ trợ 24/7: 1900 6868 - Email: support@bookora.vn<br/>
                  Email thông báo tự động được gửi đến {{EMAIL}} khi hoàn tất đăng ký tài khoản.
                </div>
              </div>
            </body>
            </html>
            """
            .Replace("{{FULL_NAME}}", WebUtility.HtmlEncode(fullName))
            .Replace("{{EMAIL}}", WebUtility.HtmlEncode(email))
            .Replace("{{PHONE}}", WebUtility.HtmlEncode(!string.IsNullOrWhiteSpace(phone) ? phone : "Chưa cập nhật (có thể thêm tại Hồ sơ cá nhân)"))
            .Replace("{{REG_METHOD}}", WebUtility.HtmlEncode(registrationMethod))
            .Replace("{{CLIENT_URL}}", BaseUrl)
            .Replace("{{REG_TIME}}", DateTime.Now.ToString("HH:mm dd/MM/yyyy"));

        var fromAddress = new MailAddress(from, "Bookora Welcome");
        using var message = new MailMessage(fromAddress, new MailAddress(email))
        {
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendProductApprovedEmailAsync(string email, string sellerName, string productName, int productId, CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password)) return;

        var subject = $"[Bookora] Chúc mừng! Tác phẩm \"{productName}\" đã được phê duyệt mở bán";
        var productUrl = $"{BaseUrl}/product/{productId}";
        var sellerManageUrl = $"{BaseUrl}/seller/products";

        var htmlBody = $$"""
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
                .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .content { padding: 32px 28px; line-height: 1.6; }
                .box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 18px 20px; margin: 20px 0; }
                .btn { display: inline-block; background: #10b981; color: #ffffff !important; padding: 12px 24px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; }
                .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h2 style="margin: 0; font-size: 20px; font-weight: 800;">BOOKORA KIỂM DUYỆT</h2>
                  <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Thông Báo Phê Duyệt Tác Phẩm Thành Công</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{WebUtility.HtmlEncode(sellerName)}}</strong>,</p>
                  <p>Ban Quản Trị Bookora xin thông báo tác phẩm của gian hàng bạn đã được kiểm duyệt và <strong>CHÍNH THỨC MỞ BÁN</strong> trên sàn:</p>
                  <div class="box">
                    <p style="margin: 0 0 6px 0; font-size: 14px;">📚 Tên tác phẩm: <strong style="color: #047857;">{{WebUtility.HtmlEncode(productName)}}</strong></p>
                    <p style="margin: 0; font-size: 12px; color: #64748b;">Mã sản phẩm: #{{productId}} • Trạng thái: <strong>Đang bán (Active)</strong></p>
                  </div>
                  <p>Độc giả trên sàn hiện đã có thể tìm kiếm, xem chi tiết và đặt mua tác phẩm này. Bạn có thể theo dõi tồn kho và đơn hàng mới tại Kênh Người Bán.</p>
                  <div style="text-align: center; margin: 28px 0 10px;">
                    <a href="{{productUrl}}" class="btn" target="_blank">Xem Trang Tác Phẩm &rarr;</a>
                  </div>
                  <p style="font-size: 12px; color: #64748b; text-align: center;">Hoặc quản lý kho sách tại <a href="{{sellerManageUrl}}" style="color: #10b981;">Danh sách truyện của Shop</a>.</p>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Hotline đối tác: 1900 6868 - Email: support@bookora.vn
                </div>
              </div>
            </body>
            </html>
            """;

        var fromAddress = new MailAddress(from, "Bookora Partner");
        using var message = new MailMessage(fromAddress, new MailAddress(email))
        {
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendProductRejectedEmailAsync(string email, string sellerName, string productName, int productId, string reason, CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password)) return;

        var subject = $"[Bookora] Thông báo về tác phẩm \"{productName}\" (Yêu cầu chỉnh sửa / Tạm khóa)";
        var editUrl = $"{BaseUrl}/seller/products/{productId}/edit";

        var htmlBody = $$"""
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fee2e2; }
                .header { background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .content { padding: 32px 28px; line-height: 1.6; }
                .box { background: #fef2f2; border-left: 4px solid #ef4444; border-radius: 8px; padding: 16px 20px; margin: 20px 0; font-size: 13px; }
                .btn { display: inline-block; background: #ea580c; color: #ffffff !important; padding: 12px 24px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; }
                .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h2 style="margin: 0; font-size: 20px; font-weight: 800;">BOOKORA KIỂM DUYỆT</h2>
                  <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Thông Báo Kiểm Duyệt Tác Phẩm</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{WebUtility.HtmlEncode(sellerName)}}</strong>,</p>
                  <p>Sau khi rà soát chất lượng nội dung và quy chuẩn niêm yết, Ban Quản Trị Bookora xin thông báo tác phẩm sau đã bị <strong>TỪ CHỐI DUYỆT / TẠM KHÓA</strong>:</p>
                  <p>📚 Tác phẩm: <strong>{{WebUtility.HtmlEncode(productName)}}</strong> (Mã #{{productId}})</p>
                  <div class="box">
                    <strong>Lý do từ chối / khóa vi phạm:</strong><br/>
                    {{WebUtility.HtmlEncode(reason)}}
                  </div>
                  <p>Để đảm bảo quyền lợi kinh doanh, bạn vui lòng rà soát lại thông tin sách, ảnh bìa, giá niêm yết và cập nhật lại tác phẩm theo đường dẫn dưới đây để gửi Admin phê duyệt lại:</p>
                  <div style="text-align: center; margin: 28px 0 10px;">
                    <a href="{{editUrl}}" class="btn" target="_blank">Chỉnh Sửa & Gửi Duyệt Lại &rarr;</a>
                  </div>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Hotline đối tác: 1900 6868 - Email: support@bookora.vn
                </div>
              </div>
            </body>
            </html>
            """;

        var fromAddress = new MailAddress(from, "Bookora Partner");
        using var message = new MailMessage(fromAddress, new MailAddress(email))
        {
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendPayoutApprovedEmailAsync(string email, string sellerName, decimal amount, string bankInfo, CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password)) return;

        var subject = $"[Bookora] Chuyển khoản thành công {amount:N0}đ yêu cầu rút tiền";
        var walletUrl = $"{BaseUrl}/seller/wallet";

        var htmlBody = $$"""
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
                .header { background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .content { padding: 32px 28px; line-height: 1.6; }
                .amount-box { background: #f0f9ff; border: 1px dashed #0284c7; border-radius: 12px; padding: 20px; text-align: center; margin: 20px 0; }
                .amount { font-size: 28px; font-weight: 900; color: #0284c7; margin: 4px 0; }
                .btn { display: inline-block; background: #0284c7; color: #ffffff !important; padding: 12px 24px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; }
                .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h2 style="margin: 0; font-size: 20px; font-weight: 800;">BOOKORA FINANCE</h2>
                  <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Xác Nhận Quyết Toán & Chuyển Khoản Rút Tiền</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{WebUtility.HtmlEncode(sellerName)}}</strong>,</p>
                  <p>Ban Quản Trị Bookora đã hoàn tất kiểm tra sao kê và thực hiện lệnh chuyển khoản rút doanh thu từ Ví Kênh Người Bán của bạn:</p>
                  <div class="amount-box">
                    <div style="font-size: 12px; color: #64748b; font-weight: bold;">SỐ TIỀN ĐÃ CHUYỂN KHOẢN THÀNH CÔNG</div>
                    <div class="amount">+{{amount:N0}} VNĐ</div>
                    <div style="font-size: 12px; color: #475569; margin-top: 6px;">Tài khoản nhận: <strong>{{WebUtility.HtmlEncode(bankInfo)}}</strong></div>
                  </div>
                  <p>Tiền đã được chuyển qua hệ thống liên ngân hàng Napas 24/7. Vui lòng kiểm tra tài khoản ngân hàng của bạn. Bạn có thể tra cứu lịch sử giao dịch bất kỳ lúc nào tại Ví Người Bán:</p>
                  <div style="text-align: center; margin: 26px 0 10px;">
                    <a href="{{walletUrl}}" class="btn" target="_blank">Xem Ví Tiền Gian Hàng &rarr;</a>
                  </div>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Hotline tài chính: 1900 6868 - Email: support@bookora.vn
                </div>
              </div>
            </body>
            </html>
            """;

        var fromAddress = new MailAddress(from, "Bookora Finance");
        using var message = new MailMessage(fromAddress, new MailAddress(email))
        {
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendPayoutRejectedEmailAsync(string email, string sellerName, decimal amount, string reason, CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password)) return;

        var subject = $"[Bookora] Thông báo từ chối yêu cầu rút tiền {amount:N0}đ";
        var walletUrl = $"{BaseUrl}/seller/wallet";

        var htmlBody = $$"""
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #fee2e2; }
                .header { background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .content { padding: 32px 28px; line-height: 1.6; }
                .box { background: #fef2f2; border-left: 4px solid #ef4444; border-radius: 8px; padding: 16px 20px; margin: 20px 0; font-size: 13px; }
                .btn { display: inline-block; background: #0284c7; color: #ffffff !important; padding: 12px 24px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; }
                .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h2 style="margin: 0; font-size: 20px; font-weight: 800;">BOOKORA FINANCE</h2>
                  <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Thông Báo Về Yêu Cầu Rút Tiền</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{WebUtility.HtmlEncode(sellerName)}}</strong>,</p>
                  <p>Yêu cầu rút tiền <strong>{{amount:N0}}đ</strong> của gian hàng bạn chưa thể thực hiện được và đã bị từ chối với lý do sau:</p>
                  <div class="box">
                    <strong>Lý do từ chối:</strong><br/>
                    {{WebUtility.HtmlEncode(reason)}}
                  </div>
                  <p>Khoản tiền <strong>{{amount:N0}}đ</strong> đã được hoàn lại đầy đủ vào Số Dư Khả Dụng trên ví của bạn. Vui lòng kiểm tra lại thông tin số tài khoản hoặc liên hệ CSKH trước khi tạo lại yêu cầu rút mới.</p>
                  <div style="text-align: center; margin: 26px 0 10px;">
                    <a href="{{walletUrl}}" class="btn" target="_blank">Kiểm Tra Ví Tiền &rarr;</a>
                  </div>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Hotline tài chính: 1900 6868 - Email: support@bookora.vn
                </div>
              </div>
            </body>
            </html>
            """;

        var fromAddress = new MailAddress(from, "Bookora Finance");
        using var message = new MailMessage(fromAddress, new MailAddress(email))
        {
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendOrderCancelledEmailAsync(string email, string customerName, int orderId, decimal totalAmount, string reason, bool wasPaid, CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password)) return;

        var subject = $"[Bookora] Xác nhận hủy đơn hàng #BK{orderId}";
        var ordersUrl = $"{BaseUrl}/orders";

        string refundNotice = wasPaid
            ? $"""
              <div style="background: #eff6ff; border-left: 4px solid #3b82f6; border-radius: 8px; padding: 16px 20px; margin: 20px 0; font-size: 13px;">
                💳 <strong>Chính sách hoàn tiền VietQR:</strong><br/>
                Đơn hàng này đã được thanh toán trước qua chuyển khoản ngân hàng. Ban Quản Trị Bookora đang tiến hành thủ tục hoàn tiền 100% số tiền <strong>{totalAmount:N0}đ</strong> về tài khoản của quý khách trong vòng 24 - 48 giờ làm việc.
              </div>
              """
            : "";

        var htmlBody = $$"""
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
                .header { background: linear-gradient(135deg, #64748b 0%, #475569 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .content { padding: 32px 28px; line-height: 1.6; }
                .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin: 20px 0; font-size: 13px; }
                .btn { display: inline-block; background: #ea580c; color: #ffffff !important; padding: 12px 24px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; }
                .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h2 style="margin: 0; font-size: 20px; font-weight: 800;">BOOKORA ORDERS</h2>
                  <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Xác Nhận Hủy Đơn Hàng #BK{{orderId}}</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{WebUtility.HtmlEncode(customerName)}}</strong>,</p>
                  <p>Chúng tôi xin thông báo đơn hàng <strong>#BK{{orderId}}</strong> trị giá <strong>{{totalAmount:N0}}đ</strong> của bạn đã được hủy thành công trên hệ thống Bookora.</p>
                  <div class="box">
                    <p style="margin: 0 0 6px 0;"><strong>Lý do hủy đơn:</strong> {{WebUtility.HtmlEncode(reason)}}</p>
                    <p style="margin: 0; color: #64748b;">Thời gian xử lý: {{DateTime.Now:HH:mm dd/MM/yyyy}}</p>
                  </div>
                  {{refundNotice}}
                  <p>Rất tiếc vì sự gián đoạn này. Bạn có thể tiếp tục khám phá hàng ngàn ấn phẩm truyện hấp dẫn khác trên Bookora bất kỳ lúc nào:</p>
                  <div style="text-align: center; margin: 26px 0 10px;">
                    <a href="{{ordersUrl}}" class="btn" target="_blank">Xem Lịch Sử Đơn Hàng &rarr;</a>
                  </div>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Hotline hỗ trợ: 1900 6868 - Email: support@bookora.vn
                </div>
              </div>
            </body>
            </html>
            """;

        var fromAddress = new MailAddress(from, "Bookora Orders");
        using var message = new MailMessage(fromAddress, new MailAddress(email))
        {
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendOrderStatusUpdatedEmailAsync(string email, string customerName, int orderId, string newStatus, string? note = null, CancellationToken cancellationToken = default)
    {
        var section = configuration.GetSection("Smtp");
        var host = section["Host"]?.Trim();
        var username = section["Username"]?.Trim();
        var password = section["Password"]?.Replace(" ", "").Trim();
        var from = section["From"]?.Trim() ?? username;
        var port = section.GetValue<int?>("Port") ?? 587;

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password)) return;

        string statusText = newStatus switch
        {
            "DangChuanBi" => "Shop đang chuẩn bị hàng",
            "DangGiao" => "Đơn hàng đang trên đường giao đến bạn",
            "DaGiao" or "HoanThanh" => "Đơn hàng đã được giao thành công",
            _ => $"Cập nhật trạng thái '{newStatus}'"
        };

        var subject = $"[Bookora] Đơn hàng #BK{orderId}: {statusText}";
        var ordersUrl = $"{BaseUrl}/orders";

        var htmlBody = $$"""
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
                .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
                .header { background: linear-gradient(135deg, #f97316 0%, #ea580c 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
                .content { padding: 32px 28px; line-height: 1.6; }
                .box { background: #fffaf5; border: 1px solid #ffedd5; border-radius: 12px; padding: 18px 20px; margin: 20px 0; font-size: 13px; }
                .btn { display: inline-block; background: #ea580c; color: #ffffff !important; padding: 12px 24px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 13px; }
                .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h2 style="margin: 0; font-size: 20px; font-weight: 800;">BOOKORA ORDERS</h2>
                  <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Cập Nhật Hành Trình Đơn Hàng #BK{{orderId}}</p>
                </div>
                <div class="content">
                  <p>Xin chào <strong>{{WebUtility.HtmlEncode(customerName)}}</strong>,</p>
                  <p>Đơn hàng <strong>#BK{{orderId}}</strong> của bạn vừa có cập nhật hành trình mới:</p>
                  <div class="box">
                    <p style="margin: 0 0 6px 0; font-size: 15px; color: #ea580c; font-weight: bold;">🚚 {{statusText}}</p>
                    {{(!string.IsNullOrWhiteSpace(note) ? $"<p style=\"margin: 0; color: #475569;\">Ghi chú: {WebUtility.HtmlEncode(note)}</p>" : "")}}
                    <p style="margin: 6px 0 0; font-size: 11px; color: #94a3b8;">Thời gian: {{DateTime.Now:HH:mm dd/MM/yyyy}}</p>
                  </div>
                  <p>Quý khách vui lòng chú ý điện thoại để shipper liên hệ giao sách. Bạn có thể theo dõi chi tiết đơn hàng tại:</p>
                  <div style="text-align: center; margin: 26px 0 10px;">
                    <a href="{{ordersUrl}}" class="btn" target="_blank">Theo Dõi Đơn Hàng &rarr;</a>
                  </div>
                </div>
                <div class="footer">
                  © 2026 Bookora Inc. Hotline hỗ trợ: 1900 6868 - Email: support@bookora.vn
                </div>
              </div>
            </body>
            </html>
            """;

        var fromAddress = new MailAddress(from, "Bookora Delivery");
        using var message = new MailMessage(fromAddress, new MailAddress(email))
        {
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true,
        };
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = section.GetValue("EnableSsl", true),
            Credentials = new NetworkCredential(username, password),
        };
        await client.SendMailAsync(message, cancellationToken);
    }
}
