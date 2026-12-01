using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    [Table("QuyGiamGia")]
    public class QuyGiamGia
    {
        [Key]
        public int QuyId { get; set; }

        [Required, MaxLength(50)]
        public string LoaiQuy { get; set; } = "Seller"; // "Admin" | "Seller"

        public int? CuaHangId { get; set; }

        [Required, MaxLength(250)]
        public string TenQuy { get; set; } = string.Empty;

        [Column(TypeName = "decimal(18,2)")]
        public decimal SoDuHienTai { get; set; } = 0;

        [Column(TypeName = "decimal(18,2)")]
        public decimal TongTienDaNap { get; set; } = 0;

        [Column(TypeName = "decimal(18,2)")]
        public decimal TongTienDaChi { get; set; } = 0;

        public bool TrangThai { get; set; } = true;

        public DateTime NgayTao { get; set; } = DateTime.Now;

        public DateTime? NgayCapNhat { get; set; } = DateTime.Now;
    }
}
