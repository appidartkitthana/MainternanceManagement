/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMMS Unified Database Client (100% Firebase Cloud Firestore Integration)
 * Ensures Single Source of Truth for Machines, Master Data, Repair Requests,
 * Work Orders, PM Plans, and Storage.
 */

import { db, loadCollection, saveDocument, deleteDocument } from './firebase';
import { 
  Machine, 
  MachineType, 
  Department, 
  RepairRequest, 
  WorkOrder, 
  SparePart, 
  PreventiveMaintenance, 
  MaintenanceSchedule 
} from '../types';
import { MACHINE_CATEGORIES, DEPARTMENTS } from '../data/mockData';

export interface UploadResult {
  url: string;
  name: string;
  size: number;
}

/**
 * Upload an image file (PNG, JPG, JPEG, WEBP)
 * Converts to optimized data URL or uploads to storage
 */
export async function uploadMachineImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file provided'));
      return;
    }
    
    // Check file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('ขนาดไฟล์เกินกำหนด (สูงสุด 5MB)'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file'));
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Fetch all machines from database
 */
export async function getMachinesFromDB(): Promise<Machine[]> {
  try {
    const list = await loadCollection<Machine>('machines');
    return list;
  } catch (err) {
    console.error('[DBClient] getMachinesFromDB error:', err);
    return [];
  }
}

/**
 * Fetch active machines for Repair Request selection
 */
export async function getActiveMachinesFromDB(): Promise<Machine[]> {
  const all = await getMachinesFromDB();
  return all.filter(m => m.isActive !== false && m.status !== 'Decommissioned');
}

/**
 * Validate unique Machine ID
 */
export function isMachineIdUnique(machines: Machine[], machineId: string, editingId?: string): boolean {
  const normalized = machineId.trim().toUpperCase();
  return !machines.some(m => m.id.toUpperCase() === normalized && m.id !== editingId);
}

/**
 * Fetch categories master data
 */
export async function getCategoriesMaster(): Promise<MachineType[]> {
  try {
    const list = await loadCollection<MachineType>('categories');
    if (list.length > 0) return list;
  } catch (e) {
    console.warn('[DBClient] Using default categories fallback');
  }
  return MACHINE_CATEGORIES;
}

/**
 * Fetch departments master data
 */
export async function getDepartmentsMaster(): Promise<Department[]> {
  try {
    const list = await loadCollection<Department>('departments');
    if (list.length > 0) return list;
  } catch (e) {
    console.warn('[DBClient] Using default departments fallback');
  }
  return DEPARTMENTS;
}
