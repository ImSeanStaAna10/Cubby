import axios from "axios";

const apiOrigin = import.meta.env.VITE_API_ORIGIN?.trim();

export const api = axios.create({
  baseURL: apiOrigin ? new URL("/api", apiOrigin).href : "/api",
  timeout: 8000,
});
