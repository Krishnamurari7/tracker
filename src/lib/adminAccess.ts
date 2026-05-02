export function profileIsStaff(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'super_admin';
}
