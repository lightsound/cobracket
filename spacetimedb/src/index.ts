import { spacetimedb } from "./schema";

export default spacetimedb;
export { bindIdentity, currentOrganizer, sessionState } from "./auth";
export { generateBracket, publishTournament, reportResult } from "./bracket";
export { suggestDisciplines } from "./disciplines";
export {
  addParticipant,
  addParticipants,
  removeParticipant,
  renameParticipant,
  reorderSeeding,
} from "./roster";
export { seedModuleSecret } from "./secret";
export { sharedMatches, sharedParticipants, sharedResults, sharedTournament } from "./share";
export {
  createTournament,
  deleteTournament,
  myTournaments,
  organizerMatches,
  organizerParticipants,
  organizerResults,
  organizerScoreChanges,
  organizerTournament,
  updateTournament,
} from "./tournaments";
