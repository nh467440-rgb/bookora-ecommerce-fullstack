using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    [Table("TheoDoiBoTruyen")]
    public class TheoDoiBoTruyen
    {
        [Key]
        public int TheoDoiId { get; set; }

        [Required]
        public int NguoiDungId { get; set; }

        [Required]
        public int BoTruyenId { get; set; }

        public DateTime NgayTao { get; set; } = DateTime.Now;

        [ForeignKey("NguoiDungId")]
        public virtual NguoiDung? NguoiDung { get; set; }

        [ForeignKey("BoTruyenId")]
        public virtual BoTruyen? BoTruyen { get; set; }
    }
}
