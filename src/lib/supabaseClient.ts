/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMMS Supabase Client Integration
 * Connects directly to Supabase PostgreSQL for Realtime Data Synchronization,
 * CRUD Operations on Machines, Work Orders, Repair Requests, Spare Parts, PM Plans.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { 
  Machine, 
  RepairRequest, 
  WorkOrder, 
  SparePart, 
  PreventiveMaintenance, 
  MaintenanceSchedule, 
  User, 
  SpareTransaction,
  SystemNotification,
  AuditLog
} from '../types';

// Default Supabase Configuration provided by User
const DEFAULT_SUPABASE_URL = 'https://btrbgqysvsjtfmxlppvo.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ0cmJncXlzdnNqdGZteGxwcHZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc2MjEwMDksImV4cCI6MjEwMzE5NzAwOX0._MsHa2NyMmy7p5Q4-RTCsXs-Um4R8Z_SyVonqEcLWQo';

// Read from env or fallback to provided credentials
export const SUPABASE_URL = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_URL) 
  || DEFAULT_SUPABASE_URL;

export const SUPABASE_ANON_KEY = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_ANON_KEY) 
  || DEFAULT_SUPABASE_ANON_KEY;

// Create singleton Supabase Client
export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    }
  }
});

/**
 * Test Supabase Connection & Latency
 */
export async function testSupabaseConnection(): Promise<{ 
  connected: boolean; 
  latencyMs: number; 
  tablesFound: string[]; 
  error?: string 
}> {
  const startTime = Date.now();
  const tablesFound: string[] = [];

  try {
    // Probe primary tables
    const [mRes, rRes, uRes] = await Promise.allSettled([
      supabase.from('machines').select('id', { count: 'exact', head: true }),
      supabase.from('repair_requests').select('id', { count: 'exact', head: true }),
      supabase.from('departments').select('id', { count: 'exact', head: true })
    ]);

    if (mRes.status === 'fulfilled' && !mRes.value.error) tablesFound.push('machines');
    if (rRes.status === 'fulfilled' && !rRes.value.error) tablesFound.push('repair_requests');
    if (uRes.status === 'fulfilled' && !uRes.value.error) tablesFound.push('departments');

    const latencyMs = Date.now() - startTime;
    return {
      connected: true,
      latencyMs,
      tablesFound
    };
  } catch (err: any) {
    return {
      connected: false,
      latencyMs: Date.now() - startTime,
      tablesFound: [],
      error: err.message || 'Connection failed'
    };
  }
}

// -------------------------------------------------------------
// MACHINES MAPPERS & CRUD
// -------------------------------------------------------------

export function mapMachineFromDb(row: any): Machine {
  return {
    id: row.id,
    name: row.name,
    typeId: row.type_id || 'MT-01',
    categoryName: row.category_name,
    departmentId: row.department_id || 'DEP-01',
    departmentName: row.department_name,
    location: row.location || '',
    brand: row.brand || '',
    model: row.model || '',
    startDate: row.ready_date || row.start_date || new Date().toISOString().slice(0, 10),
    imageUrl: row.image_url || '',
    status: row.status || 'Operational',
    isActive: row.is_active !== false,
    isLeased: row.is_leased === true,
    currentCustomer: row.current_customer || '',
    currentSite: row.current_site || ''
  };
}

export function mapMachineToDb(m: Machine) {
  return {
    id: m.id,
    name: m.name,
    type_id: m.typeId,
    department_id: m.departmentId,
    location: m.location,
    brand: m.brand || null,
    model: m.model || null,
    ready_date: m.startDate,
    image_url: m.imageUrl || null,
    status: m.status,
    is_active: m.isActive !== false,
    is_leased: m.isLeased === true,
    current_customer: m.currentCustomer || null,
    current_site: m.currentSite || null,
    updated_at: new Date().toISOString()
  };
}

export async function fetchMachinesFromSupabase(): Promise<Machine[]> {
  try {
    const { data, error } = await supabase
      .from('machines')
      .select('*')
      .order('id', { ascending: true });
    
    if (error) throw error;
    if (!data) return [];
    return data.map(mapMachineFromDb);
  } catch (err) {
    console.warn('[Supabase] fetchMachines error:', err);
    return [];
  }
}

