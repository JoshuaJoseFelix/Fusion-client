import AuditAccountRoutes from "../AuditAccount";

export const host = "http://127.0.0.1:8000";
export const authRoute = `${host}/api/auth/me`;
export const loginRoute = `${host}/api/auth/login/`;
export const mediaRoute = `${host}/media/`;
export const resetPasswordRoute = `${host}/api/auth/password-reset/`;
export const changePassowordRoute = `${host}/api/auth/password-reset-confirm/`;
const routes = [...AuditAccountRoutes];

export default routes;
