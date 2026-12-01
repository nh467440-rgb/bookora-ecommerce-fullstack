using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class DoiTra
    {
        [Key]
        public int DoiTraId { get; set; }
        [Required]
        public int DonHangId { get; set; }
        [Required]
        public int ChiTietDonHangId { get; set; }
        [Required]
        public int NguoiDungId { get; set; }
        [Required, StringLength(500)]
        public string LyDo { get; set; } = null!;
        public string? MoTa { get; set; }
        public string? AnhMinhChung { get; set; }
        [Required, StringLength(30)]
        public string TrangThai { get; set; } = null!;
        [StringLength(2000)]
        public string? PhanHoiNguoiBan { get; set; }
        [StringLength(2000)]
        public string? PhanHoiAdmin { get; set; }
        [StringLength(100)]
        public string? NganHangHoanTien { get; set; }
        [StringLength(50)]
        public string? SoTaiKhoanHoanTien { get; set; }
        [StringLength(100)]
        public string? TenChuTaiKhoanHoanTien { get; set; }
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
        public DateTime? NgayCapNhat { get; set; }
    }
}