export async function saveMachineToSupabase(m: Machine): Promise<boolean> {
  try {
    const payload = mapMachineToDb(m);
    const { error } = await supabase
      .from('machines')
      .upsert(payload, { onConflict: 'id' });
    if (error) throw error;
    return true;
  } catch (err) {
    console.warn('[Supabase] saveMachine error:', err);
    return false;
  }
}

export async function deleteMachineFromSupabase(id: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('machines').delete().eq('id', id);
    if (error) throw error;
    return true;
  } catch (err) {
    console.warn('[Supabase] deleteMachine error:', err);
    return false;
  }
}

// -------------------------------------------------------------
// REPAIR REQUESTS MAPPERS & CRUD
// -------------------------------------------------------------

export function mapRepairRequestFromDb(row: any): RepairRequest {
  return {
    id: row.id,
    requestDate: row.request_date,
    requestTime: row.request_time ? row.request_time.slice(0, 5) : '08:00',
    requesterName: row.requester_name,
    departmentId: row.department_id || 'DEP-01',
    machineId: row.machine_id,
    symptom: row.symptom,
    priority: row.priority || 'Medium',
    status: row.status || 'รอรับงาน',
    statusDetailed: row.status_detailed || 'รอรับงาน',
    assignedTechnicianName: row.assigned_technician_name,
    attachmentUrl: row.attachment_url,
    attachmentType: row.attachment_type || 'image'
  };
}

export function mapRepairRequestToDb(r: RepairRequest) {
  return {
    id: r.id,
    request_date: r.requestDate,
    request_time: r.requestTime ? `${r.requestTime}:00` : '08:00:00',
    requester_name: r.requesterName,
    department_id: r.departmentId,
    machine_id: r.machineId,
    symptom: r.symptom,
    priority: r.priority,
    status: r.status,
    status_detailed: r.statusDetailed || 'รอรับงาน',
    assigned_technician_name: r.assignedTechnicianName || null,
    attachment_url: r.attachmentUrl || null,
    attachment_type: r.attachmentType || 'image',
    updated_at: new Date().toISOString()
  };
}

export async function fetchRepairRequestsFromSupabase(): Promise<RepairRequest[]> {
  try {
    const { data, error } = await supabase
      .from('repair_requests')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    if (!data) return [];
    return data.map(mapRepairRequestFromDb);
  } catch (err) {
    console.warn('[Supabase] fetchRepairRequests error:', err);
    return [];
  }
}

export async function saveRepairRequestToSupabase(r: RepairRequest): Promise<boolean> {
  try {
    const payload = mapRepairRequestToDb(r);
    const { error } = await supabase
      .from('repair_requests')
      .upsert(payload, { onConflict: 'id' });
    if (error) throw error;
    return true;
  } catch (err) {
    console.warn('[Supabase] saveRepairRequest error:', err);
    return false;
  }
}

// -------------------------------------------------------------
// WORK ORDERS MAPPERS & CRUD
// -------------------------------------------------------------

export function mapWorkOrderFromDb(row: any): WorkOrder {
  return {
    id: row.id,
    requestId: row.request_id,
    startDate: row.start_date,
    startTime: row.start_time ? row.start_time.slice(0, 5) : '08:00',
    endDate: row.end_date,
    endTime: row.end_time ? row.end_time.slice(0, 5) : undefined,
    responsibleTechId: row.responsible_tech_id || 'USR-003',
    technicianTeam: Array.isArray(row.technician_team) ? row.technician_team : [],
    symptomDiagnosed: row.symptom_diagnosed || '',
    causeAnalysis: row.cause_analysis || '',
    solutionDetails: row.solution_details || '',
    repairResult: row.repair_result || 'กลับมาใช้งานได้ปกติ',
    usedSpareParts: Array.isArray(row.used_spare_parts) ? row.used_spare_parts : [],
    manHours: parseFloat(row.man_hours) || 0,
    totalSpareCost: parseFloat(row.total_spare_cost) || 0,
    otherCost: parseFloat(row.other_cost) || 0,
    statusDetailed: row.status_detailed || 'รับงานแล้ว'
  };
}

