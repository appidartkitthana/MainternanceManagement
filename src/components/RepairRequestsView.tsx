/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  RepairRequest, 
  Machine, 
  PriorityLevel, 
  RepairRequestStatus, 
  UserRole, 
  User,
  Department,
  WorkOrderComment,
  WorkOrderAttachment 
} from '../types';
import { 
  AlertCircle, 
  Search, 
  Plus, 
  Eye, 
  Wrench, 
  ShieldAlert, 
  UserCheck, 
  RefreshCw, 
  MessageSquare, 
  Camera, 
  Image as ImageIcon,
  CheckCircle2, 
  Clock, 
  ArrowRight,
  Send,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import { CMMSNotificationEvent } from '../lib/notificationService';
import { TelegramNotificationData } from '../lib/telegramNotification';

interface RepairRequestsViewProps {
  requests: RepairRequest[];
  setRequests: React.Dispatch<React.SetStateAction<RepairRequest[]>>;
  machines: Machine[];
  departments?: Department[];
  users?: User[];
  currentUserRole: UserRole;
  currentUserName: string;
  addAuditLog: (action: string, details: string) => void;
  triggerNotification: (title: string, message: string, type: 'info' | 'warning' | 'danger' | 'success') => void;
  triggerLineAlert?: (eventType: 'breakdown' | 'work_order_assign' | 'work_order_complete' | 'pm_done' | 'general', data: any) => void;
  onDispatchNotification?: (eventType: CMMSNotificationEvent, data: TelegramNotificationData) => void;
  onNavigateToWorkOrderWithReq: (reqId: string) => void;
}

export default function RepairRequestsView({
  requests,
  setRequests,
  machines,
  departments,
  users = [],
  currentUserRole,
  currentUserName,
  addAuditLog,
  triggerNotification,
  triggerLineAlert,
  onDispatchNotification,
  onNavigateToWorkOrderWithReq
}: RepairRequestsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPriority, setSelectedPriority] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  
  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewRequest, setViewRequest] = useState<RepairRequest | null>(null);
  const [assignModalReq, setAssignModalReq] = useState<RepairRequest | null>(null);
  const [statusModalReq, setStatusModalReq] = useState<RepairRequest | null>(null);
  const [commentModalReq, setCommentModalReq] = useState<RepairRequest | null>(null);
  const [photoModalReq, setPhotoModalReq] = useState<RepairRequest | null>(null);

  // Form states - Create Request
  const [machineId, setMachineId] = useState('');
  const [symptom, setSymptom] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('Medium');
  const [attachmentUrl, setAttachmentUrl] = useState('https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500&auto=format&fit=crop&q=60');

  // Form states - Assign Tech
  const [selectedTechName, setSelectedTechName] = useState('วิชัย ใจดี');
  const [assignNote, setAssignNote] = useState('');

  // Form states - Status Change
  const [newStatusSelected, setNewStatusSelected] = useState<'รอรับงาน' | 'รับงานแล้ว' | 'กำลังซ่อม' | 'รออะไหล่' | 'ซ่อมเสร็จ' | 'ปิดงาน'>('กำลังซ่อม');
  const [statusChangeNote, setStatusChangeNote] = useState('');

  // Form states - Add Comment
  const [commentText, setCommentText] = useState('');

  // Form states - Add Photo
  const [newPhotoUrl, setNewPhotoUrl] = useState('https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=500');
  const [photoCaption, setPhotoCaption] = useState('');

  const technicianList = users.filter(u => u.role === 'Technician' || u.role === 'Admin' || u.role === 'Supervisor');

  const filteredRequests = requests.filter(r => {
    const machine = machines.find(m => m.id === r.machineId);
    const machineName = machine ? machine.name : '';
    const matchSearch = r.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        r.requesterName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        r.symptom.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        machineName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        (r.assignedTechnicianName && r.assignedTechnicianName.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchPriority = selectedPriority ? r.priority === selectedPriority : true;
    const matchStatus = selectedStatus ? (r.statusDetailed === selectedStatus || r.status === selectedStatus) : true;

    return matchSearch && matchPriority && matchStatus;
  });

  // 1. EVENT 1: เปิดใบแจ้งซ่อม
  const handleCreateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!machineId || !symptom) {
      alert('กรุณากรอกข้อมูลระบุอาการและความขัดข้องของเครื่อง!');
      return;
    }

    const nextSerial = String(requests.length + 1).padStart(4, '0');
    const nextId = `REQ-2026-${nextSerial}`;

    const selectedMachine = machines.find(m => m.id === machineId);
    const resolvedDeptId = selectedMachine?.departmentId || 'DEP-01';

    const newRequest: RepairRequest = {
      id: nextId,
      requestDate: new Date().toISOString().split('T')[0],
      requestTime: new Date().toTimeString().slice(0, 5),
      requesterName: currentUserName,
      departmentId: resolvedDeptId,
      machineId,
      symptom,
      priority,
      status: 'รอรับงาน',
      statusDetailed: 'รอรับงาน',
      attachmentUrl: attachmentUrl || undefined,
      attachmentType: attachmentUrl ? 'image' : undefined,
      commentsList: [],
      attachmentsList: attachmentUrl ? [{
        id: `ATT-${Date.now()}`,
        workOrderId: nextId,
        url: attachmentUrl,
        caption: 'ภาพถ่ายแรกรับแจ้งเหตุ',
        uploadedBy: currentUserName,
        timestamp: new Date().toLocaleString('th-TH')
      }] : []
    };

    setRequests(prev => [newRequest, ...prev]);

    const machine = machines.find(m => m.id === machineId);
    const machineName = machine ? machine.name : machineId;
    const machineCode = machine ? machine.id : undefined;
    const location = machine ? machine.location : undefined;

    // Dispatch Telegram & Multi-channel Notification
    if (onDispatchNotification) {
      onDispatchNotification(priority === 'Critical' ? 'breakdown' : 'work_order_created', {
        requestId: nextId,
        orderNo: nextId,
        machineName,
        machineCode,
        location,
        priority,
        symptom,
        requester: currentUserName,
        imageUrl: attachmentUrl || undefined,
        dateTime: `${newRequest.requestDate} ${newRequest.requestTime}`
      });
    } else if (triggerLineAlert) {
      triggerLineAlert('breakdown', {
        title: `มีงานแจ้งซ่อมเครื่องจักรชำรุด [${nextId}]`,
        machineName,
        machineCode,
        location,
        priority,
        symptom,
        requester: currentUserName,
        imageUrl: attachmentUrl || undefined,
        dateTime: `${newRequest.requestDate} ${newRequest.requestTime}`
      });
    }

    triggerNotification(
      'เปิดใบแจ้งซ่อมใหม่สำเร็จ', 
      `แจ้งซ่อมเครื่อง "${machineName}" เรียบร้อย ส่งการแจ้งเตือนไปยังกลุ่ม Telegram/LINE แล้ว`, 
      priority === 'Critical' ? 'danger' : 'info'
    );

    addAuditLog('Create Repair Request', `Dispatched repair ticket: ${nextId} for machine ${machineId}. Severity: ${priority}`);
    
    // Close and Reset
    setMachineId('');
    setSymptom('');
    setPriority('Medium');
    setShowAddModal(false);
  };

  // 2. EVENT 2: มอบหมายช่าง
  const handleAssignTechnician = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalReq || !selectedTechName) return;

    const reqId = assignModalReq.id;
    const machine = machines.find(m => m.id === assignModalReq.machineId);

    setRequests(prev => prev.map(r => {
      if (r.id === reqId) {
        return {
          ...r,
          status: 'กำลังดำเนินการ',
          statusDetailed: 'รับงานแล้ว',
          assignedTechnicianName: selectedTechName
        };
      }
      return r;
    }));

    if (onDispatchNotification) {
      onDispatchNotification('technician_assigned', {
        requestId: reqId,
        orderNo: reqId,
        machineName: machine?.name || assignModalReq.machineId,
        machineCode: machine?.id,
        location: machine?.location,
        technician: selectedTechName,
        assigner: currentUserName,
        notes: assignNote,
        dateTime: new Date().toLocaleString('th-TH')
      });
    }

    triggerNotification('มอบหมายช่างสำเร็จ', `มอบหมายงาน ${reqId} ให้คุณ ${selectedTechName} เรียบร้อยแล้ว`, 'success');
    addAuditLog('Assign Technician', `Assigned ${selectedTechName} to repair ticket ${reqId}`);
    setAssignModalReq(null);
    setAssignNote('');
  };

  // 3. EVENT 3: เปลี่ยนสถานะงานซ่อม
  const handleUpdateStatus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalReq) return;

    const reqId = statusModalReq.id;
    const oldStatus = statusModalReq.statusDetailed || statusModalReq.status;
    const machine = machines.find(m => m.id === statusModalReq.machineId);

    // Map statusDetailed to standard status
    let baseStatus: RepairRequestStatus = 'กำลังดำเนินการ';
    if (newStatusSelected === 'รอรับงาน') baseStatus = 'รอรับงาน';
    else if (newStatusSelected === 'ซ่อมเสร็จ' || newStatusSelected === 'ปิดงาน') baseStatus = 'เสร็จสิ้น';

    setRequests(prev => prev.map(r => {
      if (r.id === reqId) {
        return {
          ...r,
          status: baseStatus,
          statusDetailed: newStatusSelected
        };
      }
      return r;
    }));

    if (onDispatchNotification) {
      onDispatchNotification('status_changed', {
        requestId: reqId,
        orderNo: reqId,
        machineName: machine?.name || statusModalReq.machineId,
        oldStatus: oldStatus,
        newStatus: newStatusSelected,
        actionTaken: statusChangeNote,
        technician: statusModalReq.assignedTechnicianName || currentUserName,
        dateTime: new Date().toLocaleString('th-TH')
      });
    }

    triggerNotification('เปลี่ยนสถานะสำเร็จ', `อัปเดตสถานะ ${reqId} เป็น "${newStatusSelected}" เรียบร้อย (แจ้ง Telegram แล้ว)`, 'info');
    addAuditLog('Status Changed', `Changed status of ${reqId} from ${oldStatus} to ${newStatusSelected}`);
    setStatusModalReq(null);
    setStatusChangeNote('');
  };

  // 4. EVENT 4: เพิ่มความคิดเห็น / Work Log
  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentModalReq || !commentText.trim()) return;

    const reqId = commentModalReq.id;
    const machine = machines.find(m => m.id === commentModalReq.machineId);

    const newComment: WorkOrderComment = {
      id: `CMT-${Date.now()}`,
      workOrderId: reqId,
      authorName: currentUserName,
      authorRole: currentUserRole,
      message: commentText.trim(),
      timestamp: new Date().toLocaleString('th-TH')
    };

    setRequests(prev => prev.map(r => {
      if (r.id === reqId) {
        return {
          ...r,
          commentsList: [...(r.commentsList || []), newComment]
        };
      }
      return r;
    }));

    if (onDispatchNotification) {
      onDispatchNotification('comment_added', {
        requestId: reqId,
        orderNo: reqId,
        machineName: machine?.name || commentModalReq.machineId,
        commentAuthor: `${currentUserName} (${currentUserRole})`,
        commentText: commentText.trim(),
        dateTime: new Date().toLocaleString('th-TH')
      });
    }

    triggerNotification('เพิ่มบันทึกความคิดเห็นแล้ว', `บันทึกข้อความลงใบงาน ${reqId} และแจ้งเตือน Telegram เรียบร้อย`, 'success');
    addAuditLog('Add Comment', `Added comment on repair request ${reqId}`);
    setCommentModalReq(null);
    setCommentText('');
  };

  // 5. EVENT 5: เพิ่มรูปภาพการซ่อม
  const handleAddPhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoModalReq || !newPhotoUrl.trim()) return;

    const reqId = photoModalReq.id;
    const machine = machines.find(m => m.id === photoModalReq.machineId);

    const newAtt: WorkOrderAttachment = {
      id: `ATT-${Date.now()}`,
      workOrderId: reqId,
      url: newPhotoUrl.trim(),
      caption: photoCaption.trim() || 'ภาพถ่ายบันทึกการซ่อม',
      uploadedBy: currentUserName,
      timestamp: new Date().toLocaleString('th-TH')
    };

    setRequests(prev => prev.map(r => {
      if (r.id === reqId) {
        return {
          ...r,
          attachmentsList: [...(r.attachmentsList || []), newAtt]
        };
      }
      return r;
    }));

    if (onDispatchNotification) {
      onDispatchNotification('photo_added', {
        requestId: reqId,
        orderNo: reqId,
        machineName: machine?.name || photoModalReq.machineId,
        technician: currentUserName,
        photoCaption: photoCaption.trim() || 'ภาพถ่ายบันทึกการซ่อม',
        imageUrl: newPhotoUrl.trim(),
        dateTime: new Date().toLocaleString('th-TH')
      });
    }

    triggerNotification('เพิ่มรูปภาพสำเร็จ', `อัปโหลดภาพประกอบใบงาน ${reqId} และส่งรูปเข้า Telegram แล้ว 📸`, 'success');
    addAuditLog('Add Photo', `Uploaded repair photo for ticket ${reqId}`);
    setPhotoModalReq(null);
    setPhotoCaption('');
  };

  const handleCancelRequest = (id: string) => {
    if (window.confirm(`คุณแน่ใจว่าต้องการ "ยกเลิก" ใบแจ้งซ่อมเลขที่ ${id} หรือไม่?`)) {
      setRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'ยกเลิก', statusDetailed: 'ปิดงาน' } : r));
      addAuditLog('Cancel Repair Request', `Cancelled repair request invoice: ${id}`);
      triggerNotification('ยกเลิกใบงานสำเร็จ', `ยกเลิกสลิป ${id} เรียบร้อย`, 'warning');
    }
  };

  const getStatusBadge = (r: RepairRequest) => {
    const detailed = r.statusDetailed || r.status;
    switch (detailed) {
      case 'รอรับงาน':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">🟡 รอรับงาน</span>;
      case 'รับงานแล้ว':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300">🔵 รับงานแล้ว</span>;
      case 'กำลังซ่อม':
      case 'กำลังดำเนินการ':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300">🛠️ กำลังซ่อม</span>;
      case 'รออะไหล่':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-800 dark:bg-orange-950/40 dark:text-orange-300">🟠 รออะไหล่</span>;
      case 'ซ่อมเสร็จ':
      case 'เสร็จสิ้น':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">🟢 ซ่อมเสร็จ</span>;
      case 'ปิดงาน':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-200 text-gray-800 dark:bg-zinc-700 dark:text-zinc-300">✅ ปิดงาน</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-700">{detailed}</span>;
    }
  };

  return (
    <div className="space-y-6 font-sans text-xs" id="repair-requests-main">
      {/* Search and Filters Header */}
      <div className="flex flex-wrap justify-between items-center bg-white dark:bg-zinc-800 p-4 rounded-md shadow-xs border border-gray-200 dark:border-zinc-700 gap-4">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-5 w-5 text-blue-500" />
          <h3 className="text-sm font-bold text-gray-800 dark:text-zinc-100">
            ทะเบียนคำร้องแจ้งซ่อม (Repair Requests Pipeline)
          </h3>
          <span className="bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 text-xs px-2.5 py-0.5 rounded font-mono font-bold">
            {requests.length} รายการ
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-48">
            <input
              type="text"
              placeholder="ค้นหาใบแจ้ง ช่าง หรือเครื่อง..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded border border-gray-300 dark:border-zinc-600 bg-gray-50 dark:bg-zinc-900 p-2 pl-8 text-gray-900 dark:text-zinc-100 outline-none"
            />
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-3 text-gray-400" />
          </div>

          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="rounded border border-gray-300 dark:border-zinc-600 bg-gray-50 dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 w-full sm:w-auto font-bold outline-none"
          >
            <option value="">ความสำคัญทั้งหมด</option>
            <option value="Low">Low (ต่ำ)</option>
            <option value="Medium">Medium (ปกติ)</option>
            <option value="High">High (เร่งด่วน)</option>
            <option value="Critical">Critical (วิกฤต)</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="rounded border border-gray-300 dark:border-zinc-600 bg-gray-50 dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 w-full sm:w-auto outline-none"
          >
            <option value="">สถานะทั้งหมด</option>
            <option value="รอรับงาน">🟡 รอรับงาน</option>
            <option value="รับงานแล้ว">🔵 รับงานแล้ว</option>
            <option value="กำลังซ่อม">🛠️ กำลังซ่อม</option>
            <option value="รออะไหล่">🟠 รออะไหล่</option>
            <option value="ซ่อมเสร็จ">🟢 ซ่อมเสร็จ</option>
            <option value="ปิดงาน">✅ ปิดงาน</option>
          </select>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="h-4 w-4" />
            <span>สร้างใบแจ้งซ่อมใหม่</span>
          </button>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-gray-200 dark:border-zinc-700 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-zinc-700 text-xs">
            <thead className="bg-gray-50 dark:bg-zinc-850">
              <tr>
                <th className="px-4 py-3 text-left font-bold text-gray-500 dark:text-zinc-400 uppercase">เลขที่คำขอ</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 dark:text-zinc-400 uppercase">วันที่/เวลา</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 dark:text-zinc-400 uppercase">เครื่องจักร</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 dark:text-zinc-400 uppercase">อาการเสีย</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 dark:text-zinc-400 uppercase">ช่างผู้รับผิดชอบ</th>
                <th className="px-4 py-3 text-center font-bold text-gray-500 dark:text-zinc-400 uppercase">ระดับ</th>
                <th className="px-4 py-3 text-center font-bold text-gray-500 dark:text-zinc-400 uppercase">สถานะ</th>
                <th className="px-4 py-3 text-right font-bold text-gray-500 dark:text-zinc-400 uppercase">จัดการด่วน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-zinc-700/60 text-gray-700 dark:text-zinc-300">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-gray-400">
                    ไม่พบรายการแจ้งซ่อมตามเงื่อนไข
                  </td>
                </tr>
              ) : (
                filteredRequests.map(req => {
                  const machine = machines.find(m => m.id === req.machineId);
                  return (
                    <tr key={req.id} className="hover:bg-gray-50/70 dark:hover:bg-zinc-750/50 transition">
                      <td className="px-4 py-3 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                        {req.id}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-gray-500 dark:text-zinc-400">
                        {req.requestDate} <span className="text-[10px] font-mono">{req.requestTime}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-900 dark:text-zinc-100">
                        {machine?.name || req.machineId}
                      </td>
                      <td className="px-4 py-3 max-w-xs truncate text-gray-600 dark:text-zinc-300" title={req.symptom}>
                        {req.symptom}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {req.assignedTechnicianName ? (
                          <span className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                            <UserCheck className="h-3.5 w-3.5" />
                            {req.assignedTechnicianName}
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              setAssignModalReq(req);
                              setSelectedTechName(technicianList[0]?.name || 'วิชัย ใจดี');
                            }}
                            className="text-blue-500 hover:text-blue-700 hover:underline font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" /> มอบหมายช่าง
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          req.priority === 'Critical' ? 'bg-red-500 text-white animate-pulse' :
                          req.priority === 'High' ? 'bg-orange-100 text-orange-850 dark:bg-orange-950/40 dark:text-orange-300' :
                          req.priority === 'Medium' ? 'bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-300' :
                          'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
                        }`}>
                          {req.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        {getStatusBadge(req)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right space-x-1">
                        {/* Quick View Button */}
                        <button
                          onClick={() => setViewRequest(req)}
                          className="p-1 px-2 hover:bg-gray-100 dark:hover:bg-zinc-700 text-gray-600 dark:text-zinc-300 rounded font-bold transition inline-flex items-center gap-1 cursor-pointer"
                          title="ดูรายละเอียดและประวัติ"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>

                        {/* Quick Status Change */}
                        <button
                          onClick={() => {
                            setStatusModalReq(req);
                            setNewStatusSelected(req.statusDetailed || 'กำลังซ่อม');
                          }}
                          className="p-1 px-2 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded font-bold transition inline-flex items-center gap-1 cursor-pointer"
                          title="เปลี่ยนสถานะงาน (ส่ง Telegram)"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>สถานะ</span>
                        </button>

                        {/* Quick Comment */}
                        <button
                          onClick={() => setCommentModalReq(req)}
                          className="p-1 px-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded font-bold transition inline-flex items-center gap-1 cursor-pointer"
                          title="เพิ่มความคิดเห็น (ส่ง Telegram)"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>ความเห็น</span>
                        </button>

                        {/* Quick Photo */}
                        <button
                          onClick={() => setPhotoModalReq(req)}
                          className="p-1 px-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded font-bold transition inline-flex items-center gap-1 cursor-pointer"
                          title="เพิ่มรูปภาพ (ส่ง Telegram)"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          <span>รูปภาพ</span>
                        </button>

                        {/* Direct WO conversion */}
                        <button
                          onClick={() => onNavigateToWorkOrderWithReq(req.id)}
                          className="p-1 px-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold transition inline-flex items-center gap-1 shadow-xs cursor-pointer"
                          title="เปิดใบสั่งซ่อม / ปิดงาน"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          <span>เปิด WO</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 1. Modal: สร้างใบแจ้งซ่อม */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-xl max-w-lg w-full border border-gray-200 dark:border-zinc-700 overflow-hidden">
            <div className="p-4 border-b border-gray-150 dark:border-zinc-700 flex justify-between items-center bg-gray-50 dark:bg-zinc-850">
              <h4 className="font-bold text-gray-800 dark:text-zinc-100 text-sm flex items-center gap-2">
                <AlertCircle className="h-4.5 w-4.5 text-blue-500" />
                สร้างใบแจ้งซ่อมเครื่องจักรใหม่
              </h4>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-black dark:hover:text-white font-bold text-lg cursor-pointer">×</button>
            </div>

            <form onSubmit={handleCreateRequest} className="p-5 space-y-4 text-xs text-gray-700 dark:text-zinc-300">
              <div>
                <label className="block font-bold mb-1">
                  เลือกเครื่องจักรที่เสียชำรุด <span className="text-red-500">*</span> (จากทะเบียน Master Data)
                </label>
                <select
                  required
                  value={machineId}
                  onChange={(e) => setMachineId(e.target.value)}
                  className="w-full rounded-md border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2.5 font-bold text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">-- เลือกเครื่องจักรในระบบ --</option>
                  {machines
                    .filter(m => m.isActive !== false && m.status !== 'Decommissioned')
                    .map(m => (
                      <option key={m.id} value={m.id}>
                        [{m.id}] {m.name} - {m.departmentName || m.departmentId} ({m.location || 'ไม่ระบุพิกัด'})
                      </option>
                    ))}
                </select>

                {/* Live Machine Preview Pill */}
                {machineId && (() => {
                  const selectedM = machines.find(m => m.id === machineId);
                  if (!selectedM) return null;
                  return (
                    <div className="mt-2.5 p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 flex items-center gap-3 animate-fade-in">
                      <div className="h-12 w-16 rounded overflow-hidden bg-zinc-900 flex-shrink-0">
                        <img 
                          src={selectedM.imageUrl || 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500'} 
                          alt={selectedM.name}
                          className="w-full h-full object-cover" 
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="text-[11px] space-y-0.5 flex-1 min-w-0">
                        <div className="font-bold text-gray-900 dark:text-zinc-100 truncate">
                          <span className="font-mono text-blue-600 dark:text-blue-400 mr-1">[{selectedM.id}]</span>
                          {selectedM.name}
                        </div>
                        <div className="text-gray-500 dark:text-zinc-400 text-[10px] flex items-center gap-2">
                          <span>🏢 {selectedM.departmentName || selectedM.departmentId}</span>
                          <span>📍 {selectedM.location || 'ในโรงงาน'}</span>
                          {selectedM.isLeased && <span className="text-amber-600 font-bold">🏢 เครื่องเช่า</span>}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="block font-bold mb-1">อาการชำรุด / ปัญหาความขัดข้องหน้างาน <span className="text-red-500">*</span></label>
                <textarea
                  required
                  rows={3}
                  value={symptom}
                  onChange={(e) => setSymptom(e.target.value)}
                  placeholder="อธิบายอาการเสียหาย เช่น มอเตอร์ไม่หมุน มีกลิ่นไหม้ หรือแรงดันไฮดรอลิกลดลง..."
                  className="w-full rounded-md border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2.5 text-gray-800 dark:text-zinc-200 outline-none leading-relaxed focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">ระดับความเร่งด่วน</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                    className="w-full rounded-md border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 font-bold text-gray-800 dark:text-zinc-200 outline-none"
                  >
                    <option value="Low">Low (ปกติ/รอได้)</option>
                    <option value="Medium">Medium (ปานกลาง - ภายใน 24 ชม.)</option>
                    <option value="High">High (เร่งด่วนสูง)</option>
                    <option value="Critical">🔴 Critical (วิกฤต - ไลน์ผลิตหยุด)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1">ภาพถ่ายชำรุดหน้างาน</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={attachmentUrl}
                      onChange={(e) => setAttachmentUrl(e.target.value)}
                      placeholder="URL ภาพ หรืออัปโหลด..."
                      className="flex-1 rounded-md border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-800 dark:text-zinc-200 outline-none"
                    />
                    <label className="px-2.5 py-1.5 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 rounded-md font-bold cursor-pointer flex items-center gap-1 text-[11px]">
                      <Camera className="h-3.5 w-3.5 text-blue-500" />
                      <span>อัปโหลด</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                setAttachmentUrl(reader.result);
                              }
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-800 text-[11px] text-blue-700 dark:text-blue-300 flex items-center gap-2">
                <Send className="h-4 w-4 text-blue-500 flex-shrink-0" />
                <span>ระบบจะบันทึกและส่งข้อความแจ้งเตือนอัตโนมัติพร้อมรายละเอียดเครื่องจักรไปยังกลุ่ม <b>Telegram</b> ทันที</span>
              </div>

              <div className="pt-3 border-t border-gray-150 dark:border-zinc-700 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 rounded font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="h-4 w-4" /> บันทึกและส่ง Telegram
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Modal: มอบหมายช่าง (EVENT 2) */}
      {assignModalReq && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-xl max-w-md w-full border border-gray-200 dark:border-zinc-700 overflow-hidden">
            <div className="p-4 border-b border-gray-150 dark:border-zinc-700 flex justify-between items-center bg-gray-50 dark:bg-zinc-850">
              <h4 className="font-bold text-gray-800 dark:text-zinc-100 text-sm flex items-center gap-2">
                <UserCheck className="h-4.5 w-4.5 text-blue-500" />
                มอบหมายช่างผู้รับผิดชอบ ({assignModalReq.id})
              </h4>
              <button onClick={() => setAssignModalReq(null)} className="text-gray-400 hover:text-black dark:hover:text-white font-bold text-lg cursor-pointer">×</button>
            </div>

            <form onSubmit={handleAssignTechnician} className="p-5 space-y-4 text-xs text-gray-700 dark:text-zinc-300">
              <div>
                <span className="text-gray-400 block mb-0.5">เครื่องจักร:</span>
                <p className="font-bold text-gray-800 dark:text-zinc-100">{assignModalReq.machineId} - {machines.find(m => m.id === assignModalReq.machineId)?.name}</p>
              </div>

              <div>
                <label className="block font-bold mb-1">เลือกช่างผู้รับผิดชอบ <span className="text-red-500">*</span></label>
                <select
                  required
                  value={selectedTechName}
                  onChange={(e) => setSelectedTechName(e.target.value)}
                  className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 font-bold text-gray-800 dark:text-zinc-200 outline-none"
                >
                  {technicianList.map(t => (
                    <option key={t.id} value={t.name}>{t.name} ({t.position || t.role})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1">คำสั่งการ / ข้อความกำชับ</label>
                <textarea
                  rows={2}
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  placeholder="เช่น เข้าตรวจสอบด่วน ตรวจสอบประแจบล็อคเบอร์ 14 และเปลี่ยนซีลยาง..."
                  className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 text-gray-800 dark:text-zinc-200 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-gray-150 dark:border-zinc-700 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setAssignModalReq(null)}
                  className="px-4 py-2 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 rounded font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="h-4 w-4" /> มอบหมายและแจ้ง Telegram
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Modal: เปลี่ยนสถานะงานซ่อม (EVENT 3) */}
      {statusModalReq && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-xl max-w-md w-full border border-gray-200 dark:border-zinc-700 overflow-hidden">
            <div className="p-4 border-b border-gray-150 dark:border-zinc-700 flex justify-between items-center bg-gray-50 dark:bg-zinc-850">
              <h4 className="font-bold text-gray-800 dark:text-zinc-100 text-sm flex items-center gap-2">
                <RefreshCw className="h-4.5 w-4.5 text-purple-500" />
                อัปเดตสถานะงานซ่อม ({statusModalReq.id})
              </h4>
              <button onClick={() => setStatusModalReq(null)} className="text-gray-400 hover:text-black dark:hover:text-white font-bold text-lg cursor-pointer">×</button>
            </div>

            <form onSubmit={handleUpdateStatus} className="p-5 space-y-4 text-xs text-gray-700 dark:text-zinc-300">
              <div className="p-3 bg-gray-50 dark:bg-zinc-900 rounded border border-gray-200 dark:border-zinc-700 flex justify-between items-center">
                <span className="text-gray-500 dark:text-zinc-400">สถานะปัจจุบัน:</span>
                <span className="font-bold text-blue-600 dark:text-blue-400">{statusModalReq.statusDetailed || statusModalReq.status}</span>
              </div>

              <div>
                <label className="block font-bold mb-1">เลือกสถานะใหม่ <span className="text-red-500">*</span></label>
                <select
                  value={newStatusSelected}
                  onChange={(e) => setNewStatusSelected(e.target.value as any)}
                  className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2.5 font-bold text-gray-800 dark:text-zinc-200 outline-none"
                >
                  <option value="รอรับงาน">🟡 1. รอรับงาน (Pending)</option>
                  <option value="รับงานแล้ว">🔵 2. รับงานแล้ว (Accepted)</option>
                  <option value="กำลังซ่อม">🛠️ 3. กำลังซ่อม (In Progress)</option>
                  <option value="รออะไหล่">🟠 4. รออะไหล่ (Waiting Parts)</option>
                  <option value="ซ่อมเสร็จ">🟢 5. ซ่อมเสร็จ (Repair Finished)</option>
                  <option value="ปิดงาน">✅ 6. ปิดงาน (Closed)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1">บันทึกรายละเอียดเพิ่มเติม</label>
                <textarea
                  rows={2}
                  value={statusChangeNote}
                  onChange={(e) => setStatusChangeNote(e.target.value)}
                  placeholder="เช่น กำลังรื้อถอดแกนมอเตอร์เพื่อตรวจเช็คขดลวดทองแดง..."
                  className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 text-gray-800 dark:text-zinc-200 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-gray-150 dark:border-zinc-700 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setStatusModalReq(null)}
                  className="px-4 py-2 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 rounded font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="h-4 w-4" /> บันทึกและแจ้ง Telegram
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal: เพิ่มความคิดเห็น (EVENT 4) */}
      {commentModalReq && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-xl max-w-md w-full border border-gray-200 dark:border-zinc-700 overflow-hidden">
            <div className="p-4 border-b border-gray-150 dark:border-zinc-700 flex justify-between items-center bg-gray-50 dark:bg-zinc-850">
              <h4 className="font-bold text-gray-800 dark:text-zinc-100 text-sm flex items-center gap-2">
                <MessageSquare className="h-4.5 w-4.5 text-blue-500" />
                เพิ่มความคิดเห็นในใบงาน ({commentModalReq.id})
              </h4>
              <button onClick={() => setCommentModalReq(null)} className="text-gray-400 hover:text-black dark:hover:text-white font-bold text-lg cursor-pointer">×</button>
            </div>

            <form onSubmit={handleAddComment} className="p-5 space-y-4 text-xs text-gray-700 dark:text-zinc-300">
              <div>
                <label className="block font-bold mb-1">ข้อความความคิดเห็น / รายงานหน้างาน <span className="text-red-500">*</span></label>
                <textarea
                  required
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="พิมพ์ข้อความที่ต้องการแจ้งทีมงานหรือบันทึกไว้ในระบบ..."
                  className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2.5 text-gray-800 dark:text-zinc-200 outline-none leading-relaxed"
                />
              </div>

              <div className="pt-3 border-t border-gray-150 dark:border-zinc-700 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCommentModalReq(null)}
                  className="px-4 py-2 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 rounded font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="h-4 w-4" /> ส่งความเห็นไปยัง Telegram
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Modal: เพิ่มรูปภาพ (EVENT 5) */}
      {photoModalReq && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-xl max-w-md w-full border border-gray-200 dark:border-zinc-700 overflow-hidden">
            <div className="p-4 border-b border-gray-150 dark:border-zinc-700 flex justify-between items-center bg-gray-50 dark:bg-zinc-850">
              <h4 className="font-bold text-gray-800 dark:text-zinc-100 text-sm flex items-center gap-2">
                <Camera className="h-4.5 w-4.5 text-emerald-500" />
                เพิ่มรูปภาพบันทึกการซ่อม ({photoModalReq.id})
              </h4>
              <button onClick={() => setPhotoModalReq(null)} className="text-gray-400 hover:text-black dark:hover:text-white font-bold text-lg cursor-pointer">×</button>
            </div>

            <form onSubmit={handleAddPhoto} className="p-5 space-y-4 text-xs text-gray-700 dark:text-zinc-300">
              <div>
                <label className="block font-bold mb-1">URL รูปภาพการซ่อม <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  value={newPhotoUrl}
                  onChange={(e) => setNewPhotoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 text-gray-800 dark:text-zinc-200 outline-none"
                />
              </div>

              {newPhotoUrl && (
                <div className="h-32 w-full rounded overflow-hidden border border-gray-200 dark:border-zinc-700">
                  <img src={newPhotoUrl} alt="Preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </div>
              )}

              <div>
                <label className="block font-bold mb-1">คำอธิบายภาพ</label>
                <input
                  type="text"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="เช่น ภาพถ่ายตลับลูกปืนชำรุดก่อนทำการเปลี่ยน..."
                  className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 text-gray-800 dark:text-zinc-200 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-gray-150 dark:border-zinc-700 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPhotoModalReq(null)}
                  className="px-4 py-2 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 rounded font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="h-4 w-4" /> อัปโหลดและส่งรูปเข้า Telegram
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Modal: ดูรายละเอียดเต็ม (View Request Details) */}
      {viewRequest && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-xl max-w-xl w-full max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-zinc-700">
            <div className="p-4 border-b border-gray-150 dark:border-zinc-700 flex justify-between items-center bg-gray-50 dark:bg-zinc-850 sticky top-0 z-10">
              <h4 className="font-bold text-gray-800 dark:text-zinc-100 text-sm">
                รายละเอียดใบแจ้งซ่อม: {viewRequest.id}
              </h4>
              <button onClick={() => setViewRequest(null)} className="text-gray-400 hover:text-black dark:hover:text-white font-bold text-lg cursor-pointer">×</button>
            </div>

            <div className="p-5 text-xs text-gray-700 dark:text-zinc-300 space-y-4">
              {/* Photo Banner */}
              {viewRequest.attachmentUrl && (
                <div className="h-44 w-full rounded overflow-hidden border border-gray-200 dark:border-zinc-700">
                  <img src={viewRequest.attachmentUrl} alt="symptom attached" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </div>
              )}

              {/* Status Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 dark:bg-zinc-900/60 p-3 rounded-lg border border-gray-150 dark:border-zinc-700 text-[11px]">
                <div>
                  <span className="text-gray-400 block">ผู้แจ้ง:</span>
                  <strong className="text-gray-800 dark:text-zinc-200">{viewRequest.requesterName}</strong>
                </div>
                <div>
                  <span className="text-gray-400 block">เครื่องจักร:</span>
                  <strong className="text-blue-600 dark:text-blue-400 font-mono">{viewRequest.machineId}</strong>
                </div>
                <div>
                  <span className="text-gray-400 block">ช่างผู้ดูแล:</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">{viewRequest.assignedTechnicianName || 'ยังไม่ระบุ'}</strong>
                </div>
                <div>
                  <span className="text-gray-400 block">สถานะ:</span>
                  {getStatusBadge(viewRequest)}
                </div>
              </div>

              {/* Symptom */}
              <div className="p-3 bg-gray-50 dark:bg-zinc-900/40 rounded border border-gray-150 dark:border-zinc-700">
                <span className="text-gray-500 font-bold block mb-1">อาการชำรุดเสียหาย:</span>
                <p className="leading-relaxed text-gray-800 dark:text-zinc-200">{viewRequest.symptom}</p>
              </div>

              {/* Comments Thread */}
              {viewRequest.commentsList && viewRequest.commentsList.length > 0 && (
                <div className="space-y-2">
                  <span className="font-bold text-gray-800 dark:text-zinc-100 flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5 text-blue-500" /> บันทึกความคิดเห็น ({viewRequest.commentsList.length})
                  </span>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {viewRequest.commentsList.map(c => (
                      <div key={c.id} className="p-2 rounded bg-gray-50 dark:bg-zinc-900 border border-gray-150 dark:border-zinc-700 text-[11px]">
                        <div className="flex justify-between text-gray-400 mb-1">
                          <span className="font-bold text-gray-700 dark:text-zinc-300">{c.authorName} ({c.authorRole})</span>
                          <span>{c.timestamp}</span>
                        </div>
                        <p className="text-gray-800 dark:text-zinc-200">{c.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Attachments List */}
              {viewRequest.attachmentsList && viewRequest.attachmentsList.length > 0 && (
                <div className="space-y-2">
                  <span className="font-bold text-gray-800 dark:text-zinc-100 flex items-center gap-1.5">
                    <ImageIcon className="h-3.5 w-3.5 text-emerald-500" /> รูปภาพที่แนบ ({viewRequest.attachmentsList.length})
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {viewRequest.attachmentsList.map(att => (
                      <div key={att.id} className="rounded border border-gray-200 dark:border-zinc-700 overflow-hidden bg-gray-50 dark:bg-zinc-900">
                        <img src={att.url} alt={att.caption} referrerPolicy="no-referrer" className="w-full h-24 object-cover" />
                        <div className="p-1.5 text-[10px] truncate text-gray-600 dark:text-zinc-400" title={att.caption}>
                          {att.caption}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 bg-gray-50 dark:bg-zinc-850 border-t border-gray-150 dark:border-zinc-700 flex justify-end">
              <button
                onClick={() => setViewRequest(null)}
                className="px-5 py-2 bg-gray-200 dark:bg-zinc-700 hover:bg-gray-300 rounded text-xs font-bold cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
