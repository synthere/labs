import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

export async function getAiEmployeeSourceType(employeeId: string): Promise<string | null> {
  const id = employeeId.trim();
  if (!id) {
    return null;
  }
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('ai_employees')
    .select('source_type')
    .eq('id', id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return (data as { source_type?: string }).source_type ?? null;
}
