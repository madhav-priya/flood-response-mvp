export const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

async function request(path, options = {}) {
  const method = options.method || "GET";
  const headers = { ...options.headers };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch {
    throw new Error(
      `Could not connect to the API at ${API_URL}. Check that the backend is running.`,
    );
  }

  const contentType = response.headers.get("content-type") || "";
  let payload = null;
  if (response.status !== 204) {
    try {
      payload = contentType.includes("application/json")
        ? await response.json()
        : await response.text();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const detail = payload?.detail ?? payload;
    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg || JSON.stringify(item)).join("; ")
      : typeof detail === "string"
        ? detail
        : `Request failed with status ${response.status}.`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return payload;
}

function incidentPath(id, suffix = "") {
  return `/incidents/${encodeURIComponent(id)}${suffix}`;
}

export function getScenarios() {
  return request("/scenarios");
}

export function listIncidents() {
  return request("/incidents");
}

export function createIncident(payload) {
  return request("/incidents", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getIncident(id) {
  return request(incidentPath(id));
}

export function runTriage(id) {
  return request(incidentPath(id, "/triage"), { method: "POST" });
}

export function submitReview(id, payload) {
  return request(incidentPath(id, "/review"), {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function computePlan(id) {
  return request(incidentPath(id, "/plan"), { method: "POST" });
}

export function getGraph() {
  return request("/graph");
}

export function getDemoPreview() {
  return request("/demo-preview");
}

export function runEvaluation() {
  return request("/evaluation/run", { method: "POST" });
}

export function getLatestEvaluation() {
  return request("/evaluation/latest");
}

export function getAudit(id) {
  return request(incidentPath(id, "/audit"));
}
