export const USER_ROLES = {
  CITIZEN: "citizen",
  DEPARTMENT_OFFICER: "department_officer",
  ADMIN: "admin",
};

export const roleLabels = {
  [USER_ROLES.CITIZEN]: "Citizen",
  [USER_ROLES.DEPARTMENT_OFFICER]: "Department Officer",
  [USER_ROLES.ADMIN]: "Admin",
};

export const getDashboardPathByRole = (role) => {
  switch (role) {
    case USER_ROLES.ADMIN:
      return "/admin-dashboard";
    case USER_ROLES.DEPARTMENT_OFFICER:
      return "/department-dashboard";
    case USER_ROLES.CITIZEN:
    default:
      return "/dashboard";
  }
};

export const getPostAuthPath = (role, from) =>
  role === USER_ROLES.CITIZEN && from?.pathname === "/report-issue"
    ? "/report-issue"
    : getDashboardPathByRole(role);
