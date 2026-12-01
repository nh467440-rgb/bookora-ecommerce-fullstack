// Standard API client for Bookora kết nối Backend ASP.NET Core qua Proxy /api
// Hỗ trợ tự động chuyển sang Mock Data (VITE_USE_MOCK=true hoặc khi không có Backend trên Vercel)
import { mockRequest } from './mockRouter.js';

const BASE_URL = '/api';

const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const remoteApiUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '';
const hasPublicApiUrl = Boolean(remoteApiUrl && !remoteApiUrl.includes('localhost') && !remoteApiUrl.includes('127.0.0.1'));

const USE_MOCK =
  import.meta.env.VITE_USE_MOCK === 'true' ||
  (import.meta.env.VITE_USE_MOCK !== 'false' && !isLocalHost && !hasPublicApiUrl);

/**
 * Chuẩn hóa và làm sạch thông báo lỗi, chuyển đổi toàn bộ thông điệp kỹ thuật
 * (SqlException, Network Error, Internal Server Error...) thành tiếng Việt thân thiện.
 */
function getFriendlyErrorMessage(response, result, defaultErr) {
  // 1. Nếu có mảng errors chi tiết từ ASP.NET Core ModelState
  if (result && result.errors && typeof result.errors === 'object') {
    const errorList = Object.entries(result.errors).map(([field, msgs]) => {
      const msgStr = Array.isArray(msgs) ? msgs.join(', ') : String(msgs);
      return msgStr;
    });
    if (errorList.length > 0) {
      return errorList.join(' | ');
    }
  }

  // 2. Lấy thông điệp thô từ backend hoặc từ error object
  let rawMsg =
    (result && (result.Message || result.message || result.title)) ||
    (defaultErr && defaultErr.message) ||
    '';

  const lower = String(rawMsg).toLowerCase();

  // 3. Nhận diện lỗi kết nối mạng (Network Error / Offline / Failed to fetch)
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('load failed') ||
    lower.includes('connection refused')
  ) {
    return 'Không thể kết nối đến máy chủ Bookora. Vui lòng kiểm tra lại kết nối mạng internet của bạn.';
  }

  // 4. Lọc bỏ các chuỗi ngoại lệ kỹ thuật (Sanitization)
  const technicalKeywords = [
    'sqlexception',
    'reference constraint',
    'primary key',
    'foreign key',
    'nullreferenceexception',
    'dbupdateexception',
    'system.',
    'microsoft.',
    'internal server error',
    'at bookora.',
    'an error occurred while',
    'see the inner exception',
  ];

  if (technicalKeywords.some((kw) => lower.includes(kw))) {
    if (lower.includes('reference constraint') || lower.includes('foreign key')) {
      return 'Thao tác không thể thực hiện do dữ liệu này đang được liên kết với các bản ghi khác trong hệ thống.';
    }
    if (lower.includes('primary key') || lower.includes('duplicate key') || lower.includes('unique')) {
      return 'Dữ liệu này đã tồn tại trong hệ thống. Vui lòng kiểm tra và tránh nhập trùng lặp.';
    }
    if (lower.includes('timeout')) {
      return 'Hệ thống cơ sở dữ liệu phản hồi quá thời gian chờ. Vui lòng thử lại sau giây lát.';
    }
    return 'Hệ thống đang gặp sự cố gián đoạn tạm thời. Đội ngũ kỹ thuật đang xử lý, vui lòng thử lại sau ít phút.';
  }

  // 5. Nếu thông điệp đã là chuỗi tiếng Việt sạch sẽ và có ý nghĩa từ backend
  if (rawMsg && rawMsg.trim().length > 0 && !rawMsg.startsWith('Request failed with status code')) {
    return rawMsg.trim();
  }

  // 6. Fallback thông báo thân thiện theo mã trạng thái HTTP chuẩn
  const status = response ? response.status : 0;
  switch (status) {
    case 400:
      return 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại thông tin đã nhập.';
    case 401:
      return 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại để tiếp tục.';
    case 403:
      return 'Bạn không có quyền thực hiện thao tác hoặc truy cập mục này.';
    case 404:
      return 'Không tìm thấy dữ liệu hoặc tài nguyên yêu cầu trên hệ thống.';
    case 408:
      return 'Yêu cầu xử lý quá thời gian chờ (Timeout). Vui lòng thử lại sau giây lát.';
    case 409:
      return 'Dữ liệu bị trùng lặp hoặc đang có xung đột với thao tác khác.';
    case 413:
      return 'Dung lượng tệp tải lên vượt quá giới hạn cho phép (tối đa 100MB).';
    case 429:
      return 'Bạn đang gửi yêu cầu quá nhanh. Vui lòng chờ vài giây rồi thử lại.';
    case 500:
    case 502:
    case 503:
    case 504:
      return 'Hệ thống đang gặp sự cố gián đoạn tạm thời. Vui lòng thử lại sau ít phút.';
    default:
      return 'Đã xảy ra sự cố không xác định. Vui lòng thử lại sau.';
  }
}

