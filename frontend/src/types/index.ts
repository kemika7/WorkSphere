export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high" | "urgent";

export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  role: string;
  title: string | null;
  created_at: string;
  email_verified?: boolean;
}

export interface SessionInfo {
  session_id: string;
  user_agent: string | null;
  ip: string | null;
  created_at: string;
  expires_at: string;
  current: boolean;
}

export interface RolePermissions {
  role: string;
  permissions: string[];
}

export type OtpPurpose = "register" | "password_reset" | "2fa";

export interface OtpVerifyResponse {
  verified: boolean;
  reset_token: string | null;
  tokens: TokenPair | null;
  user: User | null;
}

export interface Task {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assignee_id: string | null;
  reporter_id: string | null;
  due_date: string | null;
  position: number;
  tags: string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  team_id: string;
  name: string;
  slug: string;
  description: string | null;
  status: string;
  repo_url: string | null;
  created_at: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
  session_id?: string | null;
}

export interface AuthResponse {
  user: User;
  tokens: TokenPair;
}

export interface AIScore {
  user_id: string;
  productivity: number;
  collaboration: number;
  efficiency: number;
  burnout_risk: number;
  trend: "improving" | "stable" | "declining";
  metrics: {
    completed: number;
    in_flight: number;
    overdue: number;
    commits: number;
    prs: number;
  };
  window_days: number;
}

export interface TeamScore extends AIScore {
  name: string;
  avatar_url: string | null;
  title: string | null;
}

export interface ProjectSummary {
  project_id: string;
  window_days: number;
  data_available: boolean;
  tasks: {
    completed: number;
    in_progress: number;
    todo: number;
    overdue: number;
    total: number;
  };
  git: {
    commits: number;
    prs: number;
    branches: number;
    contributors: number;
    total: number;
  };
  repo_connected: boolean;
}

export interface ProjectTrendPoint {
  date: string;
  completed: number;
  commits: number;
}

export interface ProjectContributor {
  user_id: string;
  completed: number;
  commits: number;
  prs: number;
}

export interface ProjectAnalytics {
  summary: ProjectSummary;
  trend: ProjectTrendPoint[];
  contributors: ProjectContributor[];
}

export interface ProjectAIScore {
  project_id: string;
  window_days: number;
  data_available: boolean;
  reason?: string;
  productivity?: number;
  collaboration?: number;
  efficiency?: number;
  burnout_risk?: number;
  trend?: "improving" | "stable" | "declining";
  tasks?: ProjectSummary["tasks"];
  git?: ProjectSummary["git"];
}

export interface ProjectInsights {
  data_available: boolean;
  summary: string;
  recommendations: string[];
  score?: ProjectAIScore;
}

export interface GitEvent {
  id: string;
  user_id: string;
  author_name: string | null;
  author_avatar: string | null;
  type: "commit" | "pr" | "branch" | string;
  repo: string;
  branch: string | null;
  sha: string | null;
  title: string | null;
  url: string | null;
  occurred_at: string;
}

export interface NotificationItem {
  id: string;
  type: "info" | "success" | "warning" | "error" | string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
}

export interface IntegrationsStatus {
  github: { configured: boolean };
}

export interface GitHubConnection {
  configured: boolean;
  oauth_configured?: boolean;
  connected: boolean;
  provider: "github";
  handle: string | null;
  linked_at: string | null;
}

export interface GitHubRepo {
  id: number;
  full_name: string;
  private: boolean;
  default_branch: string;
  pushed_at: string | null;
  html_url: string | null;
  description: string | null;
}

export interface SyncResult {
  repo: string;
  commits: number;
  prs: number;
  branches: number;
}
