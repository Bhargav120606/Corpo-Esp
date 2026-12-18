// The view of each app in registry.js.
import SendMessage from './SendMessage.jsx';
import Campaigns from './Campaigns.jsx';
import HtmlViewer from './HtmlViewer.jsx';
import Mail from './Mail.jsx';
import Notepad from './Notepad.jsx';
import ScanOS from './ScanOS.jsx';
import SubmitSpam from './SubmitSpam.jsx';
import Terminal from './Terminal.jsx';
import ThorBrowser from './ThorBrowser.jsx';
import { CasesApp, InterviewApp, LockerApp, OfficeApp, ReplayApp, SecurityApp } from './wrappers.jsx';

export const VIEWS = {
  html: HtmlViewer,
  mail: Mail,
  sendmsg: SendMessage,
  'submit-spam': SubmitSpam,
  thor: ThorBrowser,
  campaigns: Campaigns,
  cases: CasesApp,
  locker: LockerApp,
  replay: ReplayApp,
  office: OfficeApp,
  interview: InterviewApp,
  security: SecurityApp,
  scanos: ScanOS,
  terminal: Terminal,
  notepad: Notepad,
};
