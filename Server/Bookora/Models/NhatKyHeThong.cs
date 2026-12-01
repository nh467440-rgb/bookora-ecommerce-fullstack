using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    [Table("NhatKyHeThong")]
    public class NhatKyHeThong
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int LogId { get; set; }

        public int? AdminId { get; set; }

        [StringLength(100)]
        public string? AdminEmail { get; set; }

        [StringLength(150)]
        public string? AdminName { get; set; }

        [Required]
        [StringLength(50)]
        public string HanhDong { get; set; } = null!;

        [StringLength(255)]
        public string? DoiTuongTacDong { get; set; }

        public string? ChiTietThayDoi { get; set; }

        [StringLength(50)]
        public string? IpAddress { get; set; }

        public DateTime NgayTao { get; set; } = DateTime.Now;

        [ForeignKey("AdminId")]
        public virtual NguoiDung? Admin { get; set; }
    }
}
