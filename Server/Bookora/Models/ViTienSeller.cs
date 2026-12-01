using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    [Table("ViTienSeller")]
    public class ViTienSeller
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.None)]
        public int CuaHangId { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal SoDuKhaDung { get; set; } = 0;

        [Column(TypeName = "decimal(18,2)")]
        public decimal SoDuDangCho { get; set; } = 0;

        [Column(TypeName = "decimal(18,2)")]
        public decimal TongDoanhThu { get; set; } = 0;

        public DateTime NgayCapNhat { get; set; } = DateTime.Now;

        [ForeignKey("CuaHangId")]
        public virtual CuaHang? CuaHang { get; set; }
    }
}
