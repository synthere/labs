export type StaffingEmployeeIdRow = {
  ai_employee_id: string | null;
};

/**
 * Count unique non-empty AI employee ids from staffing contract rows.
 */
export function countUniqueStaffingEmployees(rows: StaffingEmployeeIdRow[] | null | undefined): number {
  return new Set(
    (rows ?? [])
      .map((row) => row.ai_employee_id)
      .filter((employeeId): employeeId is string => typeof employeeId === 'string' && employeeId.length > 0),
  ).size;
}