export function mapWorkOrderToDb(w: WorkOrder) {
  return {
    id: w.id,
    request_id: w.requestId,
    machine_id: 'MC-CUT-001', // Fallback or linked
    start_date: w.startDate,
    start_time: w.startTime ? `${w.startTime}:00` : '08:00:00',
    end_date: w.endDate || null,
    end_time: w.endTime ? `${w.endTime}:00` : null,
    responsible_tech_id: w.responsibleTechId || null,
    responsible_tech_name: 'ช่างเทคนิคผู้รับผิดชอบ',
    technician_team: w.technicianTeam || [],
    status_detailed: w.statusDetailed || 'รับงานแล้ว',
    symptom_diagnosed: w.symptomDiagnosed || '-',
    cause_analysis: w.causeAnalysis || '-',
    solution_details: w.solutionDetails || '-',
    repair_result: w.repairResult || 'กลับมาใช้งานได้ปกติ',
    man_hours: w.manHours || 0,
    total_spare_cost: w.totalSpareCost || 0,
    other_cost: w.otherCost || 0,
    updated_at: new Date().toISOString()
  };
}

export async function fetchWorkOrdersFromSupabase(): Promise<WorkOrder[]> {
  try {
    const { data, error } = await supabase
      .from('work_orders')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    if (!data) return [];
    return data.map(mapWorkOrderFromDb);
  } catch (err) {
    console.warn('[Supabase] fetchWorkOrders error:', err);
    return [];
  }
}

export async function saveWorkOrderToSupabase(w: WorkOrder): Promise<boolean> {
  try {
    const payload = mapWorkOrderToDb(w);
    const { error } = await supabase
      .from('work_orders')
      .upsert(payload, { onConflict: 'id' });
    if (error) throw error;
    return true;
  } catch (err) {
    console.warn('[Supabase] saveWorkOrder error:', err);
    return false;
  }
}

// -------------------------------------------------------------
// SPARE PARTS CRUD
// -------------------------------------------------------------

export function mapSparePartFromDb(row: any): SparePart {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    quantity: row.quantity || 0,
    minQuantity: row.min_quantity || 0,
    unit: row.unit || 'ชิ้น',
    unitPrice: parseFloat(row.unit_price) || 0
  };
}

export function mapSparePartToDb(p: SparePart) {
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    quantity: p.quantity,
    min_quantity: p.minQuantity,
    unit: p.unit,
    unit_price: p.unitPrice,
    updated_at: new Date().toISOString()
  };
}

export async function fetchSparePartsFromSupabase(): Promise<SparePart[]> {
  try {
    const { data, error } = await supabase
      .from('spare_parts')
      .select('*')
      .order('id', { ascending: true });
    
    if (error) throw error;
    if (!data) return [];
    return data.map(mapSparePartFromDb);
  } catch (err) {
    console.warn('[Supabase] fetchSpareParts error:', err);
    return [];
  }
}

export async function saveSparePartToSupabase(p: SparePart): Promise<boolean> {
  try {
    const payload = mapSparePartToDb(p);
    const { error } = await supabase
      .from('spare_parts')
      .upsert(payload, { onConflict: 'id' });
    if (error) throw error;
    return true;
  } catch (err) {
    console.warn('[Supabase] saveSparePart error:', err);
    return false;
  }
}

// -------------------------------------------------------------
// PREVENTIVE MAINTENANCE & USERS CRUD
// -------------------------------------------------------------

export async function fetchPMPlansFromSupabase(): Promise<PreventiveMaintenance[]> {
  try {
    const { data, error } = await supabase
      .from('preventive_maintenance')
      .select('*')
      .order('id', { ascending: true });
    
    if (error) throw error;
    if (!data) return [];
    return data.map(row => ({
      id: row.id,
      machineId: row.machine_id,
      planName: row.plan_name,
      frequency: row.frequency,
      frequencyDays: row.frequency_days,
      lastDoneDate: row.last_done_date,
      nextDueDate: row.next_due_date,
      assignedTeam: row.assigned_team || '',
      checklist: Array.isArray(row.checklist) ? row.checklist : []
    }));
  } catch (err) {
    console.warn('[Supabase] fetchPMPlans error:', err);
    return [];
  }
}

export async function fetchUsersFromSupabase(): Promise<User[]> {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .order('id', { ascending: true });
    
    if (error) throw error;
    if (!data) return [];
    return data.map(row => ({
      id: row.id,
      username: row.username,
      name: row.name,
      department: row.department_id || 'ฝ่ายช่าง',
      position: row.position || 'พนักงาน',
      role: row.role || 'User',
      isActive: row.is_active !== false
    }));
  } catch (err) {
    console.warn('[Supabase] fetchUsers error:', err);
    return [];
  }
}

// -------------------------------------------------------------
// BATCH PUSH / PULL & REALTIME SYNCHRONIZATION
// -------------------------------------------------------------

