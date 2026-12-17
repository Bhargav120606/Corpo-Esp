// The view of each app in registry.js.
import Campaigns from './Campaigns.jsx';
import Mail from './Mail.jsx';
import Notepad from './Notepad.jsx';
import Terminal from './Terminal.jsx';
import { BoardApp, CasesApp, InterviewApp, LockerApp, OfficeApp, ReplayApp, SecurityApp } from './wrappers.jsx';

export const VIEWS = {
  mail: Mail,
  campaigns: Campaigns,
  cases: CasesApp,
  locker: LockerApp,
  board: BoardApp,
  replay: ReplayApp,
  office: OfficeApp,
  interview: InterviewApp,
  security: SecurityApp,
  terminal: Terminal,
  notepad: Notepad,
};
