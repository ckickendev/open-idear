import { ENV } from "@/api/const";
import axios, { AxiosRequestConfig, AxiosResponse } from "axios";

// Helper to read cookie by name
export const getCookie = (name: string): string | null => {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
};

// Get token securely with localStorage + cookie fallback
export const getToken = (): string | null => {
  if (typeof window !== "undefined") {
    try {
      const localToken = localStorage.getItem("access_token");
      if (localToken) return localToken;
    } catch {
      // ignore localStorage security / storage quota errors
    }

    // Fallback: check cookie for access_token or token
    const cookieToken = getCookie("access_token") || getCookie("token");
    if (cookieToken) {
      try {
        localStorage.setItem("access_token", cookieToken);
      } catch {
        // ignore
      }
      return cookieToken;
    }
  }
  return null;
};

export const setToken = (token: string) => {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("access_token", token);
    } catch {
      // ignore
    }
    document.cookie = `access_token=${encodeURIComponent(token)}; path=/; max-age=2592000; SameSite=Lax`;
  }
};

export const removeToken = () => {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
    } catch {
      // ignore
    }
    document.cookie = "access_token=; path=/; max-age=0; SameSite=Lax";
    document.cookie = "refresh_token=; path=/; max-age=0; SameSite=Lax";
    document.cookie = "token=; path=/; max-age=0; SameSite=Lax";
  }
};

export const apiClient = axios.create({
  baseURL: ENV.ROOT_API || "http://localhost:5001",
  timeout: 60000,
});

export const getHeadersToken = () => {
  const token = getToken();
  let locale = "en";
  if (typeof window !== "undefined") {
    try {
      const saved = localStorage.getItem("language");
      if (saved === "en" || saved === "vi") {
        locale = saved;
      } else {
        const cookieMatch = document.cookie.match(/(?:^|;\s*)NEXT_LOCALE=([^;]*)/);
        if (cookieMatch && (cookieMatch[1] === "en" || cookieMatch[1] === "vi")) {
          locale = cookieMatch[1];
        } else if (window.location.pathname.startsWith("/vi")) {
          locale = "vi";
        }
      }
    } catch {
      // ignore
    }
  }
  return {
    Authorization: token ? `Bearer ${token}` : "",
    "x-locale": locale,
  };
};

// Request interceptor to attach token and locale automatically
apiClient.interceptors.request.use(
  (config) => {
    if (typeof window !== "undefined") {
      const headers = getHeadersToken();
      if (headers.Authorization) {
        config.headers.Authorization = headers.Authorization;
      }
      if (!config.headers["x-locale"] && headers["x-locale"]) {
        config.headers["x-locale"] = headers["x-locale"];
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Response interceptor with resilient retry for rate limits
apiClient.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  async (error) => {
    const config = error?.config;
    // Transparent retry on 429 Too Many Requests for idempotent GET requests
    if (
      error?.response?.status === 429 &&
      config &&
      (!config.method || config.method.toLowerCase() === "get") &&
      !config._isRetry
    ) {
      config._isRetry = true;
      const retryAfterHeader = error.response.headers?.["retry-after"];
      const delayMs = retryAfterHeader
        ? Math.min(Math.max(parseInt(retryAfterHeader, 10) * 1000, 1000), 5000)
        : 1500;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return apiClient(config);
    }
    return Promise.reject(error);
  },
);

export interface ApiResponse<T = any> {
  success: boolean;
  data: T;
  status: number;
  message?: string;
  code?: string;
}

const extractErrorMessage = (error: any): string => {
  // This text is shown to users in toasts, so avoid axios wording such as "Network Error"
  if (error?.code === "ERR_NETWORK") {
    return "Cannot reach the server. Check your connection and try again.";
  }
  if (error?.code === "ECONNABORTED") {
    return "The server took too long to answer. Please try again.";
  }
  const data = error?.response?.data;
  if (data?.details && data?.error) {
    return `${data.error}: ${data.details}`;
  }
  return (
    data?.details ||
    data?.error ||
    data?.message ||
    error?.message ||
    "An error occurred"
  );
};

export const api = {
  get: async <T = any>(
    url: string,
    config?: AxiosRequestConfig,
  ): Promise<ApiResponse<T>> => {
    try {
      const response = await apiClient.get<T>(url, config);
      return {
        success: true,
        data: response.data,
        status: response.status,
      };
    } catch (error: any) {
      return {
        success: false,
        data: null as any,
        status: error?.response?.status ?? 0,
        message: extractErrorMessage(error),
      };
    }
  },
  post: async <T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig,
  ): Promise<ApiResponse<T>> => {
    try {
      // Check if it's an internal Next.js API route (/app/api/*)
      const NEXT_INTERNAL_API_PREFIXES = [
        "/api/image_upload",
        "/api/ai/content-studio",
        "/api/ai/media-metadata",
      ];
      const isInternalApi = NEXT_INTERNAL_API_PREFIXES.some((prefix) => url.startsWith(prefix));
      const requestUrl = isInternalApi
        ? url
        : url;
      const instance = isInternalApi ? axios.create({ timeout: 60000 }) : apiClient;
      if (isInternalApi && typeof window !== "undefined") {
        const headers = getHeadersToken();
        if (!config) config = {};
        config.headers = { ...config.headers, ...headers } as any;
      }

      const response = await instance.post<T>(requestUrl, data, config);
      return {
        success: true,
        data: response.data,
        status: response.status,
      };
    } catch (error: any) {
      return {
        success: false,
        data: null as any,
        status: error?.response?.status ?? 0,
        message: extractErrorMessage(error),
        code: error?.response?.data?.code,
      };
    }
  },
  patch: async <T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig,
  ): Promise<ApiResponse<T>> => {
    try {
      const response = await apiClient.patch<T>(url, data, config);
      return {
        success: true,
        data: response.data,
        status: response.status,
      };
    } catch (error: any) {
      return {
        success: false,
        data: null as any,
        status: error?.response?.status ?? 0,
        message: extractErrorMessage(error),
      };
    }
  },
  put: async <T = any>(
    url: string,
    data?: any,
    config?: AxiosRequestConfig,
  ): Promise<ApiResponse<T>> => {
    try {
      const response = await apiClient.put<T>(url, data, config);
      return {
        success: true,
        data: response.data,
        status: response.status,
      };
    } catch (error: any) {
      return {
        success: false,
        data: null as any,
        status: error?.response?.status ?? 0,
        message: extractErrorMessage(error),
      };
    }
  },
  delete: async <T = any>(
    url: string,
    config?: AxiosRequestConfig,
  ): Promise<ApiResponse<T>> => {
    try {
      const response = await apiClient.delete<T>(url, config);
      return {
        success: true,
        data: response.data,
        status: response.status,
      };
    } catch (error: any) {
      return {
        success: false,
        data: null as any,
        status: error?.response?.status ?? 0,
        message: extractErrorMessage(error),
      };
    }
  },
};

export default apiClient;
