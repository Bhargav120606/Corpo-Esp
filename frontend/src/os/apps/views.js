// The view of each app in registry.js.
import { BoardApp, CasesApp, InterviewApp, LockerApp, OfficeApp, ReplayApp, SecurityApp } from './wrappers.jsx';

export const VIEWS = {
  cases: CasesApp,
  locker: LockerApp,
  board: BoardApp,
  replay: ReplayApp,
  office: OfficeApp,
  interview: InterviewApp,
  security: SecurityApp,
};
