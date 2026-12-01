using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class HinhAnhSanPham
    {
        [Key]
        public int HinhAnhId { get; set; }
        [Required]
        public int SanPhamId { get; set; }
        [Required, StringLength(500)]
        public string DuongDanAnh { get; set; } = null!;
        [Required]
        public bool LaAnhChinh { get; set; } = false;
        [Required]
        public int ThuTuHienThi { get; set; } = 0;
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
    }
}