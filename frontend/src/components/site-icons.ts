import {
  BookOpen,
  Check,
  CodeXml,
  Copy,
  Database,
  FileText,
  Play,
} from "lucide-react";

/**
 * One icon for each thing the site names, wherever it appears: the Demo button and the Demo
 * link in the navigation both use `demo`, so a meaning never has two pictures.
 */
export const ICONS = {
  project: BookOpen,
  demo: Play,
  paper: FileText,
  code: CodeXml,
  dataset: Database,
  copy: Copy,
  copied: Check,
} as const;
