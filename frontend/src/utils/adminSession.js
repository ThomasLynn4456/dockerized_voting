import { createContext } from "react";

export const AdminSessionContext = createContext(null);

let candidateDraft;

export function saveCandidateDraft(email, editor) {
  candidateDraft = { email, editor };
}

export function readCandidateDraft(email) {
  return candidateDraft && candidateDraft.email === email ? candidateDraft.editor : null;
}

export function clearCandidateDraft() {
  candidateDraft = undefined;
}
