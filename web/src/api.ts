import axios from "axios";
import { apiUrl } from "./api-origin";

// The free hosted API sleeps when idle and can take about a minute to answer
// its first request. Screens explain a long wait with useIsSlow.
const wakeUpTimeout = 75_000;

export const api = axios.create({ baseURL: apiUrl, timeout: wakeUpTimeout });
