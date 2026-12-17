// The view of each app in registry.js.
import Campaigns from './Campaigns.jsx';
import HtmlViewer from './HtmlViewer.jsx';
import Mail from './Mail.jsx';
import Notepad from './Notepad.jsx';
import SubmitSpam from './SubmitSpam.jsx';
import Terminal from './Terminal.jsx';
import ThorBrowser from './ThorBrowser.jsx';
import { BoardApp, CasesApp, InterviewApp, LockerApp, OfficeApp, ReplayApp, SecurityApp } from './wrappers.jsx';

export const VIEWS = {
  html: HtmlViewer,
  mail: Mail,
  'submit-spam': SubmitSpam,
  thor: ThorBrowser,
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
