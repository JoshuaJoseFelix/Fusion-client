import axios from "axios";

// For development, use the backend host directly to avoid proxy header issues.
// For production, use absolute URLs based on environment variables.
const isDevelopment = import.meta.env.DEV;
const defaultHost = "127.0.0.1";
const apiHost = import.meta.env.VITE_API_HOST || "localhost";
const apiPort = import.meta.env.VITE_API_PORT || "8000";
const apiProtocol = import.meta.env.VITE_API_PROTOCOL || "http";

export const API_BASE_URL = isDevelopment
  ? `${apiProtocol}://${defaultHost}:${apiPort}/api/audit-account`
  : `${apiProtocol}://${apiHost}:${apiPort}/api/audit-account`;
export const MEDIA_BASE_URL = isDevelopment
  ? `${apiProtocol}://${defaultHost}:${apiPort}/media`
  : `${apiProtocol}://${apiHost}:${apiPort}/media`;

const API = axios.create({
  baseURL: API_BASE_URL,
});

API.interceptors.request.use((config) => {
  let token =
    localStorage.getItem("authToken") || localStorage.getItem("token");
  if (!token) {
    token =
      sessionStorage.getItem("authToken") || sessionStorage.getItem("token");
  }
  config.headers = config.headers || {};
  if (token) {
    config.headers.Authorization = `Token ${token}`;
    console.log("API Request - Token: present", "Authorization header set");
  } else {
    console.log("API Request - Token: missing", "No Authorization header set");
  }
  return config;
});

const appendFormData = (formData, value, key) => {
  if (value === undefined || value === null || value === "") return;
  if (Array.isArray(value)) {
    value.forEach((item) => {
      if (item instanceof File) formData.append(key, item);
      else formData.append(key, item);
    });
    return;
  }
  formData.append(key, value);
};

const toFormData = (
  data = {},
  fileKeys = ["documents", "response_documents"],
) => {
  const formData = new FormData();
  Object.entries(data).forEach(([key, value]) => {
    if (fileKeys.includes(key)) {
      appendFormData(
        formData,
        value,
        key === "response_documents" ? "response_attachments" : "attachments",
      );
      return;
    }
    appendFormData(formData, value, key);
  });
  return formData;
};

export const saveDraftRequest = async (data) => {
  const res = await API.post("/requests/draft/", toFormData(data));
  return res.data;
};

export const submitRequest = async (id) => {
  const res = await API.post("/requests/submit/", { id });
  return res.data;
};

export const fetchRequests = async (view = "mine") => {
  const res = await API.get("/requests/", { params: { view } });
  return res.data;
};

export const updateRequestStatus = async (id, action, remarks = "") => {
  const res = await API.post("/requests/status/", { id, action, remarks });
  return res.data;
};

export const createTA = async (data) => {
  const res = await API.post("/ta/create/", toFormData(data));
  return res.data;
};

export const fetchTA = async (view = "mine") => {
  const res = await API.get("/ta/", { params: { view } });
  return res.data;
};

export const updateTA = async (id, action, remarks = "") => {
  const res = await API.post("/ta/status/", { id, action, remarks });
  return res.data;
};

export const createObservation = async (data) => {
  const res = await API.post("/observations/create/", toFormData(data));
  return res.data;
};

export const fetchObservations = async (view = "mine") => {
  const res = await API.get("/observations/", { params: { view } });
  return res.data;
};

export const updateObservation = async (id, action, payload = {}) => {
  const res = await API.post(
    "/observations/status/",
    toFormData({
      id,
      action,
      ...payload,
    }),
  );
  return res.data;
};

export const fetchReports = async () => {
  const res = await API.get("/reports/");
  return res.data;
};

export const exportReports = async () => {
  const res = await API.get("/reports/export/", { responseType: "blob" });
  return res.data;
};

export const fetchDepartmentBudgets = async () => {
  const res = await API.get("/budgets/");
  return res.data;
};

export const createDepartmentBudget = async ({
  department,
  budget_head,
  amount,
}) => {
  const res = await API.post("/budgets/create/", {
    department,
    budget_head,
    amount,
  });
  return res.data;
};

export const updateDepartmentBudget = async (id, additionalAmount) => {
  const res = await API.post("/budgets/update/", {
    id,
    additional_amount: additionalAmount,
  });
  return res.data;
};

export const fetchDirectorAuditorDashboard = async () => {
  const res = await API.get("/dashboard/director-auditor/");
  return res.data;
};

export const flagAnomaly = async (workflowType, targetId, title, details) => {
  const res = await API.post("/anomaly/flag/", {
    workflow_type: workflowType,
    target_id: targetId,
    title,
    details,
  });
  return res.data;
};
