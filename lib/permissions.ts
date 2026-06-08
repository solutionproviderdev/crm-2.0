/**
 * Central definition of all CRM pages and their sub-actions.
 * This drives the permissions UI (toggles) and middleware route guards.
 * Admin uses this to define what each Role can access.
 */
export const ALL_PERMISSIONS = [
  {
    resource: "Dashboard",
    actions: ["CRE View", "Sales View", "Admin View"],
  },
  {
    resource: "CRE - Lead",
    actions: ["Lead Center", "Lead Management", "Follow Up"],
  },
  {
    resource: "Sales",
    actions: ["Lead Center", "Meeting Schedule", "Meeting History"],
  },
  {
    resource: "User",
    actions: ["All Users", "Create User", "Departments", "Roles"],
  },
  {
    resource: "Workspace",
    actions: ["Inbox", "My Tasks", "Follow Ups", "Assignments", "Support Requests"],
  },
  {
    resource: "Calendar",
    actions: ["View Calendar"],
  },
  {
    resource: "Reminders",
    actions: ["View Reminders"],
  },
  {
    resource: "Meetings",
    actions: ["Daily Meetings", "Meeting History"],
  },
  {
    resource: "Reports",
    actions: ["Lifecycle Report", "Sales Report", "Lead Report", "Finance Report"],
  },
  {
    resource: "Utility",
    actions: ["Map Data", "Text Messages"],
  },
  {
    resource: "Pipelines",
    actions: ["Lead Pipeline", "Client Pipeline", "Project Pipeline"],
  },
  {
    resource: "Settings",
    actions: ["Company Settings", "Pipeline Settings", "Status Transitions", "Text Message Integrations"],
  },
  {
    resource: "Transform Studio",
    actions: ["Use Transform Studio", "Review & Approve Jobs", "Admin"],
  },
  {
    resource: "Quotations",
    actions: ["Create Quotation", "View Quotations"],
  },
  {
    resource: "Payments",
    actions: ["Manage Payments"],
  },
  {
    resource: "Products",
    actions: ["Manage Products", "View Products"],
  },
] as const;

export type PermissionResource = (typeof ALL_PERMISSIONS)[number]["resource"];
export type PermissionMap = Record<string, Record<string, boolean>>;

export interface PermissionRoute {
  path: string;
  exact?: boolean;
}

/** Routes that ALL authenticated users can access regardless of permissions */
export const PUBLIC_DASHBOARD_ROUTES: PermissionRoute[] = [
  { path: "/dashboard" },
  { path: "/chat" },
  { path: "/settings", exact: true },
  { path: "/settings/profile" },
  { path: "/settings/security" },
];

/**
 * Routes that are permission-GATED (access requires the mapped permission).
 * Values must exactly match the Next.js app/(protected) route prefixes.
 */
