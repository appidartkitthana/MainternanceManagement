/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'Admin' | 'Supervisor' | 'Technician' | 'User';

export interface User {
  id: string;
  username: string;
  name: string;
  department: string;
  position: string;
  role: UserRole;
  isActive: boolean;
}

export interface Department {
  id: string;
  name: string;
  code: string;
}

export interface MachineType {
  id: string;
  name: string;
  code: string;
}

export interface RentalHistory {
  id: string;
  customerName: string;
  siteName: string;
  startDate: string;
  endDate?: string;
}

export interface Machine {
  id: string; // Machine ID e.g. MC-001 - Unique Single Source of Truth
  name: string;
  typeId: string;
  categoryName?: string;
  departmentId: string;
  departmentName?: string;
  location: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  startDate: string; // วันที่เริ่มต้นรับความพร้อม (Ready Date)
  imageUrl?: string;
  status: 'Operational' | 'Repairing' | 'Breakdown' | 'Decommissioned';
  isActive?: boolean;
  isLeased?: boolean;
  currentCustomer?: string;
  currentSite?: string;
  rentalHistory?: RentalHistory[];
}

export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Critical';
export type RepairRequestStatus = 'รอรับงาน' | 'กำลังดำเนินการ' | 'เสร็จสิ้น' | 'ยกเลิก';

export interface RepairRequest {
  id: string; // Ticket No e.g. REQ-2026-0001
  requestDate: string;
  requestTime: string;
  requesterName: string;
  departmentId: string;
  machineId: string;
  symptom: string;
  priority: PriorityLevel;
  status: RepairRequestStatus;
  statusDetailed?: 'รอรับงาน' | 'รับงานแล้ว' | 'กำลังซ่อม' | 'รออะไหล่' | 'ซ่อมเสร็จ' | 'ปิดงาน';
  assignedTechnicianName?: string;
  attachmentUrl?: string;
  attachmentType?: 'image' | 'video';
  commentsList?: WorkOrderComment[];
  attachmentsList?: WorkOrderAttachment[];
}

export interface WorkOrder {
  id: string; // e.g. WO-2026-0001
  requestId: string; // Link to RepairRequest
  startDate: string;
  startTime: string;
  endDate?: string;
  endTime?: string;
  responsibleTechId: string;
  technicianTeam: string[]; // names or IDs
  symptomDiagnosed: string;
  causeAnalysis: string;
  solutionDetails: string;
  repairResult: 'กลับมาใช้งานได้ปกติ' | 'ใช้งานได้ชั่วคราว' | 'ต้องรอสั่งอะไหล่' | 'ซ่อมไม่ได้/ส่งเคลม';
  usedSpareParts: {
    partId: string;
    quantity: number;
    unitPrice: number;
  }[];
  manHours: number; // calculated or inputted
  totalSpareCost: number; // auto sum
  otherCost: number;
  statusDetailed?: 'รอรับงาน' | 'รับงานแล้ว' | 'กำลังซ่อม' | 'รออะไหล่' | 'ซ่อมเสร็จ' | 'ปิดงาน';
  commentsList?: WorkOrderComment[];
  attachmentsList?: WorkOrderAttachment[];
}

export interface SparePart {
  id: string; // Part ID e.g. SP-001
  name: string;
  category: string;
  quantity: number;
  minQuantity: number; // reorder point
  unit: string;
  unitPrice: number;
}

export interface SpareTransaction {
  id: string;
  partId: string;
  transactionType: 'IN' | 'OUT';
  quantity: number;
  date: string;
  referenceNo: string; // e.g. WO-XXXX or INV-XXXX
  recordedBy: string;
  remarks?: string;
}

export interface PreventiveMaintenance {
  id: string; // PM-001
  machineId: string;
  planName: string;
  frequency: 'Every Day' | 'Every Week' | 'Every Month' | 'Every Quarter' | 'Every Year';
  frequencyDays: number;
  lastDoneDate: string;
  nextDueDate: string;
  assignedTeam: string;
  checklist: string[];
}

export interface MaintenanceSchedule {
  id: string;
  pmId: string;
  scheduledDate: string;
  status: 'Pending' | 'Completed' | 'Missed';
  doneDate?: string;
  doneBy?: string;
  notes?: string;
}

export interface SystemNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'danger' | 'success';
  timestamp: string;
  isRead: boolean;
  linkTo?: string;
}

export interface LINEConfig {
  isEnabled: boolean;
  token: string;
  recipientGroup: string;
  apiMode?: 'notify' | 'messaging_api';
  channelAccessToken?: string;
  toUserIdOrGroupId?: string;
}

export interface TelegramConfig {
  isEnabled: boolean;
  botToken: string;
  chatId: string;
  groupName: string;
  botUsername?: string;
  lastNotification?: string;
  lastStatus?: 'connected' | 'error' | 'idle';
  lastError?: string;
}

export interface NotificationEventSettings {
  onWorkOrderCreated: boolean;
  onTechnicianAssigned: boolean;
  onStatusChanged: boolean;
  onCommentAdded: boolean;
  onPhotoAdded: boolean;
  onWorkOrderClosed: boolean;
  onPmDone: boolean;
  onBreakdownCritical: boolean;
}

export interface NotificationLog {
  id: string;
  workOrderId?: string;
  channel: 'telegram' | 'line' | 'email';
  eventType: string;
  recipient: string;
  message: string;
  status: 'success' | 'failed' | 'retrying';
  response?: string;
  errorMessage?: string;
  sentAt: string;
  retryCount: number;
}

export interface WorkOrderComment {
  id: string;
  workOrderId: string;
  authorName: string;
  authorRole: UserRole;
  message: string;
  timestamp: string;
}

export interface WorkOrderAttachment {
  id: string;
  workOrderId: string;
  url: string;
  caption: string;
  uploadedBy: string;
  timestamp: string;
}

export interface EmailConfig {
  isEnabled: boolean;
  smtpServer: string;
  smtpPort: number;
  senderEmail: string;
  recipientEmails: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: string;
  timestamp: string;
  details: string;
}
