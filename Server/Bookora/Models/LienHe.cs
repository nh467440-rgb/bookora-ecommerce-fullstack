using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class LienHe
    {
        [Key]
        public int LienHeId { get; set; }

        public int? NguoiDungId { get; set; }

        public int? DonHangId { get; set; }

        [Required, StringLength(150)]
        public string HoTen { get; set; } = string.Empty;

        [Required, EmailAddress, StringLength(150)]
        public string Email { get; set; } = string.Empty;

        [StringLength(30)]
        public string? SoDienThoai { get; set; }

        [Required, StringLength(150)]
        public string ChuDe { get; set; } = "don-hang";

        [StringLength(50)]
        public string? MaDonHang { get; set; }

        [Required]
        public string NoiDung { get; set; } = string.Empty;

        public int TrangThai { get; set; } = 0; // 0: Chờ xử lý, 1: Đã phản hồi

        public string? PhanHoiAdmin { get; set; }

        public DateTime NgayTao { get; set; } = DateTime.Now;

        public DateTime? NgayPhanHoi { get; set; }
    }
}