export const PERMISSION_ROUTE_MAP: Record<string, PermissionRoute[]> = {
  // Dashboard views
  "Dashboard:CRE View": [{ path: "/dashboard" }],
  "Dashboard:Sales View": [{ path: "/dashboard" }],
  "Dashboard:Admin View": [{ path: "/dashboard" }],
  // User management
  "User:All Users":         [{ path: "/users" }],
  "User:Create User":       [{ path: "/users/new" }],
  "User:Departments":       [{ path: "/users/departments" }],
  "User:Roles":             [{ path: "/users/roles" }],
  // Workspace
  "Workspace:Inbox":        [{ path: "/workspace", exact: true }, { path: "/workspace/inbox" }],
  "Workspace:My Tasks":     [{ path: "/workspace", exact: true }, { path: "/workspace/my-tasks" }],
  "Workspace:Follow Ups":   [{ path: "/workspace", exact: true }, { path: "/workspace/follow-ups" }],
  "Workspace:Assignments":  [{ path: "/workspace", exact: true }, { path: "/workspace/assignments" }],
  "Workspace:Support Requests": [{ path: "/workspace", exact: true }, { path: "/workspace/support-requests" }],
  // CRE Lead access
  "CRE - Lead:Lead Center": [{ path: "/leads" }],
  "CRE - Lead:Lead Management": [{ path: "/leads" }],
  // NOTE: "CRE - Lead:Follow Up" governs follow-up creation/operations.
  // Page access for /reminders is controlled by "Reminders:View Reminders".
  // Sales
  "Sales:Lead Center":      [{ path: "/leads" }],
  "Sales:Meeting Schedule": [{ path: "/meetings/slots" }],
  "Sales:Meeting History": [{ path: "/calendar" }],
  // Meetings
  "Meetings:Daily Meetings":[{ path: "/meetings/slots" }],
  "Meetings:Meeting History": [{ path: "/calendar" }],
  // Reports
  "Reports:Lifecycle Report": [{ path: "/reports" }],
  "Reports:Sales Report":   [{ path: "/reports" }, { path: "/reports/sales" }],
  "Reports:Lead Report":    [{ path: "/reports" }, { path: "/reports/leads" }],
  "Reports:Finance Report": [{ path: "/reports" }, { path: "/reports/finance" }],
  // Utility
  "Utility:Map Data":       [{ path: "/utility/map" }],
  "Utility:Text Messages":  [{ path: "/utility/text-messages" }],
  // Pipelines
  "Pipelines:Lead Pipeline": [{ path: "/pipeline", exact: true }, { path: "/pipeline/leads" }],
  "Pipelines:Client Pipeline": [{ path: "/clients" }, { path: "/pipeline/clients" }],
  "Pipelines:Project Pipeline": [{ path: "/projects" }, { path: "/pipeline/projects" }],
  // Calendar and reminders
  "Calendar:View Calendar": [{ path: "/calendar" }],
  "Reminders:View Reminders": [{ path: "/reminders" }],
  // Settings
  "Settings:Company Settings": [{ path: "/settings/company" }],
  "Settings:Pipeline Settings": [{ path: "/settings/pipeline" }, { path: "/settings/sources" }],
  "Settings:Status Transitions": [{ path: "/settings/status-transitions" }],
  "Settings:Text Message Integrations": [{ path: "/settings/text-message-integrations" }],
  // Quotations
  "Quotations:Create Quotation": [{ path: "/quotations" }],
  "Quotations:View Quotations": [{ path: "/quotations" }],
  // Payments
  "Payments:Manage Payments": [{ path: "/payments" }],
  // Products
  "Products:Manage Products": [{ path: "/products" }],
  "Products:View Products": [{ path: "/products" }],
  // Transform Studio
  "Transform Studio:Use Transform Studio": [{ path: "/transform" }],
  "Transform Studio:Review & Approve Jobs": [{ path: "/transform" }],
  "Transform Studio:Admin": [{ path: "/transform" }, { path: "/settings/ai-providers" }],
};

/** Build a flat set of allowed route entries from a permissions map */
export function getAllowedRoutes(permissions: PermissionMap): PermissionRoute[] {
  const routes = new Map<string, PermissionRoute>();
  for (const route of PUBLIC_DASHBOARD_ROUTES) {
    routes.set(`${route.path}:${route.exact ? "exact" : "prefix"}`, route);
  }

  for (const [resource, actions] of Object.entries(permissions)) {
    for (const [action, allowed] of Object.entries(actions)) {
      if (allowed) {
        const key = `${resource}:${action}`;
        const routeEntries = PERMISSION_ROUTE_MAP[key] ?? [];
        for (const route of routeEntries) {
          routes.set(`${route.path}:${route.exact ? "exact" : "prefix"}`, route);
        }
      }
    }
  }

  return Array.from(routes.values());
}

/** Check if a given path is permitted by a permissions map */
export function isRouteAllowed(
  pathname: string,
  permissions: PermissionMap,
  isAdmin: boolean
): boolean {
  if (isAdmin) return true;
  const allowedRoutes = getAllowedRoutes(permissions);
  return allowedRoutes.some((route) => {
    const normalized = route.path.endsWith("/") ? route.path.slice(0, -1) : route.path;
    if (route.exact) return pathname === normalized;
    return pathname === normalized || pathname.startsWith(`${normalized}/`);
  });
}
