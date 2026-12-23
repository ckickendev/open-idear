import { api } from "@/lib/api/axios";

export interface ConnectorKeyInfo {
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export const connectorApi = {
  getKey: () => api.get<{ url: string; key: ConnectorKeyInfo | null }>("/connector/key"),
  createKey: () => api.post<ConnectorKeyInfo & { key: string }>("/connector/key"),
  revokeKey: () => api.delete<{ message: string }>("/connector/key"),
};