export interface AppSyncData {
  users?: User[];
  machines?: Machine[];
  repairRequests?: RepairRequest[];
  workOrders?: WorkOrder[];
  spareParts?: SparePart[];
  pmPlans?: PreventiveMaintenance[];
  pmSchedules?: MaintenanceSchedule[];
  notifications?: SystemNotification[];
  auditLogs?: AuditLog[];
}

/**
 * Realtime Subscription for Postgres Changes across CMMS Tables
 */
export function setupSupabaseRealtime(onTableChange: (payload: any) => void): () => void {
  try {
    const channel = supabase
      .channel('cmms-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'machines' },
        (payload) => onTableChange(payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'repair_requests' },
        (payload) => onTableChange(payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'work_orders' },
        (payload) => onTableChange(payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'spare_parts' },
        (payload) => onTableChange(payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'users' },
        (payload) => onTableChange(payload)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  } catch (err) {
    console.warn('[Supabase Realtime] Setup channel failed:', err);
    return () => {};
  }
}

/**
 * Push all active in-memory / local state datasets to Supabase tables
 */
export async function pushAllToSupabase(data: AppSyncData): Promise<{
  success: boolean;
  insertedCounts: Record<string, number>;
  errors: string[];
}> {
  const insertedCounts: Record<string, number> = {};
  const errors: string[] = [];

  // 1. Machines
  if (data.machines && data.machines.length > 0) {
    try {
      const payload = data.machines.map(mapMachineToDb);
      const { error } = await supabase.from('machines').upsert(payload, { onConflict: 'id' });
      if (error) errors.push(`Machines: ${error.message}`);
      else insertedCounts['machines'] = payload.length;
    } catch (e: any) {
      errors.push(`Machines: ${e.message}`);
    }
  }

  // 2. Repair Requests
  if (data.repairRequests && data.repairRequests.length > 0) {
    try {
      const payload = data.repairRequests.map(mapRepairRequestToDb);
      const { error } = await supabase.from('repair_requests').upsert(payload, { onConflict: 'id' });
      if (error) errors.push(`Repair Requests: ${error.message}`);
      else insertedCounts['repair_requests'] = payload.length;
    } catch (e: any) {
      errors.push(`Repair Requests: ${e.message}`);
    }
  }

  // 3. Work Orders
  if (data.workOrders && data.workOrders.length > 0) {
    try {
      const payload = data.workOrders.map(mapWorkOrderToDb);
      const { error } = await supabase.from('work_orders').upsert(payload, { onConflict: 'id' });
      if (error) errors.push(`Work Orders: ${error.message}`);
      else insertedCounts['work_orders'] = payload.length;
    } catch (e: any) {
      errors.push(`Work Orders: ${e.message}`);
    }
  }

  // 4. Spare Parts
  if (data.spareParts && data.spareParts.length > 0) {
    try {
      const payload = data.spareParts.map(mapSparePartToDb);
      const { error } = await supabase.from('spare_parts').upsert(payload, { onConflict: 'id' });
      if (error) errors.push(`Spare Parts: ${error.message}`);
      else insertedCounts['spare_parts'] = payload.length;
    } catch (e: any) {
      errors.push(`Spare Parts: ${e.message}`);
    }
  }

  return {
    success: errors.length === 0,
    insertedCounts,
    errors
  };
}

/**
 * Pull all data from Supabase tables
 */
export async function pullAllFromSupabase(): Promise<{
  hasData: boolean;
  data: AppSyncData;
  error?: string;
}> {
  try {
    const [m, r, w, s, u, p] = await Promise.all([
      fetchMachinesFromSupabase(),
      fetchRepairRequestsFromSupabase(),
      fetchWorkOrdersFromSupabase(),
      fetchSparePartsFromSupabase(),
      fetchUsersFromSupabase(),
      fetchPMPlansFromSupabase()
    ]);

    const hasData = m.length > 0 || r.length > 0 || w.length > 0 || s.length > 0;
    return {
      hasData,
      data: {
        machines: m.length > 0 ? m : undefined,
        repairRequests: r.length > 0 ? r : undefined,
        workOrders: w.length > 0 ? w : undefined,
        spareParts: s.length > 0 ? s : undefined,
        users: u.length > 0 ? u : undefined,
        pmPlans: p.length > 0 ? p : undefined
      }
    };
  } catch (err: any) {
    return {
      hasData: false,
      data: {},
      error: err.message
    };
  }
}
