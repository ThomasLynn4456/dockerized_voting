import apiFetch from "../services/apiFetch";
export async function fetchCurrentStudent() {
  try {
    sessionStorage.removeItem("voting_welcome_draft");
    localStorage.removeItem("univote_logged_student");
  } catch {
    // The server session is available even when browser storage is disabled.
  }
  const response = await apiFetch("/api/voters/me", { credentials: "include" });
  if (!response.ok) {
    throw new Error("Could not check the student session. Please try again.");
  }
  const student = await response.json();
  return student.authenticated ? student : null;
}

export async function logoutStudent() {
  const response = await apiFetch("/api/voters/logout", {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Could not log out. Please try again.");
  }
}
