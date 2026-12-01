namespace Bookora.Models
{
    public class ApiResponse<T>
    {
        public bool Success { get; set; } = true;
        public string Message { get; set; } = "Thành công";
        public T? Data { get; set; }

        public ApiResponse() { }

        public ApiResponse(bool success, string message, T? data = default)
        {
            Success = success;
            Message = message;
            Data = data;
        }

        public static ApiResponse<T> Ok(T? data, string message = "Thành công")
        {
            return new ApiResponse<T>(true, message, data);
        }

        public static ApiResponse<T> Fail(string message, T? data = default)
        {
            return new ApiResponse<T>(false, message, data);
        }
    }

    public class ApiResponse : ApiResponse<object?>
    {
        public static ApiResponse SuccessResult(string message = "Thành công")
        {
            return new ApiResponse { Success = true, Message = message, Data = null };
        }

        public static ApiResponse ErrorResult(string message = "Đã xảy ra lỗi")
        {
            return new ApiResponse { Success = false, Message = message, Data = null };
        }
    }
}
