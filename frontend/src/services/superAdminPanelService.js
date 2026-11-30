import api from "./api";

export const getAdminStats = async () => {
  const { data } = await api.get("/admin-panel/stats");
  return data;
};

export const getAdminUsers = async (params = {}) => {
  const { data } = await api.get("/admin-panel/users", { params });
  return data;
};

export const updateAdminUser = async (id, payload) => {
  const { data } = await api.put(`/admin-panel/users/${id}`, payload);
  return data;
};

export const getAdminDepartments = async () => {
  const { data } = await api.get("/admin-panel/manage-departments");
  return data;
};

export const createAdminDepartment = async (payload) => {
  const { data } = await api.post("/admin-panel/manage-departments", payload);
  return data;
};

export const updateAdminDepartment = async (id, payload) => {
  const { data } = await api.put(`/admin-panel/manage-departments/${id}`, payload);
  return data;
};
