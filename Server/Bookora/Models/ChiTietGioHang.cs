using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    public class ChiTietGioHang
    {
        [Key]
        public int ChiTietGioHangId { get; set; }
        [Required]
        public int GioHangId { get; set; }
        [Required]
        public int SanPhamId { get; set; }
        public int? BienTheId { get; set; }
        [Required]
        public int SoLuong { get; set; } = 1;
        [Required]
        public DateTime NgayThem { get; set; } = DateTime.Now;
        public DateTime? NgayCapNhat { get; set; }

        [ForeignKey("SanPhamId")]
        public virtual SanPham? SanPham { get; set; }

        [ForeignKey("BienTheId")]
        public virtual BienTheSanPham? BienThe { get; set; }
    }
}