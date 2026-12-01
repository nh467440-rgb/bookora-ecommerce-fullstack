using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class LichSuDonHang
    {
        [Key]
        public int LichSuDonHangId { get; set; }
        [Required]
        public int DonHangId { get; set; }
        [Required, StringLength(30)]
        public string TrangThai { get; set; } = null!;
        [StringLength(500)]
        public string? GhiChu { get; set; }
        public int? NguoiCapNhatId { get; set; }
        [Required]
        public DateTime ThoiGianCapNhat { get; set; } = DateTime.Now;
    }
}