export const request = async (endpoint, options = {}) => {
  if (USE_MOCK) {
    return mockRequest(endpoint, options);
  }

  const token = localStorage.getItem('accessToken');
  const isFormData = options.body && (
    (typeof FormData !== 'undefined' && options.body instanceof FormData) ||
    typeof options.body.append === 'function' ||
    Object.prototype.toString.call(options.body) === '[object FormData]'
  );

  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  // QUAN TRỌNG: Nếu là FormData, tuyệt đối KHÔNG set Content-Type
  // để trình duyệt tự động sinh 'multipart/form-data; boundary=...'
  if (isFormData) {
    delete headers['Content-Type'];
    delete headers['content-type'];
  } else if (!headers['Content-Type'] && !headers['content-type']) {
    headers['Content-Type'] = 'application/json';
  }

  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const targetUrl = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${cleanEndpoint}`;

  let response = null;
  let text = '';
  let result = null;

  try {
    response = await fetch(targetUrl, {
      ...options,
      headers,
    });

    text = await response.text();
    const isHtmlFallback =
      typeof text === 'string' &&
      (text.trimStart().startsWith('<!doctype') || text.trimStart().startsWith('<html'));

    // Nếu proxy/host tĩnh trả về 404, 502-504, HTML SPA hoặc 500 rỗng (backend localhost chưa bật) -> fallback sang Mock Data
    if (
      import.meta.env.VITE_USE_MOCK !== 'false' &&
      (isHtmlFallback ||
        response.status === 404 ||
        response.status >= 502 ||
        (response.status === 500 && !text.trim()))
    ) {
      return mockRequest(endpoint, options);
    }

    try {
      result = JSON.parse(text);
    } catch {
      result = text;
    }

    // Xử lý lỗi HTTP status (400, 401, 403, 404, 500...)
    if (!response.ok) {
      const friendlyMsg = getFriendlyErrorMessage(response, result, null);
      const err = new Error(friendlyMsg);
      err.status = response.status;
      err.code = (result && (result.Code || result.code)) || `HTTP_${response.status}`;
      err.raw = result;
      throw err;
    }

    // Hỗ trợ cả 2 chuẩn response:
    // 1) ASP.NET Core: { Success: true, Message: "...", Data: ... }
    // 2) Express/JS: { success: true, message: "...", data: ... }
    if (result && typeof result === 'object') {
      const isSuccess =
        result.Success !== undefined
          ? result.Success
          : result.success !== undefined
          ? result.success
          : true;

      if (!isSuccess) {
        const friendlyMsg = getFriendlyErrorMessage(
          response,
          result,
          new Error(result.Message || result.message || 'Yêu cầu không thành công')
        );
        const err = new Error(friendlyMsg);
        err.status = 200;
        err.code = result.Code || result.code || 'OPERATION_FAILED';
        err.raw = result;
        throw err;
      }

      if (result.Data !== undefined && result.Data !== null) return result.Data;
      if (result.data !== undefined && result.data !== null) return result.data;
    }

    return result;
  } catch (err) {
    // Nếu là lỗi mất mạng / backend localhost chưa bật -> tự động fallback sang Mock Data
    if (!response) {
      if (import.meta.env.VITE_USE_MOCK !== 'false') {
        console.info(`[Bookora] Backend offline trên ${endpoint}, tự động chuyển sang Mock Data.`);
        return mockRequest(endpoint, options);
      }
      const friendlyMsg = getFriendlyErrorMessage(null, null, err);
      const networkErr = new Error(friendlyMsg);
      networkErr.original = err;
      console.error(`API Network Error on ${endpoint}:`, err);
      throw networkErr;
    }
    console.error(`API Error on ${endpoint}:`, err);
    throw err;
  }
};

export default {
  get: (url, params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([_, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(query ? `${url}?${query}` : url, { method: 'GET' });
  },
  post: (url, body) => {
    const isFormData = body && (
      (typeof FormData !== 'undefined' && body instanceof FormData) ||
      typeof body.append === 'function' ||
      Object.prototype.toString.call(body) === '[object FormData]'
    );
    return request(url, {
      method: 'POST',
      body: isFormData ? body : JSON.stringify(body || {})
    });
  },
  put: (url, body) => {
    const isFormData = body && (
      (typeof FormData !== 'undefined' && body instanceof FormData) ||
      typeof body.append === 'function' ||
      Object.prototype.toString.call(body) === '[object FormData]'
    );
    return request(url, {
      method: 'PUT',
      body: isFormData ? body : JSON.stringify(body || {})
    });
  },
  delete: (url) => request(url, { method: 'DELETE' }),
